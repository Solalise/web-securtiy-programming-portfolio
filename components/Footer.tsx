import Link from "next/link";
import { footerContent, quickLinks } from "@/data/site";

export default function Footer({ isAdmin = false, links }: { isAdmin?: boolean; links?: { github: string; blog: string; email?: string } }) {
  return <footer className="site-footer"><p>{footerContent.copyright}</p><p>{footerContent.description}</p><nav aria-label="하단 링크">{quickLinks.map(link => <a key={link.label} href={(link.icon === "github" ? links?.github : links?.blog) || link.href} target="_blank" rel="noreferrer">{link.label}</a>)}{links?.email ? <a href={`mailto:${links.email}`}>{links.email}</a> : null}<Link href="/notices">공지사항</Link>{isAdmin ? <Link href="/admin">관리자 페이지</Link> : <Link href="/login">로그인</Link>}</nav></footer>;
}
