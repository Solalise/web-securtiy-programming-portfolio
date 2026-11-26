"use client";

import Link from "next/link";
import BookmarkButton from "@/components/BookmarkButton";
import InteractionControls from "@/components/InteractionControls";

import ProjectThumbnail from "@/components/ProjectThumbnail";
import ProjectCardDescription from "@/components/ProjectCardDescription";
import { getProjectStatusLabel } from "@/data/projects";
import { projectImagePaths } from "@/data/site";
import type { Project } from "@/types/project";

type ProjectCardProps = { project: Project };
export default function ProjectCard({ project }: ProjectCardProps) {
  return (
    <article className="a-gallery-card project-record group flex h-full flex-col overflow-hidden bg-white">
      <Link
        href={`/projects/${project.id}`}
        aria-label={`${project.title} 자세히 보기`}
        className="overflow-hidden border-b border-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600"
      >
        <ProjectThumbnail title={project.title} category={project.category} status={getProjectStatusLabel(project)} imageSrc={project.thumbnail || projectImagePaths[project.id]} />
      </Link>

      <div className="a-gallery-copy flex min-w-0 flex-1 flex-col">
        <p className="mb-2 text-xs font-semibold text-blue-600">
          {project.category}
        </p>
        <h3 className="text-xl font-bold tracking-tight text-zinc-950">
          <Link
            href={`/projects/${project.id}`}
            className="transition-colors hover:text-blue-600 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {project.title}
          </Link>
        </h3>
        {project.bookmarkId ? <BookmarkButton type="project" id={project.bookmarkId} saved={project.bookmarked} /> : null}
        <ProjectCardDescription summary={project.summary} features={project.features} />
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="사용 기술">
          {project.techStack.slice(0, 5).map((tech) => (
            <li
              key={tech}
              className="tech-tag"
            >
              {tech}
            </li>
          ))}
        </ul>
        {project.techStack.length > 5 ? <p className="mt-2 text-sm text-slate-500">외 {project.techStack.length - 5}개 · 상세 페이지에서 전체 기술 확인</p> : null}
        {project.bookmarkId && project.interactions ? <InteractionControls type="project" id={project.bookmarkId} summary={project.interactions} href={`/projects/${project.id}`} /> : null}
        <Link href={`/projects/${project.id}`} className="text-link mt-4">자세히 보기</Link>
      </div>
    </article>
  );
}
