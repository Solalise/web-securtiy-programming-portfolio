import "server-only";
import Project from "@/models/Project";
import Post from "@/models/Post";
import { connectDB } from "@/lib/mongodb";
import { legacyPosts } from "@/lib/post-legacy";
import { isSafeUrl } from "@/lib/case-study";
import { bookmarkTarget, bookmarkKey, type BookmarkTarget } from "@/lib/bookmark-validation";
export type BookmarkContent = BookmarkTarget & { title: string; summary: string; href: string; image?: string };
export async function resolveBookmarkContent(input: BookmarkTarget[]): Promise<Map<string, BookmarkContent>> {
  const items = input.map(item => bookmarkTarget(item.type, item.id));
  if (items.length > 100) throw Error("Too many content references");
  const result = new Map<string, BookmarkContent>();
  if (!items.length) return result;
  await connectDB();
  const projectIds = items.filter(item => item.type === "project").map(item => item.id);
  const postIds = items.filter(item => item.type === "post").map(item => item.id);
  const [projects, posts, shadows] = await Promise.all([
    projectIds.length ? Project.find({ _id: { $in: projectIds }, published: { $ne: false } }).select({ title: 1, summary: 1, slug: 1, thumbnail: 1 }).lean().exec() : [],
    postIds.length ? Post.find({ publicId: { $in: postIds }, status: "published", deletedAt: null }).select({ publicId: 1, title: 1, summary: 1, image: 1 }).lean().exec() : [],
    postIds.length ? Post.find({ publicId: { $in: postIds } }).select({ publicId: 1 }).lean().exec() : [],
  ]);
  for (const project of projects) { const item: BookmarkContent = { type: "project", id: project._id.toString(), title: project.title, summary: project.summary, href: `/projects/${project.slug}`, image: project.thumbnail && isSafeUrl(project.thumbnail, true) ? project.thumbnail : undefined }; result.set(bookmarkKey(item), item); }
  for (const post of posts) { const item: BookmarkContent = { type: "post", id: post.publicId, title: post.title, summary: post.summary, href: `/devlog/${post.publicId}`, image: post.image && isSafeUrl(post.image, true) ? post.image : undefined }; result.set(bookmarkKey(item), item); }
  const shadowIds = new Set(shadows.map(doc => doc.publicId));
  for (const post of legacyPosts) if (postIds.includes(post.id) && !shadowIds.has(post.id)) { const item: BookmarkContent = { type: "post", id: post.id, title: post.title, summary: post.summary, href: `/devlog/${post.id}` }; result.set(bookmarkKey(item), item); }
  return result;
}
