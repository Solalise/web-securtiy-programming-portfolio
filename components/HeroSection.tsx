import Link from "next/link";
import Image from "next/image";

import { updateHeroAction } from "@/actions/portfolio-content";
import FormSubmitButton from "@/components/FormSubmitButton";
import HeroTyping from "@/components/HeroTyping";
import portrait from "@/img/프로필.jpg";
import { presentHero } from "@/lib/hero-presentation";
import {
  heroContent,
} from "@/data/site";
import { defaultSiteContent, getSiteContent } from "@/lib/portfolio-content";

export default async function HeroSection({ isAdmin }: { isAdmin: boolean }) {
  let content = defaultSiteContent.hero;
  let name = defaultSiteContent.about.name;
  try {
    const siteContent = await getSiteContent();
    content = siteContent.hero;
    name = siteContent.about.name;
  } catch {
    // Render a safe empty state without exposing database details.
  }

  const display = presentHero(content);
  return (
    <section id="home" className="home-hero">
      <div className="hero-copy">
        <p className="eyebrow">
          {display.eyebrow}
        </p>
        <h1>{name}</h1>
        <p className="hero-role"><HeroTyping /></p>
        <p className="hero-description">
          <span className="hero-description-line">{display.titleBefore}{" "}<span className="text-blue-600">{display.titleAccent}</span>{" "}{display.titleAfter}</span>{" "}
          <span className="hero-description-line">{display.description}</span>
        </p>

        <div className="hero-actions">
          <Link
            href="/about"
            className="a-button a-button-secondary"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2">
              <circle cx="12" cy="7" r="4" />
              <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
            </svg>
            자기소개
          </Link>
          <Link href="/projects" className="a-button a-button-primary">
            {heroContent.projectsButton}
          </Link>
        </div>

        {isAdmin ? <details className="hero-editor"><summary className="cursor-pointer text-sm font-bold text-blue-700">메인 소개 편집</summary><p className="mt-3 text-sm leading-6 text-slate-600">기본 문구 제안: 여러 프로젝트와 실습을 진행하며, 웹 개발과 보안을 배우는 중입니다. 기존 소개는 저장 전까지 유지됩니다.</p><form action={updateHeroAction} className="mt-4 grid gap-3"><input name="eyebrow" required defaultValue={content.eyebrow} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleBefore" required defaultValue={content.titleBefore} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleAccent" required defaultValue={content.titleAccent} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="titleAfter" required defaultValue={content.titleAfter} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><textarea name="description" required defaultValue={content.description} rows={4} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><div><FormSubmitButton>소개 저장</FormSubmitButton></div></form></details> : null}
      </div>

      <div className="hero-art"><Image src={portrait} alt={`${name} 프로필 사진`} fill sizes="(max-width: 767px) 78vw, 368px" preload /></div>
    </section>
  );
}
