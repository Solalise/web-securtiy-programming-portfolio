import { recordAdminMutation, recordSecurityEvent } from "@/lib/security-events";
import "server-only";
import { connectDB } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/require-admin";
import { isObjectId } from "@/lib/input-validation";
import Post from "@/models/Post";
import { legacyPosts, legacyPostInsert } from "@/lib/post-legacy";
import { parsePostFields, postQuery, requirePostId, type PostParams, type PostStatus } from "@/lib/post-validation";
import type { BlogPost } from "@/types/devlog";
import { isSafeUrl } from "@/lib/case-study";

export class PostConflictError extends Error {}
export class PostNotFoundError extends Error {}
type PostRecord = { publicId: string; slug: string; title: string; summary: string; body: string; category: string; tags: string[]; image?: string; status: PostStatus; createdAt: Date; updatedAt: Date; publishedAt?: Date | null };
function serialize(doc: PostRecord): BlogPost {
  return { id: doc.publicId, slug: doc.slug, title: doc.title, summary: doc.summary, content: {}, body: doc.body, category: doc.category, tags: [...doc.tags], image: doc.image && isSafeUrl(doc.image, true) ? doc.image : "", status: doc.status, createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString(), publishedAt: doc.publishedAt?.toISOString() };
}
const fields = { publicId: 1, slug: 1, title: 1, summary: 1, body: 1, category: 1, tags: 1, image: 1, status: 1, createdAt: 1, updatedAt: 1, publishedAt: 1 };

async function readPostPage(params: PostParams, admin: boolean) {
  const query = postQuery(params, admin);
  await connectDB();
  // Shadow checks deliberately include drafts and tombstones, without returning their contents.
  const shadows = await Post.find({ publicId: { $in: legacyPosts.map(post => post.id) } }).select({ publicId: 1 }).lean().exec();
  const ids = new Set(shadows.map(doc => doc.publicId));
  const fallback = legacyPosts.filter(post => !ids.has(post.id) && (!query.category || post.category === query.category) && (!query.tag || post.tags.includes(query.tag)) && (!query.status || post.status === query.status) && (!query.regex || query.regex.test(admin ? post.title : `${post.title}\n${post.body}`)));
  const filter = { deletedAt: null, ...(!admin ? { status: "published" } : query.status ? { status: query.status } : {}), ...(query.category ? { category: query.category } : {}), ...(query.tag ? { tags: query.tag } : {}), ...(query.regex ? admin ? { title: query.regex } : { $or: [{ title: query.regex }, { body: query.regex }] } : {}) };
  const total = await Post.countDocuments(filter) + fallback.length;
  const pages = Math.min(1000, Math.max(1, Math.ceil(total / query.size))), page = Math.min(query.page, pages);
  const offset = (page - 1) * query.size;
  // At most 4 static rows can precede a DB row: fetch only one bounded DB page plus that overlap.
  const skip = Math.max(0, offset - fallback.length);
  const docs = await Post.find(filter).select({ publicId: 1, slug: 1, title: 1, summary: 1, category: 1, tags: 1, image: 1, status: 1, createdAt: 1, updatedAt: 1, publishedAt: 1 }).sort({ createdAt: -1, publicId: -1 }).skip(skip).limit(query.size + fallback.length).lean().exec();
  const merged = [...docs.map(doc => serialize(doc as unknown as PostRecord)), ...fallback].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const items = merged.slice(offset - skip, offset - skip + query.size);
  // Public lists do not send full article bodies or author identifiers to card components.
  return { ...query, page, pages, total, items: items.map(post => ({ ...post, body: "", content: {} })) };
}
export async function getPublicPosts(params: PostParams = {}) { return readPostPage(params, false); }
export async function getAdminPosts(params: PostParams = {}) { await requireAdmin(); return readPostPage(params, true); }

