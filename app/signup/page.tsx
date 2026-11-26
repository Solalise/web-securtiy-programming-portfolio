import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import SignupForm from "@/components/SignupForm";
import { getVerifiedUser } from "@/lib/require-user";

export const metadata: Metadata = { title: "회원가입" };

export default async function SignupPage() {
  const session = await getVerifiedUser();
  if (session) redirect(session.user.role === "admin" ? "/admin" : "/");
  return <section className="mx-auto max-w-md py-16 sm:py-24">
    <h1 className="text-3xl font-bold tracking-tight text-zinc-950">회원가입</h1>
    <p className="mt-4 text-sm leading-6 text-zinc-600">포트폴리오 프로젝트에 댓글과 좋아요를 남길 수 있습니다.</p>
    <SignupForm />
    <p className="mt-6 text-sm text-zinc-600">이미 계정이 있나요? <Link href="/login" className="font-semibold text-blue-600 underline">로그인</Link></p>
  </section>;
}
