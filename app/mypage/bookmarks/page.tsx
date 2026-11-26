import { getOwnBookmarks } from "@/lib/bookmarks";
import { getOwnProfile } from "@/lib/profile";
import { readTemporaryBookmarks } from "@/lib/bookmark-cookie";
import { personalQuery } from "@/lib/bookmark-validation";
import { BookmarkItems, BookmarkFilter, PersonalPagination, PersonalFeedback, MergeBookmarks } from "@/components/PersonalTools";
export const metadata = { title: "내 북마크" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, { type } = personalQuery(params);
  const [data, profile, pending] = await Promise.all([getOwnBookmarks(params), getOwnProfile(), readTemporaryBookmarks()]);
  return <section className="py-10"><h1 className="text-3xl font-bold">내 북마크</h1><PersonalFeedback params={params} /><MergeBookmarks count={pending.length} email={profile.email} /><BookmarkFilter type={type} /><p className="mt-5 text-sm text-slate-500">저장 기록 {data.total}개 · 비공개 또는 삭제된 콘텐츠는 표시하지 않습니다.</p><BookmarkItems items={data.items} />{!data.items.length ? <p className="mt-6">이 페이지에 표시할 공개 북마크가 없습니다.</p> : null}<PersonalPagination path="/mypage/bookmarks" {...data} type={type} /></section>;
}
