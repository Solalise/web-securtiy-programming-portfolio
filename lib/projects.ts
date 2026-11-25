import { cache } from "react";
import { isValidObjectId, type HydratedDocument } from "mongoose";
import { connection } from "next/server";

import { connectDB } from "@/lib/mongodb";
import ProjectModel, { type ProjectDocument } from "@/models/Project";
import type { Project } from "@/types/project";
import { isSafeUrl, parseCaseStudy } from "@/lib/case-study";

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

  const projects = await ProjectModel.find().sort({ _id: 1 }).exec();

  return projects.map(toProject);
}

export async function getLatestProjects(limit = 3): Promise<Project[]> {
  await connection();
  await connectDB();

  const projects = await ProjectModel.find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .exec();

  return projects.map(toProject);
}

export async function getShowcaseProjects(limit = 3): Promise<Project[]> {
  await connection();
  await connectDB();
  const projects = await ProjectModel.find().sort({ featured: -1, createdAt: -1, _id: -1 }).limit(limit).exec();
  return projects.map(toProject);
}

export async function getAdminProjects(): Promise<AdminProject[]> {
  await connectDB();

  const projects = await ProjectModel.find().sort({ _id: 1 }).exec();

  return projects.map(toAdminProject);
}

export const getProject = cache(
  async (slug: string): Promise<Project | null> => {
    await connectDB();

    const project = await ProjectModel.findOne({ slug }).exec();

    return project ? toProject(project) : null;
  },
);

export async function getAdminProject(
  databaseId: string,
): Promise<AdminProject | null> {
  if (!isValidObjectId(databaseId)) {
    return null;
  }

  await connectDB();

  const project = await ProjectModel.findById(databaseId).exec();

  return project ? toAdminProject(project) : null;
}

export async function createProject(input: ProjectInput): Promise<AdminProject> {
  await connectDB();
  await ProjectModel.init();

  try {
    const project = await ProjectModel.create(input);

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
  if (!isValidObjectId(databaseId)) {
    throw new ProjectNotFoundError();
  }

  await connectDB();

  const existingProject = await ProjectModel.findById(databaseId).exec();

  if (!existingProject) {
    throw new ProjectNotFoundError();
  }

  const previousSlug = existingProject.slug;

  try {
    const project = await ProjectModel.findByIdAndUpdate(databaseId, input, {
      returnDocument: "after",
      runValidators: true,
    }).exec();

    if (!project) {
      throw new ProjectNotFoundError();
    }

    return { project: toAdminProject(project), previousSlug };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw new ProjectSlugConflictError();
    }

    throw error;
  }
}

export async function deleteProject(databaseId: string): Promise<AdminProject> {
  if (!isValidObjectId(databaseId)) {
    throw new ProjectNotFoundError();
  }

  await connectDB();

  const project = await ProjectModel.findByIdAndDelete(databaseId).exec();

  if (!project) {
    throw new ProjectNotFoundError();
  }

  return toAdminProject(project);
}
