import "server-only";
import { getVerifiedUser, requireUser } from "@/lib/require-user";
import { connectDB } from "@/lib/mongodb";
import Bookmark from "@/models/Bookmark";
import { isDuplicateKey } from "@/lib/auth-validation";
import { bookmarkTarget, bookmarkKey, personalQuery, type BookmarkTarget } from "@/lib/bookmark-validation";
import { resolveBookmarkContent } from "@/lib/bookmark-content";
import { readTemporaryBookmarks, writeTemporaryBookmarks, maxTemporaryBookmarks } from "@/lib/bookmark-cookie";
import { auth } from "@/auth";

async function optionalAccount() {
  const session = await getVerifiedUser();
  if (!session && (await auth())?.user) throw Error("Account unavailable");
  return session;
}

async function upsertBookmark(userId: string, target: BookmarkTarget) {
  try { await Bookmark.updateOne({ userId, contentType: target.type, contentId: target.id }, { $setOnInsert: { userId, contentType: target.type, contentId: target.id } }, { upsert: true }); }
  catch (error) { if (!isDuplicateKey(error)) throw error; }
}
export async function saveBookmark(type: unknown, id: unknown) {
  const target = bookmarkTarget(type, id);
  if (!(await resolveBookmarkContent([target])).has(bookmarkKey(target))) throw Error("Content unavailable");
  const session = await optionalAccount();
  if (session) {
    await connectDB(); await Bookmark.init();
    const verified = await requireUser();
    await upsertBookmark(verified.user.id, target);
  } else {
    const items = await readTemporaryBookmarks();
    if (!items.some(item => bookmarkKey(item) === bookmarkKey(target))) {
      if (items.length >= maxTemporaryBookmarks) throw Error("Temporary bookmark limit");
      await writeTemporaryBookmarks([...items, target]);
    }
  }
}
export async function removeBookmark(type: unknown, id: unknown) {
  const target = bookmarkTarget(type, id), session = await optionalAccount();
  if (session) {
    await connectDB(); const verified = await requireUser();
    await Bookmark.deleteOne({ userId: verified.user.id, contentType: target.type, contentId: target.id });
  } else await removeTemporaryBookmark(type, id);
}
export async function removeTemporaryBookmark(type: unknown, id: unknown) {
  const target = bookmarkTarget(type, id);
  await writeTemporaryBookmarks((await readTemporaryBookmarks()).filter(item => bookmarkKey(item) !== bookmarkKey(target)));
}
export async function getBookmarkKeys(targets: BookmarkTarget[]) {
  const session = await getVerifiedUser();
  if (!session) return (await readTemporaryBookmarks()).map(bookmarkKey);
  if (!targets.length) return [];
  await connectDB();
  const docs = await Bookmark.find({ userId: session.user.id, $or: targets.map(target => ({ contentType: target.type, contentId: target.id })) }).select({ contentType: 1, contentId: 1 }).lean().exec();
  return docs.map(doc => bookmarkKey(bookmarkTarget(doc.contentType, doc.contentId)));
}
export async function getTemporaryBookmarkList(params: Record<string, unknown> = {}) {
  const { type } = personalQuery(params), items = await readTemporaryBookmarks();
  const content = await resolveBookmarkContent(items);
  return { pending: items.length, items: items.filter(item => !type || item.type === type).flatMap(item => content.has(bookmarkKey(item)) ? [content.get(bookmarkKey(item))!] : []) };
}
export async function getOwnBookmarks(params: Record<string, unknown> = {}) {
  const session = await requireUser(), query = personalQuery(params);
  await connectDB();
  const filter = { userId: session.user.id, ...(query.type ? { contentType: query.type } : {}) };
  const total = await Bookmark.countDocuments(filter), pages = Math.min(1000, Math.max(1, Math.ceil(total / 10))), page = Math.min(query.page, pages);
  const docs = await Bookmark.find(filter).select({ contentType: 1, contentId: 1, createdAt: 1 }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).lean().exec();
  const targets = docs.map(doc => bookmarkTarget(doc.contentType, doc.contentId));
  const content = await resolveBookmarkContent(targets);
  return { total, page, pages, items: docs.flatMap((doc, i) => { const item = content.get(bookmarkKey(targets[i])); return item ? [{ ...item, savedAt: doc.createdAt.toISOString() }] : []; }) };
}
export async function mergeTemporaryBookmarks(confirmed: unknown) {
  if (confirmed !== "yes") throw Error("Confirmation required");
  const owner = await requireUser();
  const items = await readTemporaryBookmarks();
  const content = await resolveBookmarkContent(items);
  await connectDB(); await Bookmark.init();
  const succeeded = new Set<string>();
  for (const target of items) {
    if (!content.has(bookmarkKey(target))) continue;
    try { const session = await requireUser(); if (session.user.id !== owner.user.id) throw Error("Account changed"); await upsertBookmark(owner.user.id, target); succeeded.add(bookmarkKey(target)); }
    catch { /* Retain every failed target for an explicit retry. */ }
  }
  await writeTemporaryBookmarks(items.filter(item => !succeeded.has(bookmarkKey(item))));
  return { saved: succeeded.size, remaining: items.length - succeeded.size };
}
