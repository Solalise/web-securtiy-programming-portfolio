import { commentActivity } from "@/lib/content-interactions";
import { CommentEntry } from "@/components/ContentComments";
import { BookmarkFilter, PersonalPagination } from "@/components/PersonalTools";
import { personalQuery } from "@/lib/bookmark-validation";
export const metadata = { title: "내 댓글" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, query = personalQuery(params), data = await commentActivity(params);
  return <section className="py-10"><h1 className="text-3xl font-bold">내 댓글</h1><BookmarkFilter type={query.type} /><p className="mt-5 text-sm text-slate-500">공개된 콘텐츠에 작성한 내 댓글과 숨김 상태를 확인합니다.</p><div className="mt-6 grid gap-5">{data.items.map(item => <CommentEntry key={item.id} entry={item} target={item.target ? { ...item.target, windows: [] } : undefined} />)}</div>{!data.items.length ? <p className="mt-6">이 페이지에 표시할 댓글이 없습니다.</p> : null}<PersonalPagination path="/mypage/comments" {...data} type={query.type} /></section>;
}
