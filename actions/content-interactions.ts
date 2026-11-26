"use server";
import { revalidatePath } from "next/cache";
import { setContentLike, createContentComment, changeOwnComment, moderateComment, publicComments, recordContentView } from "@/lib/content-interactions";
import { requireAdmin } from "@/lib/require-admin";
import { requireUser } from "@/lib/require-user";
function refresh() {
  for (const path of ["/projects", "/devlog", "/mypage", "/mypage/likes", "/mypage/comments", "/admin", "/admin/comments"]) revalidatePath(path);
  revalidatePath("/projects/[id]", "page"); revalidatePath("/devlog/[id]", "page");
}
export async function setLikeAction(type: unknown, id: unknown, operation: unknown) {
  try { const result = await setContentLike(type, id, operation); refresh(); return { ok: true, message: operation === "add" ? "좋아요를 저장했습니다." : "좋아요를 취소했습니다.", ...result }; }
  catch { return { ok: false, message: "처리하지 못했습니다. 콘텐츠·계정 상태를 확인하거나 잠시 후 다시 시도해주세요." }; }
}
export async function commentAction(_previous: { ok: boolean; message: string }, data: FormData) {
  try {
    const operation = data.get("operation");
    if (operation === "create") await createContentComment(data.get("type"), data.get("contentId"), data.get("content"), data.get("authorName"));
    else if (operation === "update" || operation === "delete") { await requireUser(); await changeOwnComment(data.get("type"), data.get("contentId"), data.get("commentId"), operation, data.get("content")); }
    else throw Error("Invalid operation");
    refresh(); return { ok: true, message: "댓글에 반영했습니다." };
  } catch { return { ok: false, message: "처리하지 못했습니다. 입력 내용·접근 권한을 확인하거나 잠시 후 다시 시도해주세요." }; }
}
export async function moderateCommentAction(_previous: { ok: boolean; message: string }, data: FormData) {
  try { await requireAdmin(); await moderateComment(data.get("commentId"), data.get("operation")); refresh(); return { ok: true, message: "관리 작업을 반영했습니다." }; }
  catch { return { ok: false, message: "처리하지 못했습니다. 입력·관리자 권한을 확인하거나 잠시 후 다시 시도해주세요." }; }
}
export async function loadCommentsAction(type: unknown, id: unknown, page: unknown) {
  try { return { ok: true as const, data: await publicComments(type, id, { page }) }; }
  catch { return { ok: false as const, message: "댓글을 불러오지 못했습니다." }; }
}
export async function recordViewAction(type: unknown, id: unknown) {
  try { return { ok: true, ...await recordContentView(type, id) }; }
  catch { return { ok: false, recorded: false }; }
}
