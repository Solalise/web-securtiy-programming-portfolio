"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getFormText } from "@/lib/input-validation";
import { isEmail, isNickname, isSignupPassword, normalizeEmail } from "@/lib/auth-validation";
import { consumeSignupAttempt } from "@/lib/request-rate-limit";
import { EmailUnavailableError, registerMember } from "@/lib/users";

export type SignupState = { message: string; fieldErrors?: Partial<Record<"name" | "email" | "password" | "confirmPassword", string>> };

export async function signupAction(_previous: SignupState, data: FormData): Promise<SignupState> {
  const name = getFormText(data, "name");
  const email = normalizeEmail(data.get("email"));
  const password = data.get("password");
  const confirm = data.get("confirmPassword");
  const errors: NonNullable<SignupState["fieldErrors"]> = {};
  if (!isNickname(name)) errors.name = "닉네임은 문자·숫자·공백·밑줄·하이픈으로 2~30자 입력해 주세요.";
  if (!isEmail(email)) errors.email = "올바른 이메일을 254자 이내로 입력해 주세요.";
  if (!isSignupPassword(password)) errors.password = "비밀번호는 9자 이상 입력해 주세요. 너무 긴 비밀번호는 사용할 수 없습니다.";
  if (typeof confirm !== "string" || password !== confirm) errors.confirmPassword = "비밀번호 확인이 일치하지 않습니다.";
  if (Object.keys(errors).length || typeof password !== "string") return { message: "입력 내용을 확인해 주세요.", fieldErrors: errors };
  if (!(await consumeSignupAttempt(email, await headers()))) return { message: "가입 요청이 너무 많습니다. 15분 후 다시 시도해 주세요." };
  try {
    await registerMember({ name, email, password });
  } catch (error: unknown) {
    return { message: error instanceof EmailUnavailableError ? "이 이메일로 가입할 수 없습니다. 다른 이메일을 사용하거나 로그인해 주세요." : "가입을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  redirect("/login?registered=1");
}
