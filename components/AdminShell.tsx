"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/actions/auth";
import FormSubmitButton from "@/components/FormSubmitButton";

const menus = [["/admin", "대시보드"], ["/admin/content", "프로필 · 사이트"], ["/admin/portfolio", "목표 · 수상 · 자격증"], ["/admin/growth", "성장 기록"], ["/admin/projects", "프로젝트"], ["/admin/experiences", "활동 · 실습"], ["/admin/notices", "공지사항"], ["/admin/posts", "개발 로그"], ["/admin/guestbook", "방명록"], ["/admin/comments", "댓글"], ["/admin/security-events", "보안 이벤트"], ["/admin/contacts", "문의"], ["/admin/users", "일반 회원"]];
export default function AdminShell({ name, children }: { name: string; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return <div className="admin-workspace"><aside className="admin-sidebar"><div className="admin-brand">PORTFOLIO <strong>관리자</strong></div><button type="button" className="admin-menu-toggle" aria-expanded={open} aria-controls="admin-navigation" onClick={() => setOpen(!open)}>관리 메뉴 {open ? "닫기" : "열기"}</button><nav id="admin-navigation" className={open ? "is-open" : ""} aria-label="관리자 메뉴">{menus.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={(href === "/admin" ? path === href : path === href || path.startsWith(href + "/")) ? "page" : undefined}>{label}</Link>)}</nav><div className="admin-account"><p>{name}</p><Link href="/">공개 사이트로 돌아가기 ↗</Link><form action={logoutAction}><FormSubmitButton pendingText="로그아웃 중…">로그아웃</FormSubmitButton></form></div></aside><div className="admin-body">{children}</div></div>;
}
