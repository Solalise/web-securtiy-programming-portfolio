import { getSecurityStats } from "@/lib/security-monitor";
import Link from "next/link";
import { getAdminDashboard, getCommunityDataCounts } from "@/lib/admin-management";
import AdminIcon, { type AdminIconName } from "@/components/AdminIcon";
import AdminBadge from "@/components/AdminBadge";

export default async function AdminPage() {
  const [data, security, community] = await Promise.all([getAdminDashboard(), getSecurityStats(), getCommunityDataCounts()]);
  const c = data.counts;
  const groups: { title: string; icon: AdminIconName; cards: { label: string; count: number; href: string; warning?: boolean; detail?: string }[] }[] = [
    { title: "콘텐츠", icon: "content", cards: [
      { label: "프로젝트", count: c.projects, href: "/admin/projects" },
      { label: "활동 · 실습", count: c.experiences, href: "/admin/experiences" },
      { label: "공지사항", count: c.notices, href: "/admin/notices", detail: `직접 등록 ${community.noticesReal} · 기본 안내 ${community.noticesDefault}` },
    ] },
    { title: "회원", icon: "users", cards: [
      { label: "전체 회원", count: c.members, href: "/admin/users" },
      { label: "활성 회원", count: c.active, href: "/admin/users" },
      { label: "비활성 회원", count: c.inactive, href: "/admin/users" },
    ] },
    { title: "커뮤니티", icon: "community", cards: [
      { label: "방명록", count: c.guestbook, href: "/admin/guestbook", detail: `실제 ${community.guestbookReal} · 발표용 ${community.guestbookExamples}` },
      { label: "공개 방명록", count: c.visibleGuestbook, href: "/admin/guestbook?status=visible" },
      { label: "숨긴 방명록", count: c.hiddenGuestbook, href: "/admin/guestbook?status=hidden" },
      { label: "댓글", count: c.comments, href: "/admin/comments" },
      { label: "숨긴 댓글", count: c.hiddenComments, href: "/admin/comments?status=hidden" },
    ] },
    { title: "문의", icon: "contact", cards: [
      { label: "전체 문의", count: c.contacts, href: "/admin/contacts" },
      { label: "미답변 문의", count: c.pending, href: "/admin/contacts?status=pending", warning: c.pending > 0, detail: c.pending > 0 ? "답변을 기다리고 있습니다" : "접수된 문의에 모두 답변했습니다" },
    ] },
    { title: "보안", icon: "security", cards: [
      { label: "24시간 보안 이벤트", count: security.day.total, href: "/admin/security-events" },
      { label: "주의 · 높은 심각도", count: security.day.warning + security.day.high, href: "/admin/security-events", warning: security.day.warning + security.day.high > 0, detail: `주의 ${security.day.warning} · 높음 ${security.day.high}` },
      { label: "권한 거부", count: security.day.denials, href: "/admin/security-events?result=blocked" },
    ] },
  ];
  return <section><p className="admin-eyebrow">WORKSPACE OVERVIEW</p><h1>관리자 대시보드</h1><p className="admin-muted">콘텐츠 현황과 확인이 필요한 문의·보안 기록을 한곳에서 관리합니다.</p>
    <div className="admin-alerts"><Link href="/admin/contacts?status=pending" className={`admin-alert ${c.pending ? "needs-attention" : ""}`}><AdminIcon name="contact" /><span>미답변 문의 <strong>{c.pending}건</strong></span><span aria-hidden="true">↗</span></Link><Link href="/admin/security-events" className={`admin-alert ${security.day.high ? "is-danger" : ""}`}><AdminIcon name="security" /><span>최근 24시간 보안 주의 <strong>{security.day.warning + security.day.high}회</strong></span><span aria-hidden="true">↗</span></Link></div>
    {groups.map(group => <section className="admin-stat-group" key={group.title}><h2><AdminIcon name={group.icon} />{group.title}</h2><div className="admin-stats">{group.cards.map(card => <Link className={`admin-stat-link ${card.warning ? "needs-attention" : ""}`} href={card.href} key={card.label}><span className="admin-stat-label"><AdminIcon name={group.icon} />{card.label}<span aria-hidden="true">↗</span></span><strong>{card.count}<small>{group.title === "보안" ? "회" : "개"}</small></strong>{card.detail ? <span className="admin-stat-detail">{card.detail}</span> : null}{card.warning ? <AdminBadge tone="warning">확인 필요</AdminBadge> : null}</Link>)}</div></section>)}
    <p className="admin-muted">발표용 방명록도 DB에 저장되며 전체 개수에 포함됩니다. 보안 통계는 저장된 발생 횟수이며 집계·기록 제한으로 누락될 수 있습니다.</p>
    <div className="admin-grid">{([["최근 프로젝트", data.recentProjects, "projects"], ["최근 활동", data.recentExperiences, "experiences"], ["최근 문의", data.recentContacts, "contacts"]] as const).map(([title, items, kind]) => <section key={kind} className="admin-card"><h2>{title}</h2><ul className="admin-list">{items.map(item => <li key={item.id}><Link href={`/admin/${kind}/${item.id}${kind === "contacts" ? "" : "/edit"}`}>{item.title}</Link><p className="admin-muted">{item.createdAt.slice(0, 10)}</p></li>)}</ul>{!items.length ? <p>등록된 기록이 없습니다.</p> : null}</section>)}</div>
  </section>;
}
