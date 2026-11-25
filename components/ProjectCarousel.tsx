"use client";

import Link from "next/link";
import { useState } from "react";
import ProjectThumbnail from "@/components/ProjectThumbnail";

type ShowcaseProject = { id: string; title: string; summary: string; imageSrc: string; techStack: string[] };

export default function ProjectCarousel({ projects }: { projects: ShowcaseProject[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const project = projects.find(item => item.id === selectedId) ?? projects[0];
  if (!project) return <div className="preview-empty"><p className="eyebrow">SELECTED WORK</p><h2>다음 프로젝트를 준비하고 있습니다.</h2><p>등록된 프로젝트가 이곳에 표시됩니다.</p></div>;
  const index = projects.indexOf(project);
  return <section className="project-preview min-w-0" aria-label="대표 프로젝트 미리보기">
    <div className="mb-4 flex items-center justify-between"><p className="eyebrow">SELECTED WORK</p><span className="text-sm text-slate-500">{index + 1} / {projects.length}</span></div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <Link href={`/projects/${project.id}`} aria-label={`${project.title} 상세 보기`} className="preview-media block border-b border-slate-200"><ProjectThumbnail key={project.id + project.imageSrc} title={project.title} category="대표 프로젝트" imageSrc={project.imageSrc} /></Link>
      <div id="selected-project-content" className="px-5 py-4 sm:px-6 sm:py-5" aria-live="polite"><h2 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{project.title}</h2><p className="mt-2 line-clamp-2 text-base leading-7 text-slate-600">{project.summary}</p><ul className="mt-3 flex flex-wrap gap-2" aria-label="핵심 기술">{project.techStack.slice(0, 4).map(tech => <li key={tech} className="tech-tag">{tech}</li>)}</ul><Link className="text-link mt-2 inline-flex min-h-11 items-center" href={`/projects/${project.id}`}>프로젝트 상세 보기</Link></div>
    </div>
    {projects.length > 1 ? <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" aria-label="대표 프로젝트 선택">{projects.map(item => {
      const selected = item.id === project.id;
      return <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} aria-pressed={selected} aria-controls="selected-project-content" className={`project-selector flex min-h-16 min-w-0 items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${selected ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50"}`}>
        <span className="pointer-events-none block w-14 shrink-0 overflow-hidden rounded border border-slate-200 sm:hidden lg:block" aria-hidden="true"><ProjectThumbnail key={item.imageSrc} title={item.title} category="프로젝트" imageSrc={item.imageSrc} /></span>
        <span className="min-w-0"><span className={`mb-1 block text-xs font-medium ${selected ? "text-blue-700" : "text-slate-500"}`}>{selected ? "선택됨" : "프로젝트 보기"}</span><span className="line-clamp-2 block break-words text-sm font-semibold leading-5 text-slate-800">{item.title}</span></span>
      </button>;
    })}</div> : null}
  </section>;
}
