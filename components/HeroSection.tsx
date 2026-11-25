import Link from "next/link";

import { updateHeroAction } from "@/actions/portfolio-content";
import FormSubmitButton from "@/components/FormSubmitButton";
import HeroVisual from "@/components/HeroVisual";
import { presentHero } from "@/lib/hero-presentation";
import {
  heroContent,
} from "@/data/site";
import { defaultSiteContent, getSiteContent } from "@/lib/portfolio-content";

export default async function HeroSection({ isAdmin }: { isAdmin: boolean }) {
  let content = defaultSiteContent.hero;
  try {
    const siteContent = await getSiteContent();
    content = siteContent.hero;
  } catch {
    // Render a safe empty state without exposing database details.
  }

  const display = presentHero(content);
  return (
    <section id="home" className="a-hero">
      <div className="relative min-w-0 lg:pr-2">
        <p className="text-xs font-bold tracking-[0.24em] text-blue-600 sm:text-sm">
          {display.eyebrow}
        </p>
        <h1 className="a-hero-title">
          <span className="hero-title-unit">{display.titleBefore}</span>
          <br />
          <span className="hero-title-unit text-blue-600">{display.titleAccent}</span>{" "}
          <span className="hero-title-unit">{display.titleAfter}</span>
        </h1>
        <p className="mt-5 max-w-lg text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
          {display.description}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/projects"
            className="a-button a-button-primary"
            style={{ color: "#ffffff" }}
          >
            {heroContent.projectsButton}
          </Link>
          <Link
            href="/contact"
            className="a-button a-button-secondary"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2">
              <path d="M4 5h16v14H4z" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            {heroContent.contactButton}
          </Link>
        </div>

        {isAdmin ? <details className="mt-8 rounded-xl border border-blue-200 bg-blue-50 p-4"><summary className="cursor-pointer text-sm font-bold text-blue-700">메인 소개 편집</summary><p className="mt-3 text-sm leading-6 text-slate-600">기본 문구 제안: 직접 만들어 보면서, 웹 개발과 보안을 배우고 있습니다. 기존 소개는 저장 전까지 유지됩니다.</p><form action={updateHeroAction} className="mt-4 grid gap-3"><input name="eyebrow" required defaultValue={content.eyebrow} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleBefore" required defaultValue={content.titleBefore} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleAccent" required defaultValue={content.titleAccent} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleAfter" required defaultValue={content.titleAfter} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><textarea name="description" required defaultValue={content.description} rows={4} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><div><FormSubmitButton>소개 저장</FormSubmitButton></div></form></details> : null}
      </div>

      <HeroVisual />
    </section>
  );
}
