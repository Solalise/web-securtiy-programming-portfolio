import Link from "next/link";
import type { AdminParams } from "@/lib/admin-query";
export function AdminFeedback({ params }: { params: AdminParams }) { return params.error ? <p role="alert" className="admin-message">처리하지 못했습니다. 입력 내용과 접근 권한을 확인한 뒤 다시 시도해주세요.</p> : params.saved ? <p role="status" className="admin-message">변경 내용을 저장했습니다.</p> : null; }
export function AdminPagination({ path, params, page, pages, total }: { path: string; params: AdminParams; page: number; pages: number; total: number }) {
  const href = (next: number) => { const query = new URLSearchParams(); for (const key of ["q", "status", "author", "privacy", "category", "reply", "type", "source"]) if (typeof params[key] === "string") query.set(key, params[key]); query.set("page", String(next)); return `${path}?${query}`; };
  return <nav className="admin-pagination" aria-label="목록 페이지">{page > 1 ? <Link href={href(page - 1)} className="admin-button">이전</Link> : null}<span>{page} / {pages} 페이지 · 전체 {total}건</span>{page < pages ? <Link href={href(page + 1)} className="admin-button">다음</Link> : null}</nav>;
}
export function AdminSearch({ q }: { q: string }) { return <label>검색<input name="q" type="search" maxLength={80} defaultValue={q} placeholder="검색어" /></label>; }
