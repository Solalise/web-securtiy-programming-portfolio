import Link from "next/link";
import { getMypageOverview } from "@/lib/mypage";
import { readTemporaryBookmarks } from "@/lib/bookmark-cookie";
import { BookmarkItems, MergeBookmarks } from "@/components/PersonalTools";
export const metadata = { title: "마이페이지" };
export default async function Mypage() {
  const data = await getMypageOverview(), pending = await readTemporaryBookmarks();
  const labels = { bookmarks: "북마크", contacts: "내 문의", guestbook: "내 방명록", likes: "좋아요 저장 기록", comments: "내 댓글 기록" };
  return <section className="py-10"><h1 className="text-3xl font-bold">마이페이지</h1><div className="mt-6 rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-xl font-bold">{data.profile.name}</h2><p className="mt-3 text-sm">{data.profile.email}</p><p className="mt-2 text-sm text-slate-500">가입일 {data.profile.createdAt.slice(0, 10)}</p></div><div className="my-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(data.counts).map(([key, count]) => <Link key={key} href={`/mypage/${key}`} className="rounded-xl border border-slate-200 bg-white p-5"><p>{labels[key as keyof typeof labels]}</p><strong className="mt-2 block text-2xl text-blue-700">{count}</strong></Link>)}</div><MergeBookmarks count={pending.length} email={data.profile.email} /><h2 className="mt-10 text-xl font-bold">최근 저장한 공개 콘텐츠</h2><BookmarkItems items={data.recent} />{!data.recent.length ? <p className="mt-5 text-slate-500">표시할 공개 콘텐츠가 없습니다.</p> : null}</section>;
}
