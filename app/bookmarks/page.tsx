import Link from "next/link";
import { getTemporaryBookmarkList } from "@/lib/bookmarks";
import { getVerifiedUser } from "@/lib/require-user";
import { personalQuery } from "@/lib/bookmark-validation";
import { BookmarkFilter, PersonalFeedback } from "@/components/PersonalTools";
import { clearTemporaryBookmarksAction, removeTemporaryBookmarkAction } from "@/actions/bookmarks";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
export const dynamic = "force-dynamic";
export const metadata = { title: "임시 북마크", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams, { type } = personalQuery(params);
  const [data, session] = await Promise.all([getTemporaryBookmarkList(params), getVerifiedUser()]);
  return <section className="py-16"><h1 className="text-3xl font-bold">이 브라우저의 임시 북마크</h1><PersonalFeedback params={params} /><p className="mt-5 text-sm text-slate-600">최대 15개·30일 동안 이 브라우저에 임시 저장합니다. 비공개·삭제된 항목의 내용은 표시하지 않습니다.</p>{session ? <Link href="/mypage/bookmarks" className="a-button a-button-primary mt-5">내 계정 북마크 · 병합 확인</Link> : <p className="mt-4 text-sm"><Link href="/login" className="text-blue-700">로그인</Link>하면 확인 후 계정에 저장할 수 있습니다.</p>}<BookmarkFilter type={type} /><div className="mt-6 grid gap-4">{data.items.map(item => <article key={`${item.type}:${item.id}`} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-xs text-blue-600">{item.type === "project" ? "프로젝트" : "개발 로그"}</p><h2 className="mt-2 text-lg font-bold"><Link href={item.href}>{item.title}</Link></h2><p className="mt-3 text-sm text-slate-600">{item.summary}</p><form action={removeTemporaryBookmarkAction} className="mt-4"><input name="type" type="hidden" value={item.type} /><input name="id" type="hidden" value={item.id} /><ConfirmSubmitButton className="a-button a-button-secondary" message="이 브라우저의 임시 북마크에서 삭제하시겠습니까?">임시 저장 삭제</ConfirmSubmitButton></form></article>)}</div>{!data.items.length ? <p className="mt-6">표시할 임시 북마크가 없습니다.</p> : null}{data.pending ? <form action={clearTemporaryBookmarksAction} className="mt-8"><ConfirmSubmitButton className="a-button a-button-secondary" message="이 브라우저의 임시 북마크를 모두 삭제하시겠습니까?">전체 임시 저장 삭제</ConfirmSubmitButton></form> : null}</section>;
}
