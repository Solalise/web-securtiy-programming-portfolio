import "server-only";
import { connectDB } from "@/lib/mongodb";
import { requireUser } from "@/lib/require-user";
import { requireAdmin } from "@/lib/require-admin";
import { parseAccountIdentity } from "@/lib/account-identity";
import { guestbookId, guestbookQuery, guestbookText, type GuestbookParams } from "@/lib/guestbook-validation";
import GuestbookEntry from "@/models/GuestbookEntry";
import User from "@/models/User";
import AdminUser from "@/models/AdminUser";
import { recordSecurityEvent, recordAdminMutation } from "@/lib/security-events";

export class GuestbookNotFoundError extends Error {}
export async function getGuestbookActor() {
  const session = await requireUser();
  const identity = parseAccountIdentity(session.user);
  if (!identity) throw Error("Guestbook account unavailable");
  await connectDB();
  // Fetch only the current display name from the verified account's own model.
  const profile = identity.type === "member"
    ? await User.findOne({ _id: identity.databaseId, role: "user", active: true }).select({ name: 1 }).lean().exec()
    : await AdminUser.findOne({ _id: identity.databaseId, role: "admin" }).select({ name: 1 }).lean().exec();
  if (!profile || typeof profile.name !== "string" || !profile.name.trim() || profile.name.length > 80) throw Error("Guestbook account unavailable");
  return { id: session.user.id, name: profile.name.trim() };
}

