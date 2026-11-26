import { ownContentLikes, contentSummary } from "@/lib/content-interactions";
import InteractionControls from "@/components/InteractionControls";
import { PersonalPagination, BookmarkFilter } from "@/components/PersonalTools";
import { personalQuery } from "@/lib/bookmark-validation";
export const metadata = { title: "내 좋아요" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
 const params = await searchParams, query = personalQuery(params), data = await ownContentLikes(params);
 const records = await Promise.all(data.items.map(async target => ({ target, summary: await contentSummary(target.type, target.id) })));
 return <section className="py-10"><h1 className="text-3xl font-bold">내 좋아요</h1><BookmarkFilter type={query.type} /><div className="mt-6 grid gap-5">{records.map(({ target, summary }) => <article key={`${target.type}:${target.id}`} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-xs text-blue-600">{target.type === "post" ? "개발 로그" : "프로젝트"}</p><a href={target.href} className="mt-2 block text-lg font-bold">{target.title}</a><InteractionControls type={target.type} id={target.id} summary={summary} href={target.href} /></article>)}</div>{!records.length ? <p className="mt-6">이 페이지에 좋아요한 공개 콘텐츠가 없습니다.</p> : null}<PersonalPagination path="/mypage/likes" {...data} type={query.type} /></section>;
}
