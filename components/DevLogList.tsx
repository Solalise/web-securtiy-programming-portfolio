import Link from "next/link";
import DevLogCard from "@/components/DevLogCard";
import { postCategories, type PostParams } from "@/lib/post-validation";
import type { BlogPost } from "@/types/devlog";

export default function DevLogList({ devLogs, query, total, page, pages }: { devLogs: BlogPost[]; query: PostParams; total: number; page: number; pages: number }) {
  const text = (key: string) => typeof query[key] === "string" ? query[key] : "";
  const pageLink = (next: number) => { const params = new URLSearchParams(); for (const key of ["q", "category", "tag"]) if (text(key)) params.set(key, text(key)); params.set("page", String(next)); return `/devlog?${params}`; };
  const input = "h-12 min-w-0 rounded-lg border border-zinc-300 bg-white px-4 text-sm text-zinc-900";
  return <div><form action="/devlog" className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-2 sm:p-5">
    <label className="grid gap-2 text-sm font-semibold sm:col-span-2" htmlFor="devlog-search">제목 · 본문 검색<input id="devlog-search" name="q" type="search" maxLength={80} defaultValue={text("q")} placeholder="개발 로그 검색…" className={input} /></label>
    <label className="grid gap-2 text-sm font-semibold">카테고리<select name="category" defaultValue={text("category")} className={input}><option value="">전체</option>{postCategories.map(category => <option key={category}>{category}</option>)}</select></label>
    <label className="grid gap-2 text-sm font-semibold">기술 태그<input name="tag" maxLength={40} defaultValue={text("tag")} placeholder="예: Next.js" className={input} /></label>
    <button className="a-button a-button-primary justify-self-start">검색 · 필터 적용</button><Link href="/devlog" className="justify-self-start self-center text-sm text-zinc-600">필터 초기화</Link>
  </form><p className="mt-7 text-sm text-zinc-500">{total}개의 개발 로그</p>{devLogs.length ? <div className="devlog-list">{devLogs.map(post => <DevLogCard key={post.id} devLog={post} />)}</div> : <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-16 text-center"><p className="font-semibold text-zinc-800">검색 결과가 없습니다.</p><p className="mt-2 text-sm text-zinc-500">다른 검색어나 태그를 선택해 보세요.</p></div>}
    <nav className="mt-8 flex flex-wrap items-center gap-5" aria-label="개발 로그 페이지">{page > 1 ? <Link href={pageLink(page - 1)} className="a-button a-button-secondary">이전</Link> : null}<span>{page} / {pages}</span>{page < pages ? <Link href={pageLink(page + 1)} className="a-button a-button-secondary">다음</Link> : null}</nav>
  </div>;
}
