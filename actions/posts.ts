"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/require-admin";
import { createPost, updatePost, deletePost, setPostStatus, PostConflictError } from "@/lib/posts";
import { requirePostId } from "@/lib/post-validation";

function input(data: FormData): Record<string, unknown> {
  const tags = data.get("tags");
  return { title: data.get("title"), summary: data.get("summary"), body: data.get("body"), category: data.get("category"), image: data.get("image"), status: data.get("status"), tags: typeof tags === "string" && tags.length <= 1000 ? tags.split(",").map(tag => tag.trim()).filter(Boolean) : null };
}
function refresh(id: string) {
  revalidatePath("/devlog"); revalidatePath(`/devlog/${id}`);
  revalidatePath("/admin/posts"); revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin"); revalidatePath("/");
}
export async function createPostAction(data: FormData): Promise<void> {
  await requireAdmin();
  let id = "", error = "";
  try { id = await createPost(data.get("slug"), input(data)); }
  catch (cause) { error = cause instanceof PostConflictError ? "duplicate" : "invalid"; }
  if (error) redirect(`/admin/posts/new?error=${error}`);
  refresh(id); redirect(`/admin/posts/${id}/edit?saved=1`);
}
export async function updatePostAction(data: FormData): Promise<void> {
  await requireAdmin();
  let id: string;
  try { id = requirePostId(data.get("id")); } catch { redirect("/admin/posts?error=invalid"); }
  let failed = false;
  try { await updatePost(id, input(data)); } catch { failed = true; }
  if (failed) redirect(`/admin/posts/${id}/edit?error=invalid`);
  refresh(id); redirect(`/admin/posts/${id}/edit?saved=1`);
}
export async function deletePostAction(data: FormData): Promise<void> {
  await requireAdmin();
  let id: string;
  try { id = requirePostId(data.get("id")); } catch { redirect("/admin/posts?error=invalid"); }
  let failed = false;
  try { await deletePost(id); } catch { failed = true; }
  if (failed) redirect("/admin/posts?error=failed");
  refresh(id); redirect("/admin/posts?saved=1");
}
export async function changePostStatusAction(data: FormData): Promise<void> {
  await requireAdmin();
  let id: string;
  try { id = requirePostId(data.get("id")); } catch { redirect("/admin/posts?error=invalid"); }
  let failed = false;
  try { await setPostStatus(id, data.get("status")); } catch { failed = true; }
  if (failed) redirect("/admin/posts?error=failed");
  refresh(id); redirect("/admin/posts?saved=1");
}
