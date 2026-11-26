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
  const labels = { overview: "개요", problem: course ? "개발 환경 및 기술" : "해결하려던 문제", features: course ? "주요 구현 과정" : "핵심 기능", role: course ? "보안 관점에서 학습한 내용" : "담당 역할", troubleshooting: course ? "현재 진행 및 확장 계획" : "트러블슈팅", learned: "배운 점" };
  const sections = [
    ["overview", labels.overview, !!project.overview.trim()], ["problem", labels.problem, !!project.problem.trim()], ["features", labels.features, !!project.features.length],
    ["process", "개발 과정", !!project.developmentSteps?.length], ["solutions", "문제 해결", !!project.problemRecords?.length], ["security", "보안 점검", !!project.securityChecks?.length],
    ["role", labels.role, !!project.role.trim()], ["troubleshooting", labels.troubleshooting, !!project.troubleshooting.trim()], ["learned", labels.learned, !!project.learned.length],
  ] as const;
  return <article className="a-detail project-detail">
    <nav aria-label="현재 위치" className="a-breadcrumb"><Link href="/projects">Project</Link><span aria-hidden="true">/</span><span aria-current="page">{project.title}</span></nav>
    <header className="a-detail-hero"><div><p className="eyebrow">{project.category}</p><h1>{project.title}</h1><p className="a-detail-summary">{project.summary}</p><ul className="mt-5 flex flex-wrap gap-2" aria-label="사용 기술">{project.techStack.map(tech => <li key={tech} className="tech-tag">{tech}</li>)}</ul><div className="mt-6 flex flex-wrap gap-3">{project.demoUrl ? <a href={project.demoUrl} target="_blank" rel="noreferrer" className="a-button a-button-primary">{course ? "Vercel" : "서비스 보기"}</a> : null}{project.githubUrl ? <a href={project.githubUrl} target="_blank" rel="noreferrer" className="a-button a-button-secondary">GitHub 보기</a> : null}</div></div><div className="a-detail-image"><ProjectThumbnail title={project.title} category={project.category} status={getProjectStatusLabel(project)} imageSrc={project.thumbnail || projectImagePaths[project.id]} size="hero" /></div></header>
    {project.bookmarkId ? <BookmarkButton type="project" id={project.bookmarkId} saved={bookmarkKeys.includes(`project:${project.bookmarkId}`)} /> : null}
    <InteractionControls type="project" id={target.id} summary={summary} href={target.href} recordView />
    {sections.some(([, , visible]) => visible) ? <nav className="a-detail-nav" aria-label="프로젝트 상세 목차">{sections.filter(([, , visible]) => visible).map(([anchor, label]) => <a key={anchor} href={`#${anchor}`}>{label}</a>)}</nav> : null}
    <div className="a-detail-layout"><div className="min-w-0">
      {project.overview.trim() ? <DetailSection id="overview" title={labels.overview}><p>{project.overview}</p></DetailSection> : null}
      {project.problem.trim() ? <DetailSection id="problem" title={labels.problem}><p>{project.problem}</p></DetailSection> : null}
      {project.features.length ? <DetailSection id="features" title={labels.features}><List items={project.features} /></DetailSection> : null}
      <ProjectCaseStudy project={project} />
      {project.role.trim() ? <DetailSection id="role" title={labels.role}><p>{project.role}</p></DetailSection> : null}
      {project.troubleshooting.trim() ? <DetailSection id="troubleshooting" title={labels.troubleshooting}><p>{project.troubleshooting}</p></DetailSection> : null}
      {project.learned.length ? <DetailSection id="learned" title={labels.learned}><List items={project.learned} /></DetailSection> : null}
    </div><aside className="a-project-info"><h2>프로젝트 정보</h2><dl>{[["개발 기간", project.period], ["프로젝트 형태", project.teamSize], ["진행 상태", project.status]].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><Link href="/projects" className="text-link mt-6 inline-flex min-h-11 items-center">프로젝트 목록</Link></aside></div>
    <ContentComments type="project" id={target.id} initialPage={comments} target={{ ...target, windows: [] }} />
  </article>;
}
function DetailSection({ id, title, children }: { id: string; title: string; children: ReactNode }) { return <section id={id} className="a-detail-section"><h2>{title}</h2><div className="a-detail-text">{children}</div></section>; }
function List({ items }: { items: string[] }) { return <ul className="list-disc space-y-3 pl-5">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>; }
