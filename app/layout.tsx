import type { Metadata } from "next";

import { getVerifiedUser } from "@/lib/require-user";
import Footer from "@/components/Footer";
import PublicPageShell from "@/components/PublicPageShell";
import Header from "@/components/Header";
import { siteIdentity } from "@/data/site";
import { defaultSiteContent, getSiteContent } from "@/lib/portfolio-content";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${siteIdentity.name} | 개발자 포트폴리오`,
    template: `%s | ${siteIdentity.name}`,
  },
  description: siteIdentity.description,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await getVerifiedUser();
  const content = await getSiteContent().catch(() => defaultSiteContent);

  return (
    <html lang="ko">
      <body>
        <a href="#main-content" className="sr-only fixed left-4 top-4 z-[100] rounded-lg bg-white p-4 font-semibold focus:not-sr-only">본문으로 건너뛰기</a>
        <Header links={content.links} signedIn={Boolean(session)} isAdmin={session?.user.role === "admin"} name={content.about.name} imageSrc={content.about.profileImage} subtitle={content.about.schoolMajor} description={content.about.interestSummary} />
        <div id="site-content" className="site-content">
          <PublicPageShell>
            {children}
          </PublicPageShell>
          <Footer links={content.links} isAdmin={session?.user.role === "admin"} />
        </div>
      </body>
    </html>
  );
}
