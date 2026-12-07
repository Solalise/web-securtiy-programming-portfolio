"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/actions/auth";
import FormSubmitButton from "@/components/FormSubmitButton";
import AdminIcon, { type AdminIconName } from "@/components/AdminIcon";

const groups: { title: string; items: [string, string, AdminIconName][] }[] = [
  { title: "개요", items: [["/admin", "대시보드", "dashboard"]] },
  { title: "콘텐츠", items: [["/admin/content", "프로필 · 사이트", "content"], ["/admin/portfolio", "목표 · 수상 · 자격증", "content"], ["/admin/growth", "성장 기록", "growth"], ["/admin/projects", "프로젝트", "project"], ["/admin/experiences", "활동 · 실습", "project"], ["/admin/notices", "공지사항", "content"]] },
  { title: "커뮤니티 · 문의", items: [["/admin/guestbook", "방명록", "community"], ["/admin/comments", "댓글", "community"], ["/admin/contacts", "문의", "contact"]] },
  { title: "회원 · 보안", items: [["/admin/users", "일반 회원", "users"], ["/admin/security-events", "보안 이벤트", "security"]] },
];
export default function AdminShell({ name, children }: { name: string; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return <div className="admin-workspace"><aside className="admin-sidebar"><div className="admin-brand">PORTFOLIO <strong>관리자</strong></div><button type="button" className="admin-menu-toggle" aria-expanded={open} aria-controls="admin-navigation" onClick={() => setOpen(!open)}>관리 메뉴 {open ? "닫기" : "열기"}</button><nav id="admin-navigation" className={open ? "is-open" : ""} aria-label="관리자 메뉴">{groups.map(group => <div className="admin-nav-group" key={group.title}><p>{group.title}</p>{group.items.map(([href, label, icon]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={(href === "/admin" ? path === href : path === href || path.startsWith(href + "/")) ? "page" : undefined}><AdminIcon name={icon} />{label}</Link>)}</div>)}</nav><div className="admin-account"><p>{name}</p><Link href="/">공개 사이트로 돌아가기 ↗</Link><form action={logoutAction}><FormSubmitButton pendingText="로그아웃 중…">로그아웃</FormSubmitButton></form></div></aside><div className="admin-body">{children}</div></div>;
}