type EntryRecord = { _id: { toString(): string }; isExample?: boolean; authorId?: string; authorName: string; body: string; status: string; reply?: string; bodyEditedAt?: Date; replyCreatedAt?: Date; replyUpdatedAt?: Date; createdAt: Date; updatedAt: Date };
export type GuestbookItem = { id: string; isExample?: boolean; authorName: string; body: string; reply?: string; bodyEditedAt?: string; replyCreatedAt?: string; replyUpdatedAt?: string; createdAt: string; updatedAt: string; canManage: boolean; status?: string };
function serialize(doc: EntryRecord, viewerId?: string, includeStatus = false): GuestbookItem {
  return { id: doc._id.toString(), isExample: doc.isExample === true, authorName: doc.authorName, body: doc.body, reply: doc.reply || undefined, bodyEditedAt: doc.bodyEditedAt?.toISOString(), replyCreatedAt: doc.replyCreatedAt?.toISOString(), replyUpdatedAt: doc.replyUpdatedAt?.toISOString(), createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString(), canManage: Boolean(!doc.isExample && viewerId && doc.authorId === viewerId), ...(includeStatus ? { status: doc.status } : {}) };
}
const projection = { isExample: 1, authorId: 1, authorName: 1, body: 1, status: 1, reply: 1, bodyEditedAt: 1, replyCreatedAt: 1, replyUpdatedAt: 1, createdAt: 1, updatedAt: 1 };
async function listEntries(params: GuestbookParams, filter: Record<string, unknown>, viewerId?: string, admin = false, own = false) {
  const query = guestbookQuery(params, admin);
  const where = { ...filter, ...(admin && query.status ? { status: query.status } : {}), ...(admin && query.reply ? { hasReply: query.reply === "yes" } : {}), ...(query.regex ? { $or: [{ authorName: query.regex }, { body: query.regex }] } : {}) };
  await connectDB();
  const total = await GuestbookEntry.countDocuments(where);
  const pages = Math.min(1000, Math.max(1, Math.ceil(total / query.size))), page = Math.min(query.page, pages);
  const documents = await GuestbookEntry.find(where).select(projection).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * query.size).limit(query.size).lean().exec();
  return { q: query.q, status: query.status, reply: query.reply, total, page, pages, items: documents.map(doc => serialize(doc as unknown as EntryRecord, viewerId, admin || own)) };
}
export async function getPublicGuestbook(params: GuestbookParams = {}) {
  const { getVerifiedUser } = await import("@/lib/require-user");
  const session = await getVerifiedUser();
  return listEntries(params, { status: "visible" }, session?.user.id);
}
export async function getAdminGuestbook(params: GuestbookParams = {}) {
  await requireAdmin();
  return listEntries(params, {}, undefined, true);
}
export async function getOwnGuestbook(params: GuestbookParams = {}) {
  const actor = await getGuestbookActor();
  return listEntries(params, { authorId: actor.id }, actor.id, false, true);
}
export async function createGuestbookEntry(value: unknown) {
  await requireUser();
  const body = guestbookText(value);
  const actor = await getGuestbookActor();
  const entry = await GuestbookEntry.create({ authorId: actor.id, authorName: actor.name, body, status: "visible", reply: "", hasReply: false });
  return entry._id.toString();
}
export async function updateOwnGuestbook(idValue: unknown, value: unknown) {
  await requireUser();
  const id = guestbookId(idValue), body = guestbookText(value);
  const actor = await getGuestbookActor();
  const result = await GuestbookEntry.updateOne({ _id: id, authorId: actor.id }, { $set: { body, bodyEditedAt: new Date() } }, { runValidators: true });
  if (!result.matchedCount) { await recordSecurityEvent({ code: "resource_access_denied", operation: "guestbook.update", actorId: actor.id, resourceId: id }); throw new GuestbookNotFoundError(); }
}
export async function deleteOwnGuestbook(idValue: unknown) {
  await requireUser();
  const id = guestbookId(idValue), actor = await getGuestbookActor();
  const result = await GuestbookEntry.deleteOne({ _id: id, authorId: actor.id });
  if (!result.deletedCount) { await recordSecurityEvent({ code: "resource_access_denied", operation: "guestbook.delete", actorId: actor.id, resourceId: id }); throw new GuestbookNotFoundError(); }
}
export async function setGuestbookVisibility(idValue: unknown, status: unknown) {
  const securityActor = await requireAdmin();
  const id = guestbookId(idValue);
  if (status !== "visible" && status !== "hidden") throw Error("Invalid guestbook status");
  await connectDB();
  await requireAdmin();
  const result = await GuestbookEntry.updateOne({ _id: id }, { $set: { status } }, { runValidators: true });
  if (!result.matchedCount) throw new GuestbookNotFoundError();
  await recordAdminMutation(status === "visible" ? "guestbook.visible" : "guestbook.hidden", securityActor.user.id, id);
}
export async function deleteAdminGuestbook(idValue: unknown) {
  const securityActor = await requireAdmin();
  const id = guestbookId(idValue);
  await connectDB();
  await requireAdmin();
  const result = await GuestbookEntry.deleteOne({ _id: id });
  if (!result.deletedCount) throw new GuestbookNotFoundError();
  await recordAdminMutation("guestbook.delete", securityActor.user.id, id);
}
export async function saveGuestbookReply(idValue: unknown, value: unknown) {
  const securityActor = await requireAdmin();
  const id = guestbookId(idValue), reply = guestbookText(value);
  await connectDB();
  await requireAdmin();
  const now = new Date();
  const first = await GuestbookEntry.updateOne({ _id: id, hasReply: false }, { $set: { reply, hasReply: true, replyCreatedAt: now, replyUpdatedAt: now } }, { runValidators: true });
  if (first.matchedCount) { await recordAdminMutation("guestbook.reply", securityActor.user.id, id); return; }
  await requireAdmin();
  const edited = await GuestbookEntry.updateOne({ _id: id, hasReply: true }, { $set: { reply, replyUpdatedAt: now } }, { runValidators: true });
  if (!edited.matchedCount) throw new GuestbookNotFoundError();
  await recordAdminMutation("guestbook.reply", securityActor.user.id, id);
}
export async function deleteGuestbookReply(idValue: unknown) {
  const securityActor = await requireAdmin();
  const id = guestbookId(idValue);
  await connectDB();
  await requireAdmin();
  const result = await GuestbookEntry.updateOne({ _id: id }, { $set: { reply: "", hasReply: false }, $unset: { replyCreatedAt: "", replyUpdatedAt: "" } }, { runValidators: true });
  if (!result.matchedCount) throw new GuestbookNotFoundError();
  await recordAdminMutation("guestbook.reply.delete", securityActor.user.id, id);
}
