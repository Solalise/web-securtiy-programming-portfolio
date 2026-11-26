"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { deleteAdminNotice, saveAdminNotice, setMemberActive } from "@/lib/admin-management";

export async function changeMemberActiveAction(data: FormData): Promise<void> {
  await requireAdmin();
  const active = data.get("active");
  if (active !== "true" && active !== "false") redirect("/admin/users?error=invalid");
  let failed = false;
  try { await setMemberActive(data.get("id"), active === "true"); } catch { failed = true; }
  if (failed) redirect("/admin/users?error=failed");
  revalidatePath("/admin/users"); revalidatePath("/admin");
  redirect("/admin/users?saved=1");
}
export async function saveNoticeAction(data: FormData): Promise<void> {
  await requireAdmin();
  let failed = false;
  try { await saveAdminNotice(data.get("id") || undefined, data.get("title"), data.get("content")); } catch { failed = true; }
  if (failed) redirect("/admin/notices?error=failed");
  revalidatePath("/notices"); revalidatePath("/admin/notices"); revalidatePath("/admin");
  redirect("/admin/notices?saved=1");
}
export async function deleteNoticeAction(data: FormData): Promise<void> {
  await requireAdmin();
  let failed = false;
  try { await deleteAdminNotice(data.get("id")); } catch { failed = true; }
  if (failed) redirect("/admin/notices?error=failed");
  revalidatePath("/notices"); revalidatePath("/admin/notices"); revalidatePath("/admin");
  redirect("/admin/notices?saved=1");
}
