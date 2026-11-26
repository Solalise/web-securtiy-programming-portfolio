"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/require-user";
import { consumePersonalOperation, consumeInteractionLimit } from "@/lib/request-rate-limit";
import { changeOwnNickname, changeOwnPassword } from "@/lib/profile";
import { removeOwnLike } from "@/lib/mypage";
export async function changeNicknameAction(data: FormData): Promise<void> {
  const session = await requireUser();
  let failed = false;
  try { if (!await consumePersonalOperation("profileName", session.user.id, await headers())) throw Error(); await changeOwnNickname(data.get("name")); } catch { failed = true; }
  if (failed) redirect("/mypage/profile?error=invalid");
  revalidatePath("/mypage"); revalidatePath("/mypage/profile"); redirect("/mypage/profile?saved=1");
}
export async function changePasswordAction(data: FormData): Promise<void> {
  const session = await requireUser();
  let failed = false;
  try { if (!await consumePersonalOperation("profilePassword", session.user.id, await headers())) throw Error(); await changeOwnPassword(data.get("currentPassword"), data.get("password"), data.get("confirmation")); } catch { failed = true; }
  if (failed) redirect("/mypage/profile?error=password");
  revalidatePath("/mypage", "layout");
  await signOut({ redirectTo: "/login?changed=1" });
}
export async function removeOwnLikeAction(data: FormData): Promise<void> {
  const session = await requireUser();
  let failed = false;
  try { if (!await consumeInteractionLimit("like", `user:${session.user.id}`, await headers())) throw Error(); await removeOwnLike(data.get("slug")); } catch { failed = true; }
  if (failed) redirect("/mypage/likes?error=failed");
  revalidatePath("/mypage"); revalidatePath("/mypage/likes"); revalidatePath("/projects"); redirect("/mypage/likes?saved=1");
}
