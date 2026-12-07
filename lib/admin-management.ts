import { recordAdminMutation } from "@/lib/security-events";
import Comment from "@/models/ProjectComment";
import "server-only";
import { connectDB } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/require-admin";
import { adminQuery, type AdminParams } from "@/lib/admin-query";
import { isObjectId } from "@/lib/input-validation";
import User from "@/models/User";
import Notice from "@/models/Notice";
import Contact from "@/models/Contact";
import Project from "@/models/Project";
import Experience from "@/models/Experience";
import Post from "@/models/Post";
import GuestbookEntry from "@/models/GuestbookEntry";

export async function getCommunityDataCounts() {
  await requireAdmin();
  await connectDB();
  const [guestbookReal, guestbookExamples, noticesReal, noticesDefault] = await Promise.all([
    GuestbookEntry.countDocuments({ isExample: { $ne: true } }),
    GuestbookEntry.countDocuments({ isExample: true }),
    Notice.countDocuments({ isDefault: { $ne: true } }),
    Notice.countDocuments({ isDefault: true }),
  ]);
  return { guestbookReal, guestbookExamples, noticesReal, noticesDefault };
}

export async function getAdminMembers(params: AdminParams) {
  await requireAdmin();
  const query = adminQuery(params);
  const filter = { role: "user" as const, ...(query.regex ? { $or: [{ name: query.regex }, { email: query.regex }] } : {}) };
  await connectDB();
  const total = await User.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / query.size));
  const page = Math.min(query.page, pages);
  const documents = await User.find(filter).select({ name: 1, email: 1, active: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * query.size).limit(query.size).lean().exec();
  return { q: query.q, page, pages, total, items: documents.map(doc => ({ id: doc._id.toString(), name: doc.name, email: doc.email, active: doc.active, createdAt: doc.createdAt.toISOString() })) };
}

export async function setMemberActive(id: unknown, active: unknown) {
  const securityActor = await requireAdmin();
  if (!isObjectId(id) || typeof active !== "boolean") throw new Error("Invalid member input");
  await connectDB();
  await requireAdmin();
  const result = await User.updateOne({ _id: id, role: "user" }, { $set: { active } }, { runValidators: true });
  if (!result.matchedCount) throw new Error("Member not found");
  await recordAdminMutation(active ? "member.activate" : "member.deactivate", securityActor.user.id, id);
}

export function validateNotice(title: unknown, content: unknown) {
  if (typeof title !== "string" || typeof content !== "string") throw new Error("Invalid notice");
  const fields = { title: title.trim(), content: content.trim() };
  if (!fields.title || fields.title.length > 160 || !fields.content || fields.content.length > 10000) throw new Error("Invalid notice");
  return fields;
}
export async function saveAdminNotice(id: unknown, title: unknown, content: unknown) {
  const securityActor = await requireAdmin();
  if (id !== undefined && !isObjectId(id)) throw new Error("Invalid notice id");
  const fields = validateNotice(title, content);
  await connectDB();
  await requireAdmin();
  if (id) {
    if (!(await Notice.updateOne({ _id: id }, { $set: fields }, { runValidators: true })).matchedCount) throw new Error("Notice not found");
  } else await Notice.create(fields);
  await recordAdminMutation(id ? "notice.update" : "notice.create", securityActor.user.id, id);
}
export async function deleteAdminNotice(id: unknown) {
  const securityActor = await requireAdmin();
  if (!isObjectId(id)) throw new Error("Invalid notice id");
  await connectDB();
  await requireAdmin();
  if (!(await Notice.deleteOne({ _id: id })).deletedCount) throw new Error("Notice not found");
  await recordAdminMutation("notice.delete", securityActor.user.id, id);
}
export async function getAdminNotices(params: AdminParams) {
  await requireAdmin();
  const query = adminQuery(params);
  const filter = query.regex ? { title: query.regex } : {};
  await connectDB();
  const total = await Notice.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / query.size)), page = Math.min(query.page, pages);
  const docs = await Notice.find(filter).select({ title: 1, content: 1, isDefault: 1, createdAt: 1, updatedAt: 1 }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * query.size).limit(query.size).lean().exec();
  return { q: query.q, total, pages, page, items: docs.map(doc => ({ id: doc._id.toString(), title: String(doc.title), content: String(doc.content), isDefault: doc.isDefault === true, createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString() })) };
}
export async function getAdminContactPage(params: AdminParams) {
  await requireAdmin();
  const query = adminQuery(params);
  const status = params.status === "answered" ? "answered" : params.status === "pending" ? "pending" : "";
  const author = params.author === "member" ? "member" : params.author === "guest" ? "guest" : "";
  const privacy = params.privacy === "private" ? "private" : params.privacy === "public" ? "public" : "";
  const filter = { ...(query.regex ? { title: query.regex } : {}), ...(status ? { status: status === "answered" ? { $in: ["answered", "completed"] } : { $nin: ["answered", "completed"] } } : {}), ...(author === "member" ? { authorType: "member" } : author === "guest" ? { authorType: { $ne: "member" } } : {}), ...(privacy ? { isPrivate: privacy === "private" } : {}) };
  await connectDB();
  const total = await Contact.countDocuments(filter), pages = Math.max(1, Math.ceil(total / query.size)), page = Math.min(query.page, pages);
  const docs = await Contact.find(filter).select({ title: 1, name: 1, status: 1, authorType: 1, isPrivate: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * query.size).limit(query.size).lean().exec();
  return { q: query.q, status, author, privacy, total, pages, page, items: docs.map(doc => ({ id: doc._id.toString(), title: doc.title, name: doc.name, status: doc.status, member: doc.authorType === "member", isPrivate: doc.isPrivate, createdAt: doc.createdAt.toISOString() })) };
}

export async function getAdminDashboard() {
  await requireAdmin();
  await connectDB();
  const [projects, experiences, notices, members, active, inactive, contacts, pending, recentProjects, recentExperiences, recentContacts, posts, publishedPosts, draftPosts, guestbook, visibleGuestbook, hiddenGuestbook, comments, hiddenComments] = await Promise.all([
    Project.countDocuments({}), Experience.countDocuments({}), Notice.countDocuments({}), User.countDocuments({ role: "user" }), User.countDocuments({ role: "user", active: true }), User.countDocuments({ role: "user", active: false }), Contact.countDocuments({}), Contact.countDocuments({ status: { $nin: ["answered", "completed"] } }),
    Project.find().select({ title: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).limit(5).lean().exec(),
    Experience.find().select({ title: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).limit(5).lean().exec(),
    Contact.find().select({ title: 1, status: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).limit(5).lean().exec(),
    Post.countDocuments({ deletedAt: null }), Post.countDocuments({ deletedAt: null, status: "published" }), Post.countDocuments({ deletedAt: null, status: "draft" }),
    GuestbookEntry.countDocuments({}), GuestbookEntry.countDocuments({ status: "visible" }), GuestbookEntry.countDocuments({ status: "hidden" }),
    Comment.countDocuments({}), Comment.countDocuments({ status: "hidden" }),
  ]);
  const recent = (docs: Array<{ _id: { toString(): string }; title: string; createdAt: Date }>) => docs.map(doc => ({ id: doc._id.toString(), title: doc.title, createdAt: doc.createdAt.toISOString() }));
  return { counts: { projects, experiences, notices, members, active, inactive, contacts, pending, posts, publishedPosts, draftPosts, guestbook, visibleGuestbook, hiddenGuestbook, comments, hiddenComments }, recentProjects: recent(recentProjects), recentExperiences: recent(recentExperiences), recentContacts: recent(recentContacts) };
}
