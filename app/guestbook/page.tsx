import Link from "next/link";
import { getPublicGuestbook } from "@/lib/guestbook";
import { getVerifiedUser } from "@/lib/require-user";
import { createGuestbookAction } from "@/actions/guestbook";
import GuestbookEntryCard from "@/components/GuestbookEntryCard";
import GuestbookFeedback from "@/components/GuestbookFeedback";
import FormSubmitButton from "@/components/FormSubmitButton";
import type { GuestbookParams } from "@/lib/guestbook-validation";
import { presentationGuestbook } from "@/data/community-content";

export const dynamic = "force-dynamic";
export const metadata = { title: "방명록", description: "포트폴리오를 방문한 소감을 남겨주세요." };
export default async function GuestbookPage({ searchParams }: { searchParams: Promise<GuestbookParams> }) {
  const params = await searchParams;
  const [session, data] = await Promise.all([getVerifiedUser(), getPublicGuestbook(params)]);
  const additionalEntries = data.q
    ? presentationGuestbook.filter(entry => `${entry.authorName} ${entry.body}`.toLocaleLowerCase().includes(data.q.toLocaleLowerCase()))
    : presentationGuestbook;
  const entries = data.page === 1 ? [...data.items, ...additionalEntries] : data.items;
  return <section className="py-16 sm:py-24"><p className="text-sm font-bold tracking-widest text-blue-600">GUESTBOOK</p><h1 className="mt-3 text-3xl font-bold text-slate-950 sm:text-4xl">방명록</h1><p className="mt-5 text-slate-600">방문해주셔서 감사합니다. 포트폴리오를 둘러본 소감이나 응원의 말을 남겨주세요.</p><GuestbookFeedback params={params} />
    <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5 sm:p-7">{session ? <form action={createGuestbookAction} className="grid gap-4"><label htmlFor="guestbook-body" className="grid gap-3 text-sm font-semibold text-slate-800">방명록 남기기<textarea id="guestbook-body" name="body" rows={4} required minLength={1} maxLength={500} aria-describedby="guestbook-help" placeholder="방문 소감을 남겨주세요." className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm" /></label><p id="guestbook-help" className="text-xs text-slate-500">최대 500자 · 작성한 내용과 계정 닉네임은 공개됩니다.</p><div><FormSubmitButton pendingText="등록 중…">방명록 등록</FormSubmitButton></div></form> : <div><h2 className="font-bold text-slate-900">로그인하고 방문 소감을 남겨주세요.</h2><div className="mt-4 flex flex-wrap gap-3"><Link href="/login" className="a-button a-button-primary">로그인</Link><Link href="/signup" className="a-button a-button-secondary">회원가입</Link></div></div>}</div>
    <p className="mb-5 mt-10 text-sm text-slate-500">공개 방명록 {data.total + additionalEntries.length}개</p><div className="grid gap-5">{entries.map(entry => <GuestbookEntryCard key={entry.id} entry={entry} editable />)}</div>{!entries.length ? <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">아직 등록된 공개 방명록이 없습니다.</p> : null}
    <nav aria-label="방명록 페이지" className="mt-8 flex items-center gap-5">{data.page > 1 ? <Link href={`/guestbook?page=${data.page - 1}`} className="a-button a-button-secondary">이전</Link> : null}<span>{data.page} / {data.pages}</span>{data.page < data.pages ? <Link href={`/guestbook?page=${data.page + 1}`} className="a-button a-button-secondary">다음</Link> : null}</nav>
  </section>;
}
