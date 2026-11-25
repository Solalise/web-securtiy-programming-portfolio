import type { Metadata } from "next";

import { auth } from "@/auth";
import Footer from "@/components/Footer";
import PublicPageShell from "@/components/PublicPageShell";
import Header from "@/components/Header";
import { siteIdentity } from "@/data/site";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${siteIdentity.name} | 개발자 포트폴리오`,
    template: `%s | ${siteIdentity.name}`,
  },
  description: siteIdentity.description,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await auth();

  return (
    <html lang="ko">
      <body className="flex min-h-screen flex-col bg-[#faf9f6] text-zinc-900 antialiased">
        <a href="#main-content" className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-white p-4 font-semibold focus:not-sr-only">본문으로 건너뛰기</a>
        <Header />
        <div className="flex flex-1 flex-col">
          <PublicPageShell>
            {children}
          </PublicPageShell>
          <Footer isAdmin={session?.user.role === "admin"} />
        </div>
      </body>
    </html>
  );
}
