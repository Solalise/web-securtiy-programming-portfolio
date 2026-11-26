import { ownContentLikes, commentActivity } from "@/lib/content-interactions";
import "server-only";
import { requireUser } from "@/lib/require-user";
import { connectDB } from "@/lib/mongodb";
import { commentOwnerIds } from "@/lib/account-identity";
import { isProjectSlug } from "@/lib/input-validation";
import { personalQuery } from "@/lib/bookmark-validation";
import { getOwnProfile } from "@/lib/profile";
import { getOwnBookmarks } from "@/lib/bookmarks";
import Bookmark from "@/models/Bookmark";
import Contact from "@/models/Contact";
import GuestbookEntry from "@/models/GuestbookEntry";
import ProjectLike from "@/models/ProjectLike";
import Project from "@/models/Project";
export async function getOwnLikes(params: Record<string, unknown> = {}) {
  const session = await requireUser(), { page } = personalQuery(params);
  await connectDB();
  const result = await ProjectLike.aggregate([
    { $match: { userId: { $in: commentOwnerIds(session.user.id) } } },
    { $lookup: { from: Project.collection.name, localField: "projectSlug", foreignField: "slug", as: "project" } },
    { $unwind: "$project" }, { $match: { "project.published": { $ne: false } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: "$projectSlug", title: { $first: "$project.title" }, createdAt: { $first: "$createdAt" } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { meta: [{ $count: "total" }], items: [{ $skip: (page - 1) * 10 }, { $limit: 10 }, { $project: { _id: 1, title: 1 } }] } },
  ]).exec();
  const total = result[0]?.meta[0]?.total || 0;
  return { page, pages: Math.min(1000, Math.max(1, Math.ceil(total / 10))), total, items: (result[0]?.items || []).map((doc: { _id: string; title: string }) => ({ slug: doc._id, title: doc.title })) as Array<{ slug: string; title: string }> };
}
export async function removeOwnLike(slug: unknown) {
  const session = await requireUser();
  if (!isProjectSlug(slug)) throw Error("Invalid project");
  await connectDB(); await requireUser();
  await ProjectLike.deleteMany({ projectSlug: slug, userId: { $in: commentOwnerIds(session.user.id) } });
}
export async function getMypageOverview() {
  const session = await requireUser();
  await connectDB();
  const [profile, bookmarks, contacts, guestbook, likes, recent, comments] = await Promise.all([
    getOwnProfile(), Bookmark.countDocuments({ userId: session.user.id }), Contact.countDocuments({ authorType: "member", ownerId: session.user.id }),
    GuestbookEntry.countDocuments({ authorId: session.user.id }), ownContentLikes(), getOwnBookmarks(), commentActivity(),
  ]);
  return { profile, counts: { bookmarks, contacts, guestbook, likes: likes.total, comments: comments.total }, recent: recent.items.slice(0, 5) };
}
