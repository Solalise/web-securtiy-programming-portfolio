import "server-only";
import { auth } from "@/auth";
import { cookies, headers } from "next/headers";
import { connectDB } from "@/lib/mongodb";
import { getVerifiedUser, requireUser } from "@/lib/require-user";
import { requireAdmin } from "@/lib/require-admin";
import { getGuestbookActor } from "@/lib/guestbook";
import { commentOwnerIds } from "@/lib/account-identity";
import { decodeVisitor, getVisitorId, visitorCookieName } from "@/lib/visitor-identity";
import { consumeInteractionLimit, hashRateLimitKey, getClientFingerprint } from "@/lib/request-rate-limit";
import { interactionTarget, commentId, commentText, commentQuery, legacyWindows, type ProjectWindow } from "@/lib/interaction-validation";
import { getPublicPost } from "@/lib/posts";
import { isDuplicateKey } from "@/lib/auth-validation";
import Project from "@/models/Project";
import Like from "@/models/ProjectLike";
import Comment from "@/models/ProjectComment";
import { ContentView, ViewReceipt } from "@/models/ContentView";
import { rateLimitPolicy } from "@/lib/rate-limit-policy";
import { resolveBookmarkContent } from "@/lib/bookmark-content";
import Post from "@/models/Post";
import { recordSecurityEvent, recordAdminMutation } from "@/lib/security-events";

