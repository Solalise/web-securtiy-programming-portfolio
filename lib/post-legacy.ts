import { devLogs } from "@/data/devlogs";
import type { BlogPost } from "@/types/devlog";
export const legacyPosts: BlogPost[] = devLogs.map(log => ({
  ...log, slug: log.id, category: "미분류", image: "", status: "published", updatedAt: log.createdAt,
  publishedAt: log.createdAt,
  body: [log.content.problem ? `## 문제\n${log.content.problem}` : "", log.content.cause ? `## 원인\n${log.content.cause}` : "", log.content.solution?.length ? `## 해결 과정\n${log.content.solution.map((step, i) => `${i + 1}. ${step}`).join("\n")}` : "", log.content.learned ? `## 배운 점\n${log.content.learned}` : ""].filter(Boolean).join("\n\n"),
}));
// Explicit importer only. Insert-only updates preserve drafts, edits and deletion markers.
export function legacyPostInsert(post: BlogPost, authorId: string) {
  return { publicId: post.id, slug: post.slug, title: post.title, summary: post.summary, body: post.body, category: post.category, tags: [...post.tags], image: post.image, status: "published" as const, authorId, createdAt: new Date(post.createdAt), updatedAt: new Date(post.createdAt), publishedAt: new Date(post.createdAt), deletedAt: null };
}
