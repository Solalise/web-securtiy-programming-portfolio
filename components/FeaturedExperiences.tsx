import Link from "next/link";

import ExperienceCard from "@/components/ExperienceCard";
import { getFeaturedExperiences } from "@/lib/experiences";
import type { Experience } from "@/types/experience";

export default async function FeaturedExperiences() {
  let experiences: Experience[] = [];
  let failed = false;
  try {
    experiences = await getFeaturedExperiences();
  } catch {
    failed = true;
  }

  return (
    <section className="a-section" aria-labelledby="featured-experiences-title">
      <div className="a-section-heading">
        <div>
          <p className="eyebrow">EXPERIENCE &amp; LABS</p>
          <h2 id="featured-experiences-title">활동과 실습 기록</h2>
          <p>어떤 활동을 했고 무엇을 배웠는지 정리했습니다.</p>
        </div>
        <Link href="/experiences" className="shrink-0 text-sm font-bold text-blue-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">모든 활동 및 실습 보기</Link>
      </div>
      {failed ? (
        <p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 px-5 py-8 text-center text-sm text-red-700">Experience 데이터를 불러오지 못했습니다.</p>
      ) : experiences.length > 0 ? (
        <div className="experience-list">
          {experiences.map((experience) => <ExperienceCard key={experience.id} experience={experience} headingLevel={3} />)}
        </div>
      ) : (
        <div className="mt-9 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
          <p className="font-bold text-slate-800">대표 활동 및 실습을 준비 중입니다.</p>
          <p className="mt-2 text-sm text-slate-500">등록된 실제 기록만 이곳에 표시됩니다.</p>
        </div>
      )}
    </section>
  );
}
