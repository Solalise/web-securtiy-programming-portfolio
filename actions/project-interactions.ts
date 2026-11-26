"use server";
// Compatibility entry points: resolve a current public slug, then use stable-ID services.
import { getProject } from "@/lib/projects";
import { isProjectSlug, getFormText } from "@/lib/input-validation";
import { setContentLike, createContentComment, changeOwnComment } from "@/lib/content-interactions";
import { revalidatePath } from "next/cache";
async function target(slug: unknown) {
  if (!isProjectSlug(slug)) throw Error("Content unavailable");
  const project = await getProject(slug);
  if (!project?.bookmarkId) throw Error("Content unavailable");
  return project.bookmarkId;
}
function refresh() { revalidatePath("/projects"); revalidatePath("/projects/[id]", "page"); revalidatePath("/mypage"); revalidatePath("/mypage/likes"); revalidatePath("/mypage/comments"); revalidatePath("/admin/comments"); }
export async function likeProjectAction(slug: unknown, operation: "add" | "remove" = "add") {
  try { const result = await setContentLike("project", await target(slug), operation); refresh(); return { ok: true, ...result, message: operation === "add" ? "좋아요를 저장했습니다." : "좋아요를 취소했습니다." }; }
  catch { return { ok: false, message: "상호작용을 처리하지 못했습니다." }; }
}
type State = { status: "idle" | "success" | "error"; message: string };
export async function createProjectCommentAction(_previous: State, data: FormData): Promise<State> {
  try { await createContentComment("project", await target(getFormText(data, "projectSlug")), data.get("content"), data.get("authorName")); refresh(); return { status: "success", message: "댓글을 등록했습니다." }; }
  catch { return { status: "error", message: "댓글을 등록하지 못했습니다. 입력·계정 상태를 확인하거나 잠시 후 다시 시도해주세요." }; }
}
export async function updateProjectCommentAction(_previous: State, data: FormData): Promise<State> {
  try { await changeOwnComment("project", await target(getFormText(data, "projectSlug")), data.get("commentId"), "update", data.get("content")); refresh(); return { status: "success", message: "댓글을 수정했습니다." }; }
  catch { return { status: "error", message: "댓글을 수정하지 못했습니다." }; }
}
export async function deleteProjectCommentAction(_previous: State, data: FormData): Promise<State> {
  try { await changeOwnComment("project", await target(getFormText(data, "projectSlug")), data.get("commentId"), "delete"); refresh(); return { status: "success", message: "댓글을 삭제했습니다." }; }
  catch { return { status: "error", message: "댓글을 삭제하지 못했습니다." }; }
}
