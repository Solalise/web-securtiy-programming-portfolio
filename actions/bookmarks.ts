"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getVerifiedUser, requireUser } from "@/lib/require-user";
import { consumePersonalOperation } from "@/lib/request-rate-limit";
import { saveBookmark, removeBookmark, removeTemporaryBookmark, mergeTemporaryBookmarks } from "@/lib/bookmarks";
import { writeTemporaryBookmarks } from "@/lib/bookmark-cookie";
function refresh() { for (const path of ["/bookmarks", "/mypage", "/mypage/bookmarks", "/projects", "/devlog"]) revalidatePath(path); revalidatePath("/projects/[id]", "page"); revalidatePath("/devlog/[id]", "page"); }
async function gate(operation: "bookmarkAdd" | "bookmarkRemove" | "bookmarkMerge") {
  const session = await getVerifiedUser();
  if (!session && (await auth())?.user) throw Error("Account unavailable");
  if (!await consumePersonalOperation(operation, session?.user.id, await headers())) throw Error("Rate limit");
}
export async function bookmarkAction(_previous: { ok: boolean; message: string }, data: FormData) {
  try {
    const operation = data.get("operation");
    if (operation !== "add" && operation !== "remove") throw Error("Invalid operation");
    await gate(operation === "add" ? "bookmarkAdd" : "bookmarkRemove");
    if (operation === "add") await saveBookmark(data.get("type"), data.get("id"));
    else await removeBookmark(data.get("type"), data.get("id"));
    refresh(); return { ok: true, message: operation === "add" ? "북마크에 저장했습니다." : "북마크에서 삭제했습니다." };
  } catch { return { ok: false, message: "처리하지 못했습니다. 임시 저장은 최대 15개이며, 입력·계정 상태를 확인하거나 잠시 후 다시 시도해주세요." }; }
}
export async function mergeBookmarksAction(data: FormData): Promise<void> {
  await requireUser();
  let remaining = 0, failed = false;
  try { await gate("bookmarkMerge"); remaining = (await mergeTemporaryBookmarks(data.get("confirm"))).remaining; } catch { failed = true; }
  if (failed) redirect("/mypage/bookmarks?error=merge");
  refresh(); redirect(`/mypage/bookmarks?${remaining ? "error=partial" : "saved=1"}`);
}
export async function clearTemporaryBookmarksAction(): Promise<void> {
  let failed = false;
  try { await gate("bookmarkRemove"); await writeTemporaryBookmarks([]); } catch { failed = true; }
  if (failed) redirect("/bookmarks?error=failed");
  refresh(); redirect("/bookmarks?saved=1");
}
export async function removeTemporaryBookmarkAction(data: FormData): Promise<void> {
  let failed = false;
  try { await gate("bookmarkRemove"); await removeTemporaryBookmark(data.get("type"), data.get("id")); } catch { failed = true; }
  if (failed) redirect("/bookmarks?error=failed");
  refresh(); redirect("/bookmarks?saved=1");
}
