import { isProjectSlug } from "@/lib/input-validation";
import { recordAdminMutation, recordSecurityEvent } from "@/lib/security-events";
import { requireAdmin } from "@/lib/require-admin";
import { cache } from "react";
import { isValidObjectId, type HydratedDocument } from "mongoose";
import { connection } from "next/server";

import { connectDB } from "@/lib/mongodb";
import ProjectModel, { type ProjectDocument } from "@/models/Project";
import type { Project } from "@/types/project";
import { isSafeUrl, parseCaseStudy } from "@/lib/case-study";
import { adminQuery, type AdminParams } from "@/lib/admin-query";
import { presentReviewedProject } from "@/lib/project-study";

export type ProjectInput = Omit<Project, "id" | "status" | "createdAt"> & {
  slug: string;
  status: string;
};

export type AdminProject = Project & {
  databaseId: string;
  status: string;
};

export class ProjectSlugConflictError extends Error {}

export class ProjectNotFoundError extends Error {}

type HydratedProject = HydratedDocument<ProjectDocument>;

function toProject(document: HydratedProject): Project {
  const project = {
    id: document.slug,
    bookmarkId: document._id.toString(),
    title: document.title,
    summary: document.summary,
    category: document.category,
    techStack: [...document.techStack],
    thumbnail: document.thumbnail ?? undefined,
    overview: document.overview,
    problem: document.problem,
    features: [...document.features],
    role: document.role,
    troubleshooting: document.troubleshooting,
    learned: [...document.learned],
    githubUrl: document.githubUrl && isSafeUrl(document.githubUrl) ? document.githubUrl : undefined,
    demoUrl: document.demoUrl && isSafeUrl(document.demoUrl) ? document.demoUrl : undefined,
    period: document.period ?? undefined,
    teamSize: document.teamSize ?? undefined,
    status: document.status,
    published: document.published !== false,
    updatedAt: document.updatedAt?.toISOString(),
    featured: document.featured,
    createdAt: document.createdAt.toISOString(),
    ...parseCaseStudy(JSON.stringify({ developmentSteps: document.developmentSteps ?? [], problemRecords: document.problemRecords ?? [], securityChecks: document.securityChecks ?? [] })),
  };

  return project;
}

function toAdminProject(document: HydratedProject): AdminProject {
  return {
    ...toProject(document),
    databaseId: document._id.toString(),
    status: document.status,
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function getProjects(): Promise<Project[]> {
  await connectDB();

  const projects = await ProjectModel.find({ published: { $ne: false } }).sort({ _id: 1 }).exec();

  return projects.map(document => presentReviewedProject(toProject(document)));
}

export async function getLatestProjects(limit = 3): Promise<Project[]> {
  await connection();
  await connectDB();

  const projects = await ProjectModel.find({ published: { $ne: false } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .exec();

  return projects.map(document => presentReviewedProject(toProject(document)));
}

export async function getShowcaseProjects(limit = 3): Promise<Project[]> {
  await connection();
  await connectDB();
  const [portfolio, projects] = await Promise.all([
    ProjectModel.findOne({ slug: "portfolio", published: { $ne: false } }).exec(),
    ProjectModel.find({ published: { $ne: false } }).sort({ featured: -1, createdAt: -1, _id: -1 }).limit(limit).exec(),
  ]);
  const selected = portfolio ? [portfolio, ...projects.filter(project => project.slug !== portfolio.slug)] : projects;
  return selected.slice(0, limit).map(document => presentReviewedProject(toProject(document)));
}

export async function getAdminProjects(params: AdminParams = {}): Promise<AdminProject[]> {
  await requireAdmin();
  await connectDB();

  const { regex } = adminQuery(params);
  const category = typeof params.category === "string" && params.category.length <= 100 ? params.category.trim() : "";
  const projects = await ProjectModel.find({ ...(regex ? { title: regex } : {}), ...(category ? { category } : {}) }).sort({ updatedAt: -1, _id: -1 }).exec();

  return projects.map(toAdminProject);
}

export const getProject = cache(
  async (slug: string): Promise<Project | null> => {
    if (!isProjectSlug(slug)) return null;
    await connectDB();

    const project = await ProjectModel.findOne({ slug, published: { $ne: false } }).exec();
    if (!project) await recordSecurityEvent({ code: "resource_access_denied", operation: "project.read", resourceId: slug });
    return project ? presentReviewedProject(toProject(project)) : null;
  },
);

export async function getAdminProject(
  databaseId: string,
): Promise<AdminProject | null> {
  await requireAdmin();
  if (!isValidObjectId(databaseId)) {
    return null;
  }

  await connectDB();

  const project = await ProjectModel.findById(databaseId).exec();

  return project ? toAdminProject(project) : null;
}

export async function createProject(input: ProjectInput): Promise<AdminProject> {
  const securityActor = await requireAdmin();
  await connectDB();
  await ProjectModel.init();

  try {
    const project = await ProjectModel.create(input);

    await recordAdminMutation("project.create", securityActor.user.id, project._id.toString());
    return toAdminProject(project);
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw new ProjectSlugConflictError();
    }

    throw error;
  }
}

export async function updateProject(
  databaseId: string,
  input: ProjectInput,
): Promise<{ project: AdminProject; previousSlug: string }> {
  const securityActor = await requireAdmin();
  if (!isValidObjectId(databaseId)) {
    throw new ProjectNotFoundError();
  }

  await connectDB();

  const existingProject = await ProjectModel.findById(databaseId).exec();

  if (!existingProject) {
    throw new ProjectNotFoundError();
  }

  const previousSlug = existingProject.slug;
  const renameTime = new Date();
  const previousFrom = existingProject.interactionSlugSince || existingProject.createdAt;
  const chronology = previousSlug !== input.slug ? {
    interactionSlugSince: renameTime,
    interactionHistory: [...(existingProject.interactionHistory || []), ...(previousFrom ? [{ slug: previousSlug, from: previousFrom, until: renameTime }] : [])],
  } : {};

  try {
    await requireAdmin();
    const mutation = previousSlug !== input.slug
      ? ProjectModel.findOneAndUpdate({ _id: databaseId, slug: previousSlug, updatedAt: existingProject.updatedAt }, { ...input, ...chronology }, { returnDocument: "after", runValidators: true })
      : ProjectModel.findByIdAndUpdate(databaseId, { ...input, ...chronology }, {
      returnDocument: "after",
      runValidators: true,
    });
    const project = await mutation.exec();

    if (!project) {
      throw new ProjectNotFoundError();
    }

    await recordAdminMutation("project.update", securityActor.user.id, project._id.toString());
    return { project: toAdminProject(project), previousSlug };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw new ProjectSlugConflictError();
    }

    throw error;
  }
}

export async function deleteProject(databaseId: string): Promise<AdminProject> {
  const securityActor = await requireAdmin();
  if (!isValidObjectId(databaseId)) {
    throw new ProjectNotFoundError();
  }

  await connectDB();

  const project = await ProjectModel.findByIdAndDelete(databaseId).exec();

  if (!project) {
    throw new ProjectNotFoundError();
  }

  await recordAdminMutation("project.delete", securityActor.user.id, project._id.toString());
  return toAdminProject(project);
}
