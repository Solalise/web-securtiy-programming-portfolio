import InteractionControls from "@/components/InteractionControls";
import ContentComments from "@/components/ContentComments";
import { contentSummary, publicComments, publicInteractionTarget } from "@/lib/content-interactions";
import BookmarkButton from "@/components/BookmarkButton";
import { getBookmarkKeys } from "@/lib/bookmarks";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProjectThumbnail from "@/components/ProjectThumbnail";
import ProjectCaseStudy from "@/components/ProjectCaseStudy";
import { getProjectStatusLabel } from "@/data/projects";
import { projectImagePaths } from "@/data/site";
import { getProject } from "@/lib/projects";
import { projectStudies } from "@/data/project-studies";
import { StudyFeatures, StudyArchitecture, StudyStack, StudyProcess, StudyIssues, StudySecurity, StudyEvidence } from "@/components/ProjectStudyDetails";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const { id } = await params;
  const project = await getProject(id);
  return project ? { title: project.title, description: project.summary } : { title: "프로젝트를 찾을 수 없습니다" };
}
export default async function ProjectDetailPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  const bookmarkKeys = project.bookmarkId ? await getBookmarkKeys([{ type: "project", id: project.bookmarkId }]) : [];
  const target = await publicInteractionTarget("project", project.bookmarkId);
  const [summary, comments] = await Promise.all([contentSummary("project", project.bookmarkId), publicComments("project", project.bookmarkId)]);
  const course = project.id === "web-server-security";
  const study = projectStudies[project.id];
  const overview = study?.overview || project.overview;
  const background = study?.background || project.problem;
  const labels = { overview: "프로젝트 개요", problem: course ? "개발 환경 및 기술" : "개발 배경 및 목적", features: course ? "주요 구현 과정" : "핵심 기능", role: course ? "보안 관점에서 학습한 내용" : "담당 역할 및 개발 과정", troubleshooting: course ? "현재 진행 및 확장 계획" : "주요 트러블슈팅", learned: "배운 점" };
  const sections = [
    ["overview", labels.overview, !!overview.trim()], ["problem", labels.problem, !!background.trim()], ["features", labels.features, !!(study?.features?.length || project.features.length)],
    ["architecture", "시스템 아키텍처", !!study?.architecture?.length], ["stack", "기술 스택", !!(study?.stack?.length || project.techStack.length)],
    ["process", "개발 과정", !!project.developmentSteps?.length], ["solutions", "문제 해결", !!project.problemRecords?.length], ["security", "보안 점검", !!project.securityChecks?.length],
    ["role", labels.role, !!(project.role.trim() || study?.process?.length)], ["troubleshooting", labels.troubleshooting, !!(project.troubleshooting.trim() || study?.issues?.length)], ["security-design", "보안 설계", !!study?.security?.length], ["learned", labels.learned, !!project.learned.length], ["plans", "향후 개선 방향", !!study?.future?.length],
  ] as const;
  return <article className="a-detail project-detail">
    <nav aria-label="현재 위치" className="a-breadcrumb"><Link href="/projects">Project</Link><span aria-hidden="true">/</span><span aria-current="page">{project.title}</span></nav>
    <header className="a-detail-hero"><div><p className="eyebrow">{project.category}</p><h1>{project.title}</h1><p className="a-detail-summary">{project.summary}</p><ul className="mt-5 flex flex-wrap gap-2" aria-label="사용 기술">{project.techStack.map(tech => <li key={tech} className="tech-tag">{tech}</li>)}</ul><div className="mt-6 flex flex-wrap gap-3">{project.demoUrl ? <a href={project.demoUrl} target="_blank" rel="noreferrer" className="a-button a-button-primary">{course ? "Vercel" : "서비스 보기"}</a> : null}{project.githubUrl ? <a href={project.githubUrl} target="_blank" rel="noreferrer" className="a-button a-button-secondary">GitHub 보기</a> : null}</div></div><div className="a-detail-image"><ProjectThumbnail title={project.title} category={project.category} status={getProjectStatusLabel(project)} imageSrc={project.thumbnail || projectImagePaths[project.id]} size="hero" /></div></header>
    {project.bookmarkId ? <BookmarkButton type="project" id={project.bookmarkId} saved={bookmarkKeys.includes(`project:${project.bookmarkId}`)} /> : null}
    <InteractionControls type="project" id={target.id} summary={summary} href={target.href} recordView />
    {sections.some(([, , visible]) => visible) ? <nav className="a-detail-nav" aria-label="프로젝트 상세 목차">{sections.filter(([, , visible]) => visible).map(([anchor, label]) => <a key={anchor} href={`#${anchor}`}>{label}</a>)}</nav> : null}
    <div className="a-detail-layout"><div className="min-w-0 study-content">
      {overview.trim() ? <DetailSection id="overview" title={labels.overview}><p>{overview}</p></DetailSection> : null}
      {background.trim() ? <DetailSection id="problem" title={labels.problem}><p>{background}</p></DetailSection> : null}
      {(study?.features?.length || project.features.length) ? <DetailSection id="features" title={labels.features}><StudyFeatures project={project} study={study} /></DetailSection> : null}
      {study?.architecture?.length ? <DetailSection id="architecture" title="시스템 아키텍처"><StudyArchitecture study={study} /></DetailSection> : null}
      {(study?.stack?.length || project.techStack.length) ? <DetailSection id="stack" title="기술 스택 및 사용 목적"><StudyStack project={project} study={study} /></DetailSection> : null}
      {(project.role.trim() || study?.process?.length) ? <DetailSection id="role" title={labels.role}>{project.role.trim() ? <p>{project.role}</p> : null}{study?.process?.length ? <StudyProcess study={study} /> : null}</DetailSection> : null}
      <ProjectCaseStudy project={project} />
      {(project.troubleshooting.trim() || study?.issues?.length) ? <DetailSection id="troubleshooting" title={labels.troubleshooting}>{study?.issues?.length ? <><StudyIssues study={study} />{project.troubleshooting.trim() ? <details className="study-original-notes"><summary>기존에 작성한 개발 메모</summary><p>{project.troubleshooting}</p></details> : null}</> : <p>{project.troubleshooting}</p>}</DetailSection> : null}
      {study?.security?.length ? <DetailSection id="security-design" title="보안 설계"><StudySecurity study={study} /></DetailSection> : null}
      {project.learned.length ? <DetailSection id="learned" title={labels.learned}><List items={project.learned} /></DetailSection> : null}
      {study?.future?.length ? <DetailSection id="plans" title="향후 개선 방향"><List items={study.future} /></DetailSection> : null}
      {study ? <StudyEvidence study={study} /> : null}
    </div><aside className="a-project-info"><h2>프로젝트 정보</h2><dl>{[["개발 기간", project.period], ["프로젝트 형태", project.teamSize], ["진행 상태", project.status]].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><Link href="/projects" className="text-link mt-6 inline-flex min-h-11 items-center">프로젝트 목록</Link></aside></div>
    <ContentComments type="project" id={target.id} initialPage={comments} target={{ ...target, windows: [] }} />
  </article>;
}
function DetailSection({ id, title, children }: { id: string; title: string; children: ReactNode }) { return <section id={id} className="a-detail-section"><h2>{title}</h2><div className="a-detail-text">{children}</div></section>; }
function List({ items }: { items: string[] }) { return <ul className="list-disc space-y-3 pl-5">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>; }