export type InteractionTarget = { type: "project" | "post"; id: string; title: string; href: string; windows: ProjectWindow[] };
export async function publicInteractionTarget(type: unknown, id: unknown): Promise<InteractionTarget> {
  const target = interactionTarget(type, id);
  await connectDB();
  if (target.type === "project") {
    const project = await Project.findOne({ _id: target.id, published: { $ne: false } }).select({ slug: 1, title: 1, createdAt: 1, interactionSlugSince: 1, interactionHistory: 1 }).lean().exec();
    if (!project) { await recordSecurityEvent({ code: "resource_access_denied", operation: "project.read", resourceId: target.id }); throw Error("Content unavailable"); }
    return { ...target, title: project.title, href: `/projects/${project.slug}`, windows: legacyWindows(project) };
  }
  const post = await getPublicPost(target.id);
  if (!post) { await recordSecurityEvent({ code: "resource_access_denied", operation: "post.read", resourceId: target.id }); throw Error("Content unavailable"); }
  return { ...target, title: post.title, href: `/devlog/${post.id}`, windows: [] };
}
export function targetFilter(target: InteractionTarget): Record<string, unknown> {
  if (target.type === "post") return { contentType: "post", postId: target.id };
  return { $or: [{ contentType: "project", projectId: target.id }, ...target.windows.map(window => ({
    projectId: { $exists: false }, contentType: { $ne: "post" }, projectSlug: window.slug,
    createdAt: { $gte: window.from, ...(window.until ? { $lt: window.until } : {}) },
  }))] };
}
async function actor(write = false) {
  const session = await getVerifiedUser();
  if (session) return { id: `user:${session.user.id}`, aliases: commentOwnerIds(session.user.id), accountId: session.user.id };
  if ((await auth())?.user) throw Error("Account unavailable");
  const visitor = write ? await getVisitorId() : decodeVisitor((await cookies()).get(visitorCookieName)?.value)?.id;
  return { id: visitor ? `visitor:${visitor}` : "", aliases: visitor ? [`visitor:${visitor}`] : [], accountId: undefined };
}
async function limit(operation: "like" | "commentCreate" | "commentUpdate" | "commentDelete" | "view", identity: string) {
  if (!await consumeInteractionLimit(operation, identity, await headers())) throw Error("Request limited");
}
export async function contentSummary(type: unknown, id: unknown) {
  const target = await publicInteractionTarget(type, id), current = await actor();
  const filter = targetFilter(target);
  const [likes, comments, own, counter] = await Promise.all([
    Like.countDocuments(filter), Comment.countDocuments({ ...filter, status: { $ne: "hidden" } }),
    current.aliases.length ? Like.exists({ ...filter, userId: { $in: current.aliases } }) : null,
    ContentView.findOne({ contentType: target.type, contentId: target.id }).select({ views: 1 }).lean().exec(),
  ]);
  return { likes, comments, liked: Boolean(own), views: counter?.views ?? 0 };
}
export async function setContentLike(type: unknown, id: unknown, operation: unknown) {
  if (operation !== "add" && operation !== "remove") throw Error("Invalid operation");
  const current = await actor(true);
  await limit("like", current.id);
  const target = await publicInteractionTarget(type, id), filter = targetFilter(target);
  await Like.init();
  // Recheck revocation before write; a visitor cookie never becomes account ownership.
  if (current.accountId) await requireUser();
  if (operation === "remove") await Like.deleteMany({ ...filter, userId: { $in: current.aliases } });
  else if (!await Like.exists({ ...filter, userId: { $in: current.aliases } })) {
    const reference = target.type === "project" ? { projectId: target.id } : { postId: target.id };
    const key = { contentType: target.type, ...reference, userId: current.id };
    try { await Like.updateOne(key, { $setOnInsert: { ...key, projectSlug: `${target.type}:${target.id}` } }, { upsert: true, runValidators: true }); }
    catch (error) { if (!isDuplicateKey(error)) throw error; }
  }
  return { liked: operation === "add", count: await Like.countDocuments(filter) };
}
export async function createContentComment(type: unknown, id: unknown, value: unknown, guestName?: unknown) {
  const content = commentText(value), current = await actor(true);
  if (type === "post" && !current.accountId) throw Error("Login required");
  await limit("commentCreate", current.id);
  const target = await publicInteractionTarget(type, id);
  let name: string;
  if (current.accountId) name = (await getGuestbookActor()).name;
  else { if (typeof guestName !== "string" || !guestName.trim() || guestName.length > 80) throw Error("Invalid name"); name = guestName.trim(); }
  await Comment.create({ contentType: target.type, ...(target.type === "project" ? { projectId: target.id } : { postId: target.id }), projectSlug: `${target.type}:${target.id}`, authorId: current.id, authorName: name, content, status: "visible" });
}
export async function changeOwnComment(type: unknown, id: unknown, entryId: unknown, operation: unknown, value?: unknown) {
  const session = await requireUser(), cid = commentId(entryId);
  if (operation !== "update" && operation !== "delete") throw Error("Invalid operation");
  const content = operation === "update" ? commentText(value) : undefined;
  await limit(operation === "update" ? "commentUpdate" : "commentDelete", `user:${session.user.id}`);
  const target = await publicInteractionTarget(type, id);
  await requireUser();
  const filter = { _id: cid, ...targetFilter(target), authorId: { $in: commentOwnerIds(session.user.id) } };
  const result = operation === "update"
    ? await Comment.updateOne(filter, { $set: { content, bodyEditedAt: new Date() } }, { runValidators: true })
    : await Comment.deleteOne(filter);
  if (!("matchedCount" in result ? result.matchedCount : result.deletedCount)) { await recordSecurityEvent({ code: "resource_access_denied", operation: operation === "update" ? "interaction.commentUpdate" : "interaction.commentDelete", actorId: session.user.id, resourceId: cid }); throw Error("Comment unavailable"); }
}
function serializeComment(doc: Record<string, unknown>, accountId?: string) {
  const date = (value: unknown) => value instanceof Date ? value.toISOString() : undefined;
  return { id: String(doc._id), authorName: String(doc.authorName), content: String(doc.content), createdAt: date(doc.createdAt)!, updatedAt: date(doc.updatedAt)!, edited: Boolean(doc.bodyEditedAt || ((doc.updatedAt as Date) > (doc.createdAt as Date))), canManage: Boolean(accountId && commentOwnerIds(accountId).includes(String(doc.authorId))), status: doc.status === "hidden" ? "hidden" : "visible" };
}
export type ContentComment = ReturnType<typeof serializeComment>;
export async function publicComments(type: unknown, id: unknown, params: Record<string, unknown> = {}) {
  const query = commentQuery(params), target = await publicInteractionTarget(type, id), session = await getVerifiedUser();
  const filter = { ...targetFilter(target), status: { $ne: "hidden" } };
  const total = await Comment.countDocuments(filter), pages = Math.min(1000, Math.max(1, Math.ceil(total / 10))), page = Math.min(query.page, pages);
  const documents = await Comment.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).lean().exec();
  return { total, page, pages, signedIn: Boolean(session), items: documents.map(doc => serializeComment(doc, session?.user.id)) };
}
export async function moderateComment(entryId: unknown, operation: unknown) {
  const session = await requireAdmin(), id = commentId(entryId);
  if (operation !== "visible" && operation !== "hidden" && operation !== "delete") throw Error("Invalid operation");
  await limit(operation === "delete" ? "commentDelete" : "commentUpdate", `user:${session.user.id}`);
  await connectDB(); await requireAdmin();
  const result = operation === "delete" ? await Comment.deleteOne({ _id: id }) : await Comment.updateOne({ _id: id }, { $set: { status: operation } }, { runValidators: true, timestamps: false });
  if (!("matchedCount" in result ? result.matchedCount : result.deletedCount)) throw Error("Comment unavailable");
  await recordAdminMutation(operation === "delete" ? "comment.delete" : operation === "hidden" ? "comment.hidden" : "comment.visible", session.user.id, id);
}
export async function recordContentView(type: unknown, id: unknown) {
  const requestHeaders = await headers();
  if (requestHeaders.get("next-router-prefetch") || /prefetch/i.test(requestHeaders.get("purpose") || requestHeaders.get("sec-purpose") || "")) return { recorded: false };
  const current = await actor(true);
  await limit("view", current.id);
  const target = await publicInteractionTarget(type, id);
  const db = await connectDB();
  await Promise.all([ContentView.init(), ViewReceipt.init()]);
  try { await ContentView.updateOne({ contentType: target.type, contentId: target.id }, { $setOnInsert: { views: 0 } }, { upsert: true }); }
  catch (error) { if (!isDuplicateKey(error)) throw error; }
  const now = Date.now(), window = Math.floor(now / rateLimitPolicy.viewWindowMilliseconds);
  const session = await db.startSession();
  let recorded = false;
  try {
    await session.withTransaction(async () => {
      const hashes = [hashRateLimitKey(current.id), ...(!current.accountId ? [hashRateLimitKey(`view-address:${getClientFingerprint(requestHeaders)}`)] : [])];
      await ViewReceipt.create(hashes.map(actorHash => ({ contentType: target.type, contentId: target.id, actorHash, window, expiresAt: new Date((window + 2) * rateLimitPolicy.viewWindowMilliseconds) })), { session, ordered: true });
      const updated = await ContentView.updateOne({ contentType: target.type, contentId: target.id }, { $inc: { views: 1 } }, { session });
      if (!updated.matchedCount) throw Error("View counter unavailable");
    });
    recorded = true;
  } catch (error) { if (!isDuplicateKey(error)) throw error; }
  finally { await session.endSession(); }
  return { recorded, views: (await ContentView.findOne({ contentType: target.type, contentId: target.id }).select({ views: 1 }).lean().exec())?.views ?? 0 };
}

