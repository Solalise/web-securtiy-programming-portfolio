import Image from "next/image";
import Link from "next/link";
import { getExperienceCategoryShortLabel } from "@/data/experience";
import type { Experience } from "@/types/experience";

export default function ExperienceCard({ experience, headingLevel = 2 }: { experience: Experience; headingLevel?: 2 | 3 }) {
  const period = formatPeriod(experience);
  const outcomes = [...new Set([experience.results || experience.resultsAndLearnings, experience.learnings].map(value => value?.trim()).filter((value): value is string => Boolean(value)))];
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <article className="experience-entry">
    <div className="experience-meta"><span>{getExperienceCategoryShortLabel(experience.category)}</span>{period ? <p>{period}</p> : null}</div>
    <div className="experience-body"><Heading><Link href={`/experiences/${experience.id}`}>{experience.title}</Link></Heading><p>{experience.summary}</p>{outcomes.length ? <details className="experience-outcome"><summary>기록된 결과·배운 점</summary>{outcomes.map(value => <p key={value}>{value}</p>)}</details> : null}{experience.technologies.length ? <ul aria-label="관련 기술">{experience.technologies.slice(0, 5).map(technology => <li key={technology}>{technology}</li>)}</ul> : null}<Link href={`/experiences/${experience.id}`} className="text-link experience-detail-link">활동 기록 보기</Link></div>
    {experience.images[0] ? <Link href={`/experiences/${experience.id}`} className="experience-image"><Image src={experience.images[0]} alt={`${experience.title} 활동 및 실습 화면`} fill unoptimized sizes="(max-width: 767px) 100vw, 180px" className="object-contain" /></Link> : null}
  </article>;
}
function formatPeriod(experience: Experience): string {
  const start = experience.startDate?.replaceAll("-", ".") ?? "";
  const end = experience.endDate?.replaceAll("-", ".") ?? "";
  if (!start && !end) return "";
  if (start && end) return `${start} — ${end}`;
  if (start && experience.status === "in-progress") return `${start} — 진행 중`;
  return start || end;
}
