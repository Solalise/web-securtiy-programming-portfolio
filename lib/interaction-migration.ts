import { commentId, legacyWindows } from "@/lib/interaction-validation";
import { isProjectSlug } from "@/lib/input-validation";
export function approvedLegacyLink(record: { _id: unknown; projectId?: unknown; contentType?: unknown; projectSlug: unknown; createdAt?: Date }, project: { _id: unknown; slug: string; createdAt?: Date }, approval: { recordId: unknown; projectId: unknown; expectedSlug: unknown; createdAt: unknown }) {
  const recordId = commentId(approval.recordId), projectId = commentId(approval.projectId);
  if (String(record._id) !== recordId || String(project._id) !== projectId || !isProjectSlug(approval.expectedSlug) || record.projectSlug !== approval.expectedSlug || record.contentType === "post") throw Error("Link approval mismatch");
  if (record.projectId) { if (String(record.projectId) !== projectId) throw Error("Conflicting existing link"); return null; }
  if (!(record.createdAt instanceof Date) || typeof approval.createdAt !== "string" || record.createdAt.toISOString() !== approval.createdAt || !legacyWindows(project).some(window => window.slug === record.projectSlug && record.createdAt! >= window.from && (!window.until || record.createdAt! < window.until))) throw Error("Legacy link chronology is not verified");
  return { filter: { _id: recordId, projectId: { $exists: false }, projectSlug: record.projectSlug, createdAt: record.createdAt }, update: { $set: { projectId, contentType: "project" } } };
}