async function attachTargets(docs: Array<Record<string, unknown>>, allowPrivate = false) {
  const ids = docs.filter(doc => doc.projectId).map(doc => String(doc.projectId));
  const slugs = docs.filter(doc => !doc.projectId && doc.contentType !== "post").map(doc => String(doc.projectSlug));
  const projects = await Project.find({ ...(allowPrivate ? {} : { published: { $ne: false } }), $or: [{ _id: { $in: ids } }, { slug: { $in: slugs } }, { "interactionHistory.slug": { $in: slugs } }] }).select({ slug: 1, title: 1, createdAt: 1, interactionSlugSince: 1, interactionHistory: 1 }).lean().exec();
  const postIds = [...new Set(docs.filter(doc => doc.contentType === "post").map(doc => String(doc.postId)))];
  const posts = new Map<string, InteractionTarget>();
  const publicPosts = await resolveBookmarkContent(postIds.map(id => interactionTarget("post", id)));
  for (const post of publicPosts.values()) posts.set(post.id, { ...post, windows: [] });
  if (allowPrivate && postIds.length) {
    const records = await Post.find({ publicId: { $in: postIds } }).select({ publicId: 1, title: 1 }).lean().exec();
    for (const post of records) posts.set(post.publicId, { type: "post", id: post.publicId, title: post.title, href: `/devlog/${post.publicId}`, windows: [] });
  }
  return docs.map(doc => {
    let target: InteractionTarget | undefined;
    if (doc.contentType === "post") target = posts.get(String(doc.postId));
    else {
      const matches = projects.filter(project => doc.projectId ? String(project._id) === doc.projectId : legacyWindows(project).some(window => window.slug === doc.projectSlug && doc.createdAt instanceof Date && doc.createdAt >= window.from && (!window.until || doc.createdAt < window.until)));
      if (matches.length === 1) { const project = matches[0]; target = { type: "project", id: String(project._id), title: project.title, href: `/projects/${project.slug}`, windows: [] }; }
    }
    return { doc, target };
  });
}
export async function commentActivity(params: Record<string, unknown> = {}, admin = false) {
  const session = admin ? await requireAdmin() : await requireUser(), query = commentQuery(params, admin);
  await connectDB();
  const filter = { ...(admin ? {} : { authorId: { $in: commentOwnerIds(session.user.id) } }), ...(query.type ? { contentType: query.type === "post" ? "post" : { $ne: "post" } } : {}), ...(query.status ? { status: query.status === "visible" ? { $ne: "hidden" } : "hidden" } : {}), ...(query.regex ? { $or: [{ authorName: query.regex }, { content: query.regex }] } : {}) };
  const total = await Comment.countDocuments(filter), pages = Math.min(1000, Math.max(1, Math.ceil(total / 20))), page = Math.min(query.page, pages);
  const docs = await Comment.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean().exec();
  const attached = await attachTargets(docs, admin);
  return { total, page, pages, q: query.q, status: query.status, items: attached.flatMap(({ doc, target }) => admin || target ? [{ ...serializeComment(doc, session.user.id), target }] : []) };
}
export async function ownContentLikes(params: Record<string, unknown> = {}) {
  const session = await requireUser(), query = commentQuery(params);
  await connectDB();
  const filter = { userId: { $in: commentOwnerIds(session.user.id) }, ...(query.type ? { contentType: query.type === "post" ? "post" : { $ne: "post" } } : {}) };
  const total = await Like.countDocuments(filter), pages = Math.min(1000, Math.max(1, Math.ceil(total / 20))), page = Math.min(query.page, pages);
  const docs = await Like.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean().exec();
  const attached = await attachTargets(docs);
  const unique = new Map(attached.flatMap(({ target }) => target ? [[`${target.type}:${target.id}`, target] as const] : []));
  return { total, page, pages, items: [...unique.values()] };
}
