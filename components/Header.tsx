"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { mainNavigation, quickLinks } from "@/data/site";
import { isNavigationActive } from "@/lib/navigation";
import { presentInterestSummary } from "@/lib/about-presentation";
import { logoutAction } from "@/actions/auth";
import FormSubmitButton from "@/components/FormSubmitButton";

const mobileQuery = "(max-width: 1199px)";
const subscribe = (callback: () => void) => {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const getMobileSnapshot = () => window.matchMedia(mobileQuery).matches;

export default function Header({ signedIn = false, isAdmin = false, name = "최보원", subtitle = "정보보호학과 학생", description = "정보보호 · 웹 개발 · 백엔드", links }: {
  links?: { github: string; blog: string; email?: string }; signedIn?: boolean; isAdmin?: boolean; name?: string; imageSrc?: string; subtitle?: string; description?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const mobile = useSyncExternalStore(subscribe, getMobileSnapshot, () => false);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); trigger.current?.focus(); };

  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const resize = () => { if (!query.matches) setOpen(false); };
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    if (!open || !mobile) return;
    const previousOverflow = document.body.style.overflow;
    const content = document.getElementById("site-content");
    const previousInert = content?.inert ?? false;
    document.body.style.overflow = "hidden";
    if (content) content.inert = true;
    const focusable = () => [...(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])].filter(element => element.offsetParent !== null);
    focusable()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
      if (event.key === "Tab") {
        const items = focusable(); const first = items[0]; const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = previousOverflow; if (content) content.inert = previousInert; document.removeEventListener("keydown", keydown); };
  }, [open, mobile]);

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;

  return <>
    <button ref={trigger} className="mobile-menu-toggle" type="button" aria-controls="portfolio-sidebar" aria-expanded={open} aria-label={open ? "메뉴 닫기" : "메뉴 열기"} onClick={() => setOpen(!open)}><NavIcon name={open ? "close" : "menu"} /></button>
    {open && mobile ? <button className="sidebar-backdrop" tabIndex={-1} aria-label="메뉴 닫기" onClick={close} /> : null}
    <aside ref={panel} id="portfolio-sidebar" className={`portfolio-sidebar ${open ? "is-open" : ""}`} inert={mobile && !open} role={mobile && open ? "dialog" : undefined} aria-modal={mobile && open ? true : undefined} aria-label="포트폴리오 탐색">
      <button type="button" className="sidebar-close" onClick={close} aria-label="메뉴 닫기"><NavIcon name="close" /></button>
      <div className="sidebar-profile">
        <Link href="/about" onClick={close} className="sidebar-avatar sidebar-avatar-icon" aria-label={`${name} 자기소개`}><NavIcon name="about" /></Link>
        <Link href="/" onClick={close} className="sidebar-name">{name}</Link>
        <p className="sidebar-subtitle">{subtitle}</p>
        <p className="break-keep">{presentInterestSummary(description)}</p>
        <div className="sidebar-social">{quickLinks.map(link => <a key={link.label} href={(link.icon === "github" ? links?.github : links?.blog) || link.href} target="_blank" rel="noreferrer" aria-label={`${link.label} (새 탭)`}><NavIcon name={link.icon} /><span className="sr-only">{link.label}</span></a>)}</div>
      </div>
      <nav aria-label="주요 메뉴"><ul className="sidebar-navigation">{mainNavigation.map(item => <li key={item.href}><Link href={item.href} onClick={close} aria-current={isNavigationActive(pathname, item.href) ? "page" : undefined}><NavIcon name={item.icon} /><span>{item.label}</span></Link></li>)}</ul></nav>
      <div className="sidebar-bottom">
        <Link href="/bookmarks" onClick={close} className="sidebar-bookmarks" aria-current={isNavigationActive(pathname, "/bookmarks") ? "page" : undefined}><NavIcon name="bookmark" /> 북마크</Link>
        <Link href="/notices" onClick={close} aria-current={isNavigationActive(pathname, "/notices") ? "page" : undefined}>공지사항</Link>
        <div className="sidebar-account" aria-label="계정 메뉴">
          {signedIn ? <><Link href="/mypage" onClick={close}>마이페이지</Link><Link href={isAdmin ? "/admin" : "/mypage/contacts"} onClick={close} aria-current={isNavigationActive(pathname, isAdmin ? "/admin" : "/mypage/contacts") ? "page" : undefined}>{isAdmin ? "관리자 페이지" : "내 문의"}</Link><form action={logoutAction}><FormSubmitButton pendingText="로그아웃 중...">로그아웃</FormSubmitButton></form></> : <><Link href="/login" onClick={close} aria-current={pathname === "/login" ? "page" : undefined}>로그인</Link><Link href="/signup" onClick={close} aria-current={pathname === "/signup" ? "page" : undefined}>회원가입</Link></>}
        </div>
        <p>WEB DEVELOPMENT & SECURITY</p>
      </div>
    </aside>
  </>;
}

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7v10H3z" /><path d="M9 20v-7h6v7" /></>,
    about: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
    projects: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 10h18M10 10v10" /></>,
    experiences: <><rect x="3" y="7" width="18" height="14" rx="1" /><path d="M8 7V3h8v4M3 12h18M10 12v3h4v-3" /></>,
    devlog: <><path d="M4 3h13l3 3v15H4zM8 11h8M8 15h8M8 7h4" /></>,
    contact: <><rect x="3" y="5" width="18" height="14" rx="1" /><path d="m3 6 9 7 9-7" /></>,
    bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
    guestbook: <><path d="M4 4h16v12H9l-5 5zM8 8h8M8 12h5" /></>,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />, close: <path d="m5 5 14 14M19 5 5 19" />,
    github: <path d="M9 20c-5 1-5-3-7-3m14 5v-4a4 4 0 0 0-1-3c3 0 6-1 6-6a5 5 0 0 0-1-3 5 5 0 0 0 0-4s-1 0-4 2a13 13 0 0 0-7 0C6 2 5 2 5 2a5 5 0 0 0 0 4 5 5 0 0 0-1 3c0 5 3 6 6 6a4 4 0 0 0-1 3v4" />,
    blog: <><path d="M5 5h14M12 5v15" /><circle cx="5" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  };
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name] ?? paths.devlog}</svg>;
}
