import { getOwnGuestbook } from "@/lib/guestbook";
import GuestbookEntryCard from "@/components/GuestbookEntryCard";
import { PersonalPagination, PersonalFeedback } from "@/components/PersonalTools";
export const metadata = { title: "내 방명록" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const data = await getOwnGuestbook(params);
  return <section className="py-10"><h1 className="text-3xl font-bold">내 방명록</h1><PersonalFeedback params={params} /><div className="mt-6 grid gap-5">{data.items.map(entry => <div key={entry.id}><p className="mb-2 text-sm text-blue-700">{entry.status === "hidden" ? "숨김" : "공개"}</p><GuestbookEntryCard entry={entry} editable returnTo="/mypage/guestbook" /></div>)}</div>{!data.items.length ? <p className="mt-6">작성한 방명록이 없습니다.</p> : null}<PersonalPagination path="/mypage/guestbook" {...data} /></section>;
}
