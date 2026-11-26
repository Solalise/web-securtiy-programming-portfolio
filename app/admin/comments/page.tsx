import { commentActivity } from "@/lib/content-interactions";
import { CommentEntry } from "@/components/ContentComments";
import { AdminPagination, AdminSearch } from "@/components/AdminListTools";
import type { AdminParams } from "@/lib/admin-query";
export const metadata = { title: "댓글 관리" };
export default async function Page({ searchParams }: { searchParams: Promise<AdminParams> }) {
  const params = await searchParams, data = await commentActivity(params, true);
  return <section><h1>댓글 관리</h1><p className="admin-muted">관리자는 원문을 수정하지 않고 숨김·복구·삭제만 할 수 있습니다. 연결 근거가 없는 기존 댓글의 대상을 임의로 지정하지 않습니다.</p><form className="admin-filters"><AdminSearch q={data.q} /><label>대상 유형<select name="type" defaultValue={typeof params.type === "string" ? params.type : ""}><option value="">전체</option><option value="project">프로젝트</option><option value="post">개발 로그</option></select></label><label>공개 상태<select name="status" defaultValue={data.status || ""}><option value="">전체</option><option value="visible">공개</option><option value="hidden">숨김</option></select></label><button className="admin-button">작성자 · 본문 검색</button></form><div className="mt-6 grid gap-5">{data.items.map(item => <CommentEntry key={item.id} entry={item} target={item.target ? { ...item.target, windows: [] } : undefined} admin />)}</div>{!data.items.length ? <p className="admin-message">조건에 맞는 댓글이 없습니다.</p> : null}<AdminPagination path="/admin/comments" params={params} {...data} /></section>;
}
