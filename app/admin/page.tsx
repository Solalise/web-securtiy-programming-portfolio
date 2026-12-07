import { getSecurityStats } from "@/lib/security-monitor";
import Link from "next/link";
import { getAdminDashboard } from "@/lib/admin-management";
export default async function AdminPage() {
 const data = await getAdminDashboard();
 const security = await getSecurityStats();
 const labels = { projects: "프로젝트", experiences: "활동 · 실습", notices: "공지사항", members: "일반 회원", active: "활성 회원", inactive: "비활성 회원", contacts: "문의", pending: "미답변 문의", guestbook: "전체 방명록", visibleGuestbook: "공개 방명록", hiddenGuestbook: "숨김 방명록", comments: "전체 댓글", hiddenComments: "숨김 댓글" };
 return <section><h1>관리자 대시보드</h1><div className="admin-stats">{Object.entries(data.counts).filter(([key]) => key in labels).map(([key,value])=><article key={key}>{labels[key as keyof typeof labels]}<strong>{value}</strong></article>)}</div><section className="admin-card"><h2>보안 이벤트</h2><p className="admin-muted">저장된 발생 횟수 기준 · 집계와 저장 제한으로 누락될 수 있습니다.</p><p className="mt-3">최근 24시간 {security.day.total}회 · 7일 {security.week.total}회 · 24시간 권한 거부 {security.day.denials}회 · 요청 제한 {security.day.limited}회</p><Link href="/admin/security-events" className="admin-button mt-4">보안 이벤트 확인</Link></section><div className="admin-grid">{[["최근 프로젝트",data.recentProjects,"projects"],["최근 활동",data.recentExperiences,"experiences"],["최근 문의",data.recentContacts,"contacts"]].map(([title,items,kind])=><section key={String(kind)} className="admin-card"><h2>{String(title)}</h2><ul className="admin-list">{(items as typeof data.recentProjects).map(item=><li key={item.id}><Link href={`/admin/${kind}/${item.id}${kind === "contacts" ? "" : "/edit"}`}>{item.title}</Link><p className="admin-muted">{item.createdAt.slice(0,10)}</p></li>)}</ul>{!(items as unknown[]).length ? <p>등록된 기록이 없습니다.</p> : null}</section>)}</div></section>;
}
