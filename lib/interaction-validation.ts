import { bookmarkTarget, personalQuery } from "@/lib/bookmark-validation";
import { escapeRegExp, isObjectId } from "@/lib/input-validation";
export { bookmarkTarget as interactionTarget };
export function commentText(value: unknown) {
  if (typeof value !== "string" || value.length > 1000 || !value.trim()) throw Error("Invalid comment");
  return value.trim();
}
export function commentId(value: unknown): string { if (!isObjectId(value)) throw Error("Invalid comment identifier"); return value; }
export function commentQuery(params: Record<string, unknown>, admin = false) {
  const base = personalQuery(params);
  const q = params.q === undefined ? "" : params.q;
  if (typeof q !== "string" || q.length > 80 || (q && !admin)) throw Error("Invalid search");
  const status = params.status;
  if (status !== undefined && status !== "" && (!admin || (status !== "visible" && status !== "hidden"))) throw Error("Invalid status");
  return { ...base, q, regex: q ? new RegExp(escapeRegExp(q.trim()), "i") : undefined, status: status as "visible" | "hidden" | undefined };
}

export type ProjectWindow = { slug: string; from: Date; until?: Date };
export function legacyWindows(project: { slug: string; createdAt?: Date; interactionSlugSince?: Date; interactionHistory?: ProjectWindow[] }): ProjectWindow[] {
  // Missing/invalid chronology is not proof of a legacy association.
  const from = project.interactionSlugSince || project.createdAt;
  const windows = [...(project.interactionHistory || []), ...(from ? [{ slug: project.slug, from }] : [])];
  return windows.filter(window => typeof window.slug === "string" && window.from instanceof Date && Number.isFinite(window.from.getTime()) && (!window.until || (window.until instanceof Date && window.until > window.from)));
}
