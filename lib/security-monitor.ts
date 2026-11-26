import "server-only";
import { requireAdmin } from "@/lib/require-admin";
import { connectDB } from "@/lib/mongodb";
import SecurityEvent from "@/models/SecurityEvent";
import { escapeRegExp } from "@/lib/input-validation";
import { securityEventCatalog, securitySeverities, securityResults, securityLogPolicy } from "@/lib/security-event-policy";

export type SecurityParams = Record<string, string | string[] | undefined>;
export function securityQuery(params: SecurityParams, now = new Date()) {
  const text = (key: string, max: number) => { const value = params[key]; if (value === undefined || value === "") return ""; if (typeof value !== "string" || value.length > max) throw Error("Invalid security query"); return value.trim(); };
  const code = text("code", 40), severity = text("severity", 10), result = text("result", 10), q = text("q", 80), pageValue = text("page", 4);
  if (code && !Object.hasOwn(securityEventCatalog, code)) throw Error("Invalid event type");
  if (severity && !(securitySeverities as readonly string[]).includes(severity)) throw Error("Invalid severity");
  if (result && !(securityResults as readonly string[]).includes(result)) throw Error("Invalid result");
  if (pageValue && (!/^[1-9]\d*$/.test(pageValue) || Number(pageValue) > 1000)) throw Error("Invalid page");
  const start = text("start", 10), end = text("end", 10);
  const date = (value: string) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw Error("Invalid date"); return new Date(`${value}T00:00:00+09:00`); };
  const from = start ? date(start) : new Date(now.getTime() - 7 * 86400000);
  const until = end ? new Date(date(end).getTime() + 86400000) : now;
  if (from >= until || until.getTime() - from.getTime() > 91 * 86400000 || from.getTime() > now.getTime()) throw Error("Invalid date range");
  const earliest = new Date(now.getTime() - securityLogPolicy.retentionDays * 86400000);
  const filter = { occurredAt: { $gte: from < earliest ? earliest : from, $lt: until }, ...(code ? { code } : {}), ...(severity ? { severity } : {}), ...(result ? { result } : {}), ...(q ? { $or: [{ operation: new RegExp(escapeRegExp(q), "i") }, { resourceId: new RegExp(escapeRegExp(q), "i") }, { description: new RegExp(escapeRegExp(q), "i") }] } : {}) };
  return { code, severity, result, q, start, end, page: Number(pageValue || 1), filter };
}
export async function getSecurityEvents(params: SecurityParams = {}) {
  await requireAdmin();
  const query = securityQuery(params);
  await connectDB();
  const total = await SecurityEvent.countDocuments(query.filter), pages = Math.min(1000, Math.max(1, Math.ceil(total / 20))), page = Math.min(query.page, pages);
  const docs = await SecurityEvent.find(query.filter).select({ code: 1, category: 1, severity: 1, result: 1, operation: 1, actorId: 1, fingerprint: 1, resourceType: 1, resourceId: 1, description: 1, occurredAt: 1, lastOccurredAt: 1, count: 1 }).sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).lean().exec();
  return { ...query, total, pages, page, items: docs.map(doc => ({ id: String(doc._id), code: String(doc.code), category: String(doc.category), severity: String(doc.severity), result: String(doc.result), operation: String(doc.operation), actorId: doc.actorId ? String(doc.actorId) : undefined, fingerprint: doc.fingerprint ? String(doc.fingerprint) : undefined, resourceType: String(doc.resourceType), resourceId: doc.resourceId ? String(doc.resourceId) : undefined, description: String(doc.description), occurredAt: doc.occurredAt.toISOString(), lastOccurredAt: doc.lastOccurredAt.toISOString(), count: Number(doc.count) })) };
}
export type SecurityEventItem = Awaited<ReturnType<typeof getSecurityEvents>>["items"][number];
export async function getSecurityStats() {
  await requireAdmin();
  await connectDB();
  const now = new Date();
  const windows = await Promise.all([1, 7].map(days => SecurityEvent.aggregate([
    { $match: { occurredAt: { $gte: new Date(now.getTime() - days * 86400000), $lte: now } } },
    { $group: { _id: { code: "$code", category: "$category", severity: "$severity", result: "$result" }, count: { $sum: "$count" } } },
  ]).exec()));
  const summarize = (rows: Array<{ _id: { code: string; category: string; severity: string; result: string }; count: number }>) => {
    const stats = { total: 0, loginFailures: 0, denials: 0, limited: 0, adminActions: 0, info: 0, warning: 0, high: 0 };
    for (const row of rows) {
      stats.total += row.count;
      if (row._id.code === "login_failure") stats.loginFailures += row.count;
      if (row._id.category === "access_control") stats.denials += row.count;
      if (row._id.category === "rate_limit") stats.limited += row.count;
      if (row._id.category === "administration") stats.adminActions += row.count;
      if (["info", "warning", "high"].includes(row._id.severity)) stats[row._id.severity as "info" | "warning" | "high"] += row.count;
    }
    return stats;
  };
  return { day: summarize(windows[0]), week: summarize(windows[1]) };
}
