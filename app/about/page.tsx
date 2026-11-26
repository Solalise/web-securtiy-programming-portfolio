import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import portrait from "@/img/프로필.jpg";
import "./about.css";
import YearlyGoals from "@/components/YearlyGoals";

import { ProfileEdit, AboutEdit, ItemCollection } from "@/components/PortfolioEditors";
import { getVerifiedAdmin } from "@/lib/require-admin";
import GrowthAdmin from "@/components/GrowthAdmin";
import GrowthJourneyTimeline from "@/components/GrowthJourneyTimeline";
import TechnologyUsage from "@/components/TechnologyUsage";
import { getPortfolioItems, getSiteContent } from "@/lib/portfolio-content";
import { getProjects } from "@/lib/projects";
import { buildGrowthJourney, getGrowthEvents, getAdminGrowthEvents } from "@/lib/growth";
import { getExperiences } from "@/lib/experiences";
import { calculateTechnologyUsage } from "@/lib/technology-usage";

export const metadata: Metadata = { title: "소개", description: "최보원의 웹 보안 및 백엔드 개발 역량과 학습 방향을 소개합니다." };
export const dynamic = "force-dynamic";


export default async function AboutPage({ searchParams }: PageProps<"/about">) {
  const [session, content, projects, experiences, growthEvents, awards, certifications, roadmap, params] = await Promise.all([
    getVerifiedAdmin(), getSiteContent(), getProjects(), getExperiences(), getGrowthEvents(), getPortfolioItems("award"), getPortfolioItems("certification"), getPortfolioItems("roadmap"), searchParams,
  ]);
  const isAdmin = session?.user.role === "admin";
  const technologies = calculateTechnologyUsage(projects, content.about.extraTechnologies);
  const saved = Array.isArray(params.saved) ? params.saved[0] : params.saved;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const { timeline: combinedTimeline } = buildGrowthJourney(projects, experiences, growthEvents);
  // The restored page originally displayed administrator-authored growth anchors only.
  const timeline = combinedTimeline.filter(item => item.key.startsWith("anchor:")).map(item => {
    const event = growthEvents.find(event => item.key === `anchor:${event.id}`);
    return { ...item, technologies: event ? [...event.technologies] : item.technologies };
  });
  const rawYear = Array.isArray(params.year) ? params.year[0] : params.year;
  const parsedYear = Number(rawYear ?? new Date().getFullYear());
  const selectedYear = Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2200 ? parsedYear : new Date().getFullYear();

  return (
    <div className="about-restored py-16 sm:py-24">
      <section>
        <p className="text-sm font-bold tracking-[0.2em] text-blue-600">ABOUT</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">소개</h1>
        <p className="about-lead">웹 개발의 구조를 이해하고, 안전한 서비스를 만드는 과정을 기록합니다.</p>
        {saved ? <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">변경 내용이 저장되었습니다.</p> : null}
        {error ? <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error === "profile-image" ? "프로필 이미지는 1.5MB 이하의 JPG, PNG, WebP 파일만 사용할 수 있습니다." : "입력 내용을 확인해주세요."}</p> : null}
      </section>

      <section id="profile" className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.4fr)]">
          <div className="relative min-h-80 bg-gradient-to-br from-blue-50 to-slate-100 lg:min-h-[34rem]">
            <Image src={content.about.profileImage || portrait} alt={`${content.about.name} 프로필 사진`} fill unoptimized={Boolean(content.about.profileImage)} sizes="(max-width: 767px) 90vw, 32vw" className="object-cover" />
          </div>
          <div className="p-6 sm:p-10 lg:p-12">
            <p className="text-sm font-bold tracking-[0.18em] text-blue-600">PROFILE</p>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-950 sm:text-3xl">프로필</h2>
            <dl className="mt-7 border-y border-slate-200"><ProfileRow label="이름" value={content.about.name} /><ProfileRow label="학교 / 전공" value={content.about.schoolMajor} /><ProfileRow label="동아리 활동" value={content.about.club} /><ProfileRow label="관심 분야" value={content.about.interestSummary} /></dl>
            <div className="mt-7 space-y-4 text-sm leading-7 text-slate-600 sm:text-base">{content.about.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
            {isAdmin ? <ProfileEdit content={content.about} /> : null}
          </div>
        </div>
      </section>

      {isAdmin ? <AboutEdit content={content.about} /> : null}

      <Section id="direction" eyebrow="FOCUS & DIRECTION" title="관심 분야와 학습 방향">
        <div className="about-direction">{[["웹 보안", content.about.securityFocus], ["현재 학습", content.about.currentStudy], ["앞으로의 방향", content.about.futureDirection]].map(([title, description]) => <article key={title}><h3>{title}</h3><p>{description}</p></article>)}</div>
      </Section>

      <Section id="technology" eyebrow="SKILLS" title="프로젝트 기반 기술 스택">
        <ul className="home-skills mb-8" aria-label="프로젝트에서 사용한 기술">{[...new Set(technologies.filter(item => item.usedCount > 0).map(item => item.name))].map(name => <li key={name} className="tech-tag">{name}</li>)}</ul>
        <p className="mb-7 max-w-3xl text-sm leading-7 text-slate-500">각 비율은 숙련도가 아니라 카테고리 안에서 집계된 기술 사용 빈도입니다. 실제 프로젝트 데이터만 사용하며, 각 카테고리의 합계는 100%입니다. 기술을 선택하면 연결된 프로젝트를 확인할 수 있습니다.</p>
        <TechnologyUsage technologies={technologies} />
      </Section>

      <Section id="activities" eyebrow="EXPERIENCE" title="동아리와 주요 활동">
        <p className="text-slate-600">{content.about.club}</p>
        <ul className="about-activity-links">{experiences.filter(item => item.featured).slice(0, 4).map(item => <li key={item.id}><Link href={`/experiences/${item.id}`}>{item.title}</Link><p>{item.summary}</p></li>)}</ul>
        <Link href="/experiences" className="text-link mt-4">전체 활동 기록 보기</Link>
      </Section>

      <Section id="achievement" eyebrow="ACHIEVEMENTS" title="Achievements & Certifications">
        <div className="grid gap-6 lg:grid-cols-2">
          <ItemCollection title="수상 경력" empty="등록된 수상 경력이 없습니다." items={awards} kind="award" isAdmin={isAdmin} />
          <ItemCollection title="자격증" empty="등록된 자격증이 없습니다." items={certifications} kind="certification" isAdmin={isAdmin} />
        </div>
      </Section>

      <Section id="growth" eyebrow="GROWTH TIMELINE" title="성장 과정">
        <GrowthJourneyTimeline items={timeline} />
        {isAdmin ? <GrowthAdmin events={await getAdminGrowthEvents()} projects={projects} experiences={experiences} /> : null}
      </Section>
      <YearlyGoals isAdmin={isAdmin} selectedYear={selectedYear} />
      <Section id="roadmap" eyebrow="NEXT STEPS" title="학습 로드맵"><ItemCollection title="앞으로의 계획" empty="등록된 로드맵이 없습니다." items={roadmap} kind="roadmap" isAdmin={isAdmin} /></Section>
    </div>
  );
}

function Section({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: React.ReactNode }) { return <section id={id} className="mt-16 border-t border-slate-200 pt-16 sm:mt-24 sm:pt-20"><p className="text-sm font-bold tracking-[0.18em] text-blue-600">{eyebrow}</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{title}</h2><div className="mt-8">{children}</div></section>; }
function ProfileRow({ label, value }: { label: string; value: string }) { return <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-slate-200 py-4 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)]"><dt className="text-sm font-bold text-slate-500">{label}</dt><dd className="break-words text-sm font-bold leading-6 text-slate-900">{value}</dd></div>; }
