import type { Metadata } from "next";
import ProjectList from "@/components/ProjectList";
import { getProjects } from "@/lib/projects";
import { getBookmarkKeys } from "@/lib/bookmarks";
import { contentSummary } from "@/lib/content-interactions";
export const metadata: Metadata = { title: "프로젝트", description: "직접 기획하고 개발한 프로젝트와 문제 해결 경험을 소개합니다." };
export const dynamic = "force-dynamic";
export default async function ProjectsPage() {
 const projects = await getProjects();
 const keys = await getBookmarkKeys(projects.map(project => ({ type: "project", id: project.bookmarkId! })));
 const records = await Promise.all(projects.map(async project => ({ ...project, bookmarked: keys.includes(`project:${project.bookmarkId}`), interactions: await contentSummary("project", project.bookmarkId) })));
 return <section className="editorial-page py-16 sm:py-24"><p className="mb-3 text-sm font-semibold text-blue-600">PROJECTS</p><h1 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">프로젝트</h1><p className="mt-5 max-w-2xl text-base leading-7 text-zinc-600">직접 만들거나 팀원들과 함께 개발한 프로젝트를 정리했습니다.</p><div className="mt-10 sm:mt-12"><ProjectList projects={records} /></div></section>;
}
