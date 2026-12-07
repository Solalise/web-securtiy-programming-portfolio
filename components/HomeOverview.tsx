import Link from "next/link";
import { defaultSiteContent, getSiteContent } from "@/lib/portfolio-content";
import { getProjects } from "@/lib/projects";

export async function HomeIntroduction() {
  const content = await getSiteContent().catch(() => defaultSiteContent);
  return <section id="home-intro" className="a-section home-intro">
    <div><p className="eyebrow">ABOUT ME</p><h2 className="section-title mt-3">웹 보안에 관심을 가지고 공부중인<br /><span className="home-intro-role"><span className="home-intro-highlight">초보 개발자</span>입니다.</span></h2></div>
    <div><p>{content.about.paragraphs[0]}</p><p className="mt-4">{content.about.securityFocus}</p><Link href="/about" className="text-link mt-4">자기소개와 성장 기록</Link></div>
  </section>;
}

export async function HomeSkills() {
  const projects = await getProjects().catch(() => []);
  const names = [...new Set(projects.flatMap(project => project.techStack))].slice(0, 14);
  return <section className="a-section"><div className="a-section-heading"><div><p className="eyebrow">TOOLS & TECHNOLOGIES</p><h2>프로젝트로 익힌 기술</h2><p>실제 프로젝트에서 사용한 기술을 바탕으로 학습 경험을 정리합니다.</p></div><Link href="/about#technology" className="text-link">기술 사용 현황 보기</Link></div>
    {names.length ? <ul className="home-skills">{names.map(name => <li key={name} className="tech-tag">{name}</li>)}</ul> : <p className="text-slate-500">기술 기록은 프로젝트 데이터와 함께 표시됩니다.</p>}
  </section>;
}

export function HomeContact() {
  return <section className="a-section home-contact"><p className="eyebrow">LET’S CONNECT</p><h2 className="section-title mt-3">궁금한 점이 있다면,<br className="sm:hidden" /> <span className="home-intro-highlight">이곳에 남겨주세요!</span></h2><p>프로젝트에 대한 질문부터 협업 제안까지, 편하게 남겨주세요. 남겨주신 문의에 정성껏 답변드리겠습니다.</p><Link href="/contact" className="a-button a-button-primary">문의하러 가기 <span aria-hidden="true">→</span></Link></section>;
}
