import Link from "next/link";
import { requireUser } from "@/lib/require-user";
import { personalMenus } from "@/components/PersonalTools";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function Layout({ children }: { children: React.ReactNode }) { await requireUser(); return <div className="py-10"><nav aria-label="마이페이지 메뉴" className="flex flex-wrap gap-3 border-b border-slate-200 pb-5">{personalMenus.map(([href, label]) => <Link key={href} href={href} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700">{label}</Link>)}</nav>{children}</div>; }
