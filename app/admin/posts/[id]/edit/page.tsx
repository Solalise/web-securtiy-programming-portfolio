import { notFound } from "next/navigation";
import { getAdminPost } from "@/lib/posts";
import PostForm from "@/components/PostForm";
import { AdminFeedback } from "@/components/AdminListTools";
import type { PostParams } from "@/lib/post-validation";
export const metadata = { title: "개발 로그 수정" };
export default async function EditPost({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<PostParams> }) {
  const { id } = await params, query = await searchParams;
  const post = await getAdminPost(id);
  if (!post) notFound();
  return <section><h1>개발 로그 수정</h1><p className="admin-muted">작성 {post.createdAt.slice(0, 10)} · 수정 {post.updatedAt.slice(0, 10)}</p><AdminFeedback params={{ saved: query.saved }} /><PostForm post={post} error={typeof query.error === "string" ? query.error : undefined} /></section>;
}
