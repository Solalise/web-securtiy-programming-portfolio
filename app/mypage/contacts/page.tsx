import { personalQuery } from "@/lib/bookmark-validation";
import type { Metadata } from "next";
import Link from "next/link";
import { getOwnContacts } from "@/lib/contacts";
import { getContactStatusLabel } from "@/data/contact";

export const metadata: Metadata = { title: "내 문의", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OwnContactsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const params = await searchParams;
  const { page } = personalQuery(params);
  const result = await getOwnContacts(page);
  return <section className="py-16 sm:py-24">
    <h1 className="text-3xl font-bold text-zinc-950">내 문의</h1>
    <p className="mt-4 text-sm text-zinc-600">현재 계정으로 작성한 문의와 답변 상태를 확인합니다.</p>
    <Link href="/contact/new" className="mt-6 inline-block font-semibold text-blue-600">문의 작성</Link>
    {result.contacts.length ? <ul className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200">{result.contacts.map(contact => <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 py-5">
      <Link href={`/contact/${contact.id}`} className="break-words font-semibold text-zinc-950 hover:text-blue-600">{contact.isPrivate ? "[비공개] " : ""}{contact.title}</Link>
      <span className="text-sm text-zinc-600">{contact.createdAt.slice(0, 10)} · {getContactStatusLabel(contact.status)}</span>
    </li>)}</ul> : <p className="mt-8 text-zinc-600">이 계정으로 작성한 문의가 없습니다.</p>}
    {result.totalPages > 1 ? <nav aria-label="내 문의 페이지" className="mt-8 flex gap-5">
      {result.page > 1 ? <Link href={`/mypage/contacts?page=${result.page - 1}`}>이전</Link> : null}
      <span>{result.page} / {result.totalPages}</span>
      {result.page < result.totalPages ? <Link href={`/mypage/contacts?page=${result.page + 1}`}>다음</Link> : null}
    </nav> : null}
  </section>;
}
