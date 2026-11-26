"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/require-user";
import { requireAdmin } from "@/lib/require-admin";
import { consumeGuestbookOperation } from "@/lib/request-rate-limit";
import { createGuestbookEntry, updateOwnGuestbook, deleteOwnGuestbook, setGuestbookVisibility, deleteAdminGuestbook, saveGuestbookReply, deleteGuestbookReply } from "@/lib/guestbook";

function refresh() {
  revalidatePath("/guestbook");
  revalidatePath("/admin/guestbook");
  revalidatePath("/admin");
  revalidatePath("/mypage");
  revalidatePath("/mypage/guestbook");
}
async function userGate(operation: "create" | "update" | "delete", returnTo = "/guestbook") {
  const session = await requireUser();
  if (!await consumeGuestbookOperation(operation, session.user.id, await headers())) redirect(`${returnTo}?error=rate`);
}
async function adminGate(operation: "update" | "delete") {
  const session = await requireAdmin();
  if (!await consumeGuestbookOperation(operation, session.user.id, await headers())) redirect("/admin/guestbook?error=rate");
}
export async function createGuestbookAction(data: FormData): Promise<void> {
  await userGate("create");
  let failed = false;
  try { await createGuestbookEntry(data.get("body")); } catch { failed = true; }
  if (failed) redirect("/guestbook?error=invalid");
  refresh(); redirect("/guestbook?saved=1");
}
export async function updateGuestbookAction(data: FormData): Promise<void> {
  const returnTo = data.get("returnTo") === "/mypage/guestbook" ? "/mypage/guestbook" : "/guestbook";
  await userGate("update", returnTo);
  let failed = false;
  try { await updateOwnGuestbook(data.get("id"), data.get("body")); } catch { failed = true; }
  if (failed) redirect(`${returnTo}?error=invalid`);
  refresh(); redirect(`${returnTo}?saved=1`);
}
export async function deleteGuestbookAction(data: FormData): Promise<void> {
  const returnTo = data.get("returnTo") === "/mypage/guestbook" ? "/mypage/guestbook" : "/guestbook";
  await userGate("delete", returnTo);
  let failed = false;
  try { await deleteOwnGuestbook(data.get("id")); } catch { failed = true; }
  if (failed) redirect(`${returnTo}?error=invalid`);
  refresh(); redirect(`${returnTo}?saved=1`);
}
export async function changeGuestbookVisibilityAction(data: FormData): Promise<void> {
  await adminGate("update");
  let failed = false;
  try { await setGuestbookVisibility(data.get("id"), data.get("status")); } catch { failed = true; }
  if (failed) redirect("/admin/guestbook?error=invalid");
  refresh(); redirect("/admin/guestbook?saved=1");
}
export async function deleteAdminGuestbookAction(data: FormData): Promise<void> {
  await adminGate("delete");
  let failed = false;
  try { await deleteAdminGuestbook(data.get("id")); } catch { failed = true; }
  if (failed) redirect("/admin/guestbook?error=invalid");
  refresh(); redirect("/admin/guestbook?saved=1");
}
export async function saveGuestbookReplyAction(data: FormData): Promise<void> {
  await adminGate("update");
  let failed = false;
  try { await saveGuestbookReply(data.get("id"), data.get("reply")); } catch { failed = true; }
  if (failed) redirect("/admin/guestbook?error=invalid");
  refresh(); redirect("/admin/guestbook?saved=1");
}
export async function deleteGuestbookReplyAction(data: FormData): Promise<void> {
  await adminGate("update");
  let failed = false;
  try { await deleteGuestbookReply(data.get("id")); } catch { failed = true; }
  if (failed) redirect("/admin/guestbook?error=invalid");
  refresh(); redirect("/admin/guestbook?saved=1");
}
