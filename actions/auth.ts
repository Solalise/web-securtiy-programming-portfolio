"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

import { signIn, signOut } from "@/auth";
import { normalizeEmail } from "@/lib/auth-validation";

export async function loginAction(formData: FormData): Promise<void> {
  const cookieStore = await cookies();
  // This counter controls feedback only; authentication limits stay server-side.
  async function failedLogin(): Promise<never> {
    const previous = Number(cookieStore.get("login-feedback-failures")?.value || 0);
    const failures = Math.min(3, (Number.isInteger(previous) && previous > 0 ? previous : 0) + 1);
    cookieStore.set("login-feedback-failures", String(failures), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 15 * 60,
    });
    redirect(`/login?error=${failures >= 3 ? "repeated" : "credentials"}`);
  }
  const email = normalizeEmail(formData.get("email"));
  const rawPassword = formData.get("password");
  const password = typeof rawPassword === "string" ? rawPassword : "";

  if (!email || !password) {
    await failedLogin();
  }

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: "/login",
      redirect: false,
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      await failedLogin();
    }

    throw error;
  }
  cookieStore.delete("login-feedback-failures");
  redirect("/login");
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
