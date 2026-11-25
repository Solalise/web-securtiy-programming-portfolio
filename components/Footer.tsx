import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { footerContent, footerNavigation, quickLinks, siteIdentity } from "@/data/site";

export default function Footer({ isAdmin = false }: { isAdmin?: boolean }) {
  return <footer className="site-footer mt-4 border-t border-slate-800 bg-slate-950 text-slate-300"><div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-12">
    <div className="flex flex-col justify-between gap-6 md:flex-row md:gap-10"><div><Link href="/" className="inline-flex min-h-11 items-center text-lg font-semibold tracking-tight text-white">{siteIdentity.name}</Link><p className="mt-2 max-w-md text-sm leading-7 text-slate-400">{footerContent.description}</p></div><nav aria-label="하단 메뉴"><ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{footerNavigation.map(item => <li key={item.href}><Link className="inline-flex min-h-11 items-center hover:text-white" href={item.href}>{item.label}</Link></li>)}</ul><div className="mt-3 flex flex-wrap gap-5 md:justify-end" aria-label="외부 링크">{quickLinks.map(link => <a key={link.label} href={link.href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-slate-200 hover:text-white">{link.label}</a>)}</div></nav></div>
    <div className="mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-800 pt-5 text-sm text-slate-400"><p>{footerContent.copyright}</p><div className="flex items-center gap-5"><Link className="inline-flex min-h-11 items-center hover:text-slate-200" href={isAdmin ? "/admin" : "/login"}>{isAdmin ? "관리자 페이지" : "관리자"}</Link>{isAdmin ? <form action={logoutAction}><button type="submit" className="min-h-11 hover:text-slate-200">로그아웃</button></form> : null}</div></div>
  </div></footer>;
}
