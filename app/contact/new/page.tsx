import type { Metadata } from "next";
import Link from "next/link";

import ContactForm from "@/components/ContactForm";
import { getVerifiedUser } from "@/lib/require-user";
import { getContactProjectOptions } from "@/lib/contacts";

export const metadata: Metadata = {
  title: "문의 작성",
  description: "Q&A 게시판에 새로운 문의를 작성합니다.",
};

export const dynamic = "force-dynamic";

export default async function NewContactPage() {
  const [session, projects] = await Promise.all([getVerifiedUser(), getContactProjectOptions()]);
  return (
    <section className="py-16 sm:py-24">
      <Link href="/contact" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
        ← 문의 목록
      </Link>
      <p className="mt-8 text-sm font-semibold tracking-[0.18em] text-blue-600">WRITE</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">문의 작성</h1>
      <p className="mt-4 max-w-2xl text-sm leading-7 text-zinc-600 sm:text-base">
        {session ? "로그인한 계정의 문의로 저장됩니다. 내 문의 목록에서 답변을 확인할 수 있습니다." : "답변 확인과 작성글 관리를 위해 작성 비밀번호를 잊지 않도록 보관해 주세요."}
      </p>
      <div className="mt-10 max-w-3xl">
        <ContactForm signedIn={Boolean(session)} projects={projects} initialName={session?.user.name ?? ""} initialEmail={session?.user.email ?? ""} />
      </div>
    </section>
  );
}