export async function getPublicPost(id: unknown): Promise<BlogPost | null> {
  try { requirePostId(id); } catch { return null; }
  await connectDB();
  const doc = await Post.findOne({ publicId: id, status: "published", deletedAt: null }).select(fields).lean().exec();
  if (doc) return serialize(doc as unknown as PostRecord);
  // Never fall back after a draft/deletion shadow, and never catch DB outages as "missing".
  if (await Post.exists({ publicId: id })) {
    await recordSecurityEvent({ code: "resource_access_denied", operation: "post.read", resourceId: id });
    return null;
  }
  const legacy = legacyPosts.find(post => post.id === id) ?? null;
  if (!legacy) await recordSecurityEvent({ code: "resource_access_denied", operation: "post.read", resourceId: id });
  return legacy;
}
export async function getAdminPost(id: unknown): Promise<BlogPost | null> {
  await requireAdmin();
  try { requirePostId(id); } catch { return null; }
  await connectDB();
  const doc = await Post.findOne({ publicId: id, deletedAt: null }).select(fields).lean().exec();
  if (doc) return serialize(doc as unknown as PostRecord);
  if (await Post.exists({ publicId: id })) return null;
  return legacyPosts.find(post => post.id === id) ?? null;
}
function trustedAuthor(session: Awaited<ReturnType<typeof requireAdmin>>) {
  if (!isObjectId(session.user.id)) throw Error("Invalid administrator identity");
  return session.user.id;
}
function duplicate(error: unknown) { return typeof error === "object" && error !== null && "code" in error && error.code === 11000; }

export async function createPost(slug: unknown, input: Record<string, unknown>): Promise<string> {
  const securityActor = await requireAdmin();
  const id = requirePostId(slug), data = parsePostFields(input);
  if (legacyPosts.some(post => post.id === id)) throw new PostConflictError();
  await connectDB();
  await Post.init();
  const authorId = trustedAuthor(await requireAdmin());
  try { await Post.create({ ...data, publicId: id, slug: id, authorId, publishedAt: data.status === "published" ? new Date() : null }); }
  catch (error) { if (duplicate(error)) throw new PostConflictError(); throw error; }
  await recordAdminMutation("post.create", securityActor.user.id, id);
  return id;
}

// A legacy post is materialized only on an explicitly authorized write, never during a read.
async function materialize(id: string, authorId: string) {
  const legacy = legacyPosts.find(post => post.id === id);
  if (!legacy) return;
  await Post.init();
  try { await Post.updateOne({ publicId: id }, { $setOnInsert: legacyPostInsert(legacy, authorId) }, { upsert: true, runValidators: true, timestamps: false }); }
  catch (error) { if (!duplicate(error)) throw error; }
}
export async function updatePost(idValue: unknown, input: Record<string, unknown>) {
  const securityActor = await requireAdmin();
  const id = requirePostId(idValue), data = parsePostFields(input);
  await connectDB();
  const authorId = trustedAuthor(await requireAdmin());
  await materialize(id, authorId);
  const existing = await Post.findOne({ publicId: id, deletedAt: null }).select({ publishedAt: 1, status: 1 }).lean().exec();
  if (!existing) throw new PostNotFoundError();
  await requireAdmin();
  const result = await Post.updateOne({ publicId: id, deletedAt: null }, { $set: { ...data, publishedAt: existing.publishedAt ?? (data.status === "published" ? new Date() : null) } }, { runValidators: true });
  if (!result.matchedCount) throw new PostNotFoundError();
  await recordAdminMutation(existing.status !== data.status ? (data.status === "published" ? "post.published" : "post.draft") : "post.update", securityActor.user.id, id);
}
export async function setPostStatus(idValue: unknown, status: unknown) {
  const securityActor = await requireAdmin();
  if (status !== "published" && status !== "draft") throw Error("Invalid post status");
  const id = requirePostId(idValue);
  await connectDB();
  const authorId = trustedAuthor(await requireAdmin());
  await materialize(id, authorId);
  const existing = await Post.findOne({ publicId: id, deletedAt: null }).select({ publishedAt: 1 }).lean().exec();
  if (!existing) throw new PostNotFoundError();
  await requireAdmin();
  const result = await Post.updateOne({ publicId: id, deletedAt: null }, { $set: { status, publishedAt: existing.publishedAt ?? (status === "published" ? new Date() : null) } }, { runValidators: true });
  if (!result.matchedCount) throw new PostNotFoundError();
  await recordAdminMutation(status === "published" ? "post.published" : "post.draft", securityActor.user.id, id);
}
export async function deletePost(idValue: unknown) {
  const securityActor = await requireAdmin();
  const id = requirePostId(idValue);
  await connectDB();
  const authorId = trustedAuthor(await requireAdmin());
  await materialize(id, authorId);
  await requireAdmin();
  const result = await Post.updateOne({ publicId: id, deletedAt: null }, { $set: { deletedAt: new Date(), status: "draft" } }, { runValidators: true });
  if (!result.matchedCount) throw new PostNotFoundError();
  await recordAdminMutation("post.delete", securityActor.user.id, id);
}
