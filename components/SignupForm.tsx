"use client";

import { useActionState } from "react";
import { signupAction, type SignupState } from "@/actions/signup";
import FormSubmitButton from "@/components/FormSubmitButton";

const initialState: SignupState = { message: "" };
const inputClass = "mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function SignupForm() {
  const [state, action] = useActionState(signupAction, initialState);
  const fields = [
    { name: "name", label: "닉네임", type: "text", autoComplete: "nickname", minLength: 2, maxLength: 30 },
    { name: "email", label: "이메일", type: "email", autoComplete: "email", maxLength: 254 },
    { name: "password", label: "비밀번호", type: "password", autoComplete: "new-password", minLength: 12, maxLength: 72 },
    { name: "confirmPassword", label: "비밀번호 확인", type: "password", autoComplete: "new-password", minLength: 12, maxLength: 72 },
  ] as const;
  return <form action={action} className="mt-8 space-y-5 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
    {state.message ? <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{state.message}</p> : null}
    {fields.map(field => {
      const error = state.fieldErrors?.[field.name];
      const { label, ...input } = field;
      return <div key={field.name}>
        <label htmlFor={`signup-${field.name}`} className="block text-sm font-semibold text-zinc-800">{label}</label>
        <input {...input} id={`signup-${field.name}`} required className={inputClass} aria-invalid={Boolean(error)} aria-describedby={[field.name === "password" ? "password-policy" : "", error ? `${field.name}-error` : ""].filter(Boolean).join(" ") || undefined} />
        {field.name === "password" ? <p id="password-policy" className="mt-2 text-sm text-zinc-600">12자 이상, UTF-8 기준 72바이트 이하로 입력해 주세요.</p> : null}
        {error ? <p id={`${field.name}-error`} className="mt-2 text-sm text-red-700">{error}</p> : null}
      </div>;
    })}
    <FormSubmitButton pendingText="가입 처리 중...">회원가입</FormSubmitButton>
  </form>;
}
