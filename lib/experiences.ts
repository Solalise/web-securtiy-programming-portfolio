import { isSafeUrl } from "@/lib/case-study";
import { recordAdminMutation, recordSecurityEvent } from "@/lib/security-events";
import { requireAdmin } from "@/lib/require-admin";
import "server-only";

import { isValidObjectId, type HydratedDocument } from "mongoose";

import { initialExperiences } from "@/data/experiences";
import { experienceDetailOverrides } from "@/data/experience-detail-overrides";
import { connectDB } from "@/lib/mongodb";
import ExperienceModel, { type ExperienceDocument } from "@/models/Experience";
import type {
  AdminExperience,
  Experience,
  ExperienceCategory,
  ExperienceInput,
} from "@/types/experience";
import { adminQuery, type AdminParams } from "@/lib/admin-query";

type HydratedExperience = HydratedDocument<ExperienceDocument>;

export class ExperienceNotFoundError extends Error {}

function toExperience(document: HydratedExperience): Experience {
  const seeded = initialExperiences.find((item) => item.title === document.title);
  const detailOverride = experienceDetailOverrides[document.title];
  return {
    id: document._id.toString(),
    title: document.title,
    category: (document.category as string) === "development" ? "general" : document.category,
    summary: document.summary || seeded?.summary || "",
    organization: document.organization || seeded?.organization || undefined,
    environment: document.environment || detailOverride?.environment || seeded?.environment || undefined,
    status: document.status ?? detailOverride?.status ?? seeded?.status ?? "completed",
    startDate: document.startDate || undefined,
    endDate: document.endDate || undefined,
    technologies: document.technologies.length ? [...document.technologies] : detailOverride?.technologies ?? seeded?.technologies ?? [],
    overview: document.overview || seeded?.overview || "",
    roleAndObjectives: document.roleAndObjectives || seeded?.roleAndObjectives || undefined,
    process: document.process || seeded?.process || undefined,
    problemsAndSolutions: document.problemsAndSolutions || seeded?.problemsAndSolutions || undefined,
    resultsAndLearnings: document.resultsAndLearnings || seeded?.resultsAndLearnings || undefined,
    results: document.results || seeded?.results || undefined,
    learnings: document.learnings || seeded?.learnings || undefined,
    detailSections: detailOverride?.detailSections,
    images: document.images.filter(url => typeof url === "string" && isSafeUrl(url, true)),
    references: document.references.filter(reference => typeof reference.url === "string" && reference.url && isSafeUrl(reference.url)).map((reference) => ({
      label: reference.label,
      url: reference.url,
    })),
    published: document.published !== false,
    featured: document.featured,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function toAdminExperience(document: HydratedExperience): AdminExperience {
  return { ...toExperience(document), databaseId: document._id.toString() };
}

export async function getExperiences(
  category?: ExperienceCategory,
): Promise<Experience[]> {
  await connectDB();
  const documents = await ExperienceModel.find({ published: { $ne: false } })
    .sort({ startDate: -1, createdAt: -1 })
    .exec();
  return documents.map(toExperience).filter(item => !category || item.category === category);
}

export async function getFeaturedExperiences(): Promise<Experience[]> {
  await connectDB();
  const documents = await ExperienceModel.find({ featured: true, published: { $ne: false } })
    .sort({ updatedAt: -1 })
    .exec();
  const order: ExperienceCategory[] = ["activity", "security", "general"];
  return order.flatMap((category) => {
    const item = documents.find((document) => (document.category === category || (category === "general" && (document.category as string) === "development")));
    return item ? [toExperience(item)] : [];
  });
}

export async function getExperience(id: string): Promise<Experience | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const document = await ExperienceModel.findOne({ _id: id, published: { $ne: false } }).exec();
  if (!document) await recordSecurityEvent({ code: "resource_access_denied", operation: "experience.read", resourceId: id });
  return document ? toExperience(document) : null;
}

export async function getAdminExperiences(params: AdminParams = {}): Promise<AdminExperience[]> {
  await requireAdmin();
  await connectDB();
  const { regex } = adminQuery(params);
  const category = params.category === "activity" || params.category === "security" || params.category === "general" ? params.category : undefined;
  const documents = await ExperienceModel.find({ ...(regex ? { title: regex } : {}), ...(category ? { category: category === "general" ? /^(general|development)$/ : category } : {}) })
    .sort({ updatedAt: -1 })
    .exec();
  return documents.map(toAdminExperience);
}

export async function getAdminExperience(id: string): Promise<AdminExperience | null> {
  await requireAdmin();
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const document = await ExperienceModel.findById(id).exec();
  return document ? toAdminExperience(document) : null;
}

export async function createExperience(input: ExperienceInput): Promise<AdminExperience> {
  const securityActor = await requireAdmin();
  await connectDB();
  const document = await ExperienceModel.create(input);
  await recordAdminMutation("experience.create", securityActor.user.id, document._id.toString());
  return toAdminExperience(document);
}

export async function updateExperience(
  id: string,
  input: ExperienceInput,
): Promise<AdminExperience> {
  const securityActor = await requireAdmin();
  if (!isValidObjectId(id)) throw new ExperienceNotFoundError();
  await connectDB();
  const document = await ExperienceModel.findByIdAndUpdate(id, input, {
    returnDocument: "after",
    runValidators: true,
  }).exec();
  if (!document) throw new ExperienceNotFoundError();
  await recordAdminMutation("experience.update", securityActor.user.id, document._id.toString());
  return toAdminExperience(document);
}

export async function deleteExperience(id: string): Promise<void> {
  const securityActor = await requireAdmin();
  if (!isValidObjectId(id)) throw new ExperienceNotFoundError();
  await connectDB();
  const document = await ExperienceModel.findByIdAndDelete(id).exec();
  if (!document) throw new ExperienceNotFoundError();
  await recordAdminMutation("experience.delete", securityActor.user.id, id);
}
