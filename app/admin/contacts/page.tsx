import AdminBadge from "@/components/AdminBadge";
import Link from "next/link";
import { getAdminContactPage } from "@/lib/admin-management";
import { AdminPagination, AdminSearch } from "@/components/AdminListTools";
import { getContactStatusLabel } from "@/data/contact";
import type { AdminParams } from "@/lib/admin-query";
export const dynamic = "force-dynamic";
export const metadata = { title: "문의 관리" };
export default async function Contacts({ searchParams }: { searchParams: Promise<AdminParams> }) {
  const params = await searchParams, data = await getAdminContactPage(params);
  return <section><h1>문의 관리</h1><p>회원 소유권과 비회원 비밀번호 정책은 기존 방식으로 유지됩니다.</p><form className="admin-filters"><AdminSearch q={data.q} /><label>답변 상태<select name="status" defaultValue={data.status}><option value="">전체</option><option value="pending">미답변</option><option value="answered">답변 완료</option></select></label><label>작성자<select name="author" defaultValue={data.author}><option value="">전체</option><option value="member">회원</option><option value="guest">비회원</option></select></label><label>공개 여부<select name="privacy" defaultValue={data.privacy}><option value="">전체</option><option value="public">공개</option><option value="private">비공개</option></select></label><button className="admin-button">제목 검색 · 필터</button></form><ul className="admin-list">{data.items.map(item => <li key={item.id}><Link href={`/admin/contacts/${item.id}`}><strong>{item.title}</strong></Link><p className="admin-muted">{item.name} · {item.member ? "회원" : "비회원"} · {item.isPrivate ? "비공개" : "공개"} · <AdminBadge tone={["answered", "completed"].includes(item.status) ? "success" : "warning"}>{getContactStatusLabel(item.status)}</AdminBadge> · {item.createdAt.slice(0, 10)}</p></li>)}</ul>{!data.items.length ? <p className="admin-message">조건에 맞는 문의가 없습니다.</p> : null}<AdminPagination path="/admin/contacts" params={params} {...data} /></section>;
}
