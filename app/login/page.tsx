import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { loginAction } from "@/actions/auth";
import { getVerifiedUser } from "@/lib/require-user";
import Link from "next/link";
import FormSubmitButton from "@/components/FormSubmitButton";

export const metadata: Metadata = {
  title: "로그인",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; registered?: string | string[]; changed?: string | string[] }>;
}) {
  const [session, { error, registered, changed }] = await Promise.all([getVerifiedUser(), searchParams]);

  if (session) {
    redirect(session.user.role === "admin" ? "/admin" : "/");
  }

  const hasError = error === "credentials" || error === "repeated";

  return (
    <section className="mx-auto max-w-md py-16 sm:py-24">
      <p className="mb-3 text-sm font-semibold text-blue-600">ACCOUNT</p>
      <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
        로그인
      </h1>
      <p className="mt-4 text-sm leading-6 text-zinc-600">
        일반 회원과 기존 관리자 계정으로 로그인할 수 있습니다.
      </p>

      {changed === "1" ? <p role="status" className="mt-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-800">비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해주세요.</p> : null}
      {registered === "1" ? <p role="status" className="mt-6 rounded-lg bg-green-50 p-4 text-sm text-green-800">회원가입이 완료되었습니다. 로그인해 주세요.</p> : null}
      <form
        action={loginAction}
        className="mt-10 space-y-5 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8"
      >
        {hasError ? (
          <p
            role="alert"
            className="break-keep rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
          >
            <span className="block">이메일 또는 비밀번호를 잘못 입력했습니다.</span>
            {error === "repeated" ? <span className="mt-1 block">3회 연속 로그인에 실패했습니다. 반복 시도로 로그인이 제한될 경우 15분 후 다시 시도해 주세요.</span> : null}
          </p>
        ) : null}

        <div>
          <label
            htmlFor="email"
            className="mb-2 block text-sm font-semibold text-zinc-800"
          >
            이메일
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
            className="min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-sm font-semibold text-zinc-800"
          >
            비밀번호
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <FormSubmitButton pendingText="로그인 중...">로그인</FormSubmitButton>
      </form>
      <p className="mt-6 text-sm text-zinc-600">계정이 없나요? <Link href="/signup" className="font-semibold text-blue-600 underline">회원가입</Link></p>
    </section>
  );
}
