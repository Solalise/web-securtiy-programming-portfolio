import { getAdminMembers } from "@/lib/admin-management";
import { changeMemberActiveAction } from "@/actions/admin-management";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { AdminFeedback, AdminPagination, AdminSearch } from "@/components/AdminListTools";
import type { AdminParams } from "@/lib/admin-query";
export default async function Members({ searchParams }: { searchParams: Promise<AdminParams> }) {
  const params = await searchParams, data = await getAdminMembers(params);
  return <section><h1>일반 회원 관리</h1><p>회원의 활성 상태만 변경할 수 있습니다.</p><AdminFeedback params={params} /><form className="admin-filters"><AdminSearch q={data.q} /><button className="admin-button">닉네임 · 이메일 검색</button></form><ul className="admin-list">{data.items.map(item => <li key={item.id}><div className="admin-row"><div><strong>{item.name}</strong><p>{item.email}</p><p className="admin-muted">가입일 {item.createdAt.slice(0, 10)} · {item.active ? "활성" : "비활성"}</p></div><form action={changeMemberActiveAction}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="active" value={String(!item.active)} /><ConfirmSubmitButton message={`${item.name} 회원을 ${item.active ? "비활성화" : "활성화"}하시겠습니까?`}>{item.active ? "비활성화" : "활성화"}</ConfirmSubmitButton></form></div></li>)}</ul>{!data.items.length ? <p className="admin-message">조건에 맞는 회원이 없습니다.</p> : null}<AdminPagination path="/admin/users" params={params} {...data} /></section>;
}
