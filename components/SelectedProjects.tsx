import Link from "next/link";
import ProjectCardDescription from "@/components/ProjectCardDescription";
import ProjectThumbnail from "@/components/ProjectThumbnail";
import { getShowcaseProjects } from "@/lib/projects";
import { projectImagePaths } from "@/data/site";
import { getProjectStatusLabel } from "@/data/projects";
import { projectCardTechnologies } from "@/lib/project-card-presentation";
import type { Project } from "@/types/project";

export default async function SelectedProjects() {
  let projects: Project[] = [];
  let failed = false;
  try { projects = await getShowcaseProjects(3); } catch { failed = true; }
  return <section className="a-section" aria-labelledby="selected-projects-title">
    <div className="a-section-heading"><div><p className="eyebrow">SELECTED PROJECTS</p><h2 id="selected-projects-title">직접 만든 프로젝트</h2><p>직접 만들거나 팀원들과 함께 개발한 프로젝트를 정리했습니다.</p></div><Link href="/projects" className="text-link">프로젝트 전체 보기</Link></div>
    {projects.length ? <div className="a-project-grid">{projects.map(project => <article key={project.id} className="a-gallery-card"><Link href={`/projects/${project.id}`} aria-label={`${project.title} 상세 보기`}><ProjectThumbnail title={project.title} category={project.category} status={getProjectStatusLabel(project)} imageSrc={project.thumbnail || projectImagePaths[project.id]} /></Link><div className="a-gallery-copy"><h3><Link href={`/projects/${project.id}`}>{project.title}</Link></h3><ProjectCardDescription summary={project.summary} /><ul className="mt-4 flex flex-wrap gap-2" aria-label="주요 기술">{projectCardTechnologies(project.techStack).map(tech => <li className="tech-tag" key={tech}>{tech}</li>)}</ul><Link href={`/projects/${project.id}`} className="text-link mt-4 inline-flex min-h-11 items-center">상세 보기</Link></div></article>)}</div> : <p className="a-empty" role={failed ? "alert" : undefined}>{failed ? "프로젝트를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요." : "등록된 프로젝트가 없습니다."}</p>}
  </section>;
}
