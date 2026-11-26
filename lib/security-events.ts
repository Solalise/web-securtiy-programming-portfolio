import "server-only";
import { createHmac } from "node:crypto";
import { getAuthSecret } from "@/lib/server-env";
import { connectDB } from "@/lib/mongodb";
import SecurityEvent, { SecurityEventBudget } from "@/models/SecurityEvent";
import { isDuplicateKey } from "@/lib/auth-validation";
import { securityEventData, type SecurityInput } from "@/lib/security-event-data";
import { securityLogPolicy, type SecurityOperation } from "@/lib/security-event-policy";

export function securityFingerprint(value: string) {
  if (typeof value !== "string" || value.length > 500) throw Error("Invalid security identity");
  return createHmac("sha256", getAuthSecret()).update(`security-event:${value}`).digest("hex");
}
export async function recordSecurityEvent(input: SecurityInput): Promise<{ stored: boolean; reason?: "invalid" | "limited" | "unavailable" }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const aborted = new Promise<{ stored: boolean; reason: "unavailable" }>(resolve => { timer = setTimeout(() => { controller.abort(); resolve({ stored: false, reason: "unavailable" }); }, securityLogPolicy.deadlineMilliseconds); });
  const operation = async (): Promise<{ stored: boolean; reason?: "invalid" | "limited" | "unavailable" }> => {
    let data: ReturnType<typeof securityEventData>;
    try { data = securityEventData(input, new Date()); } catch { return { stored: false, reason: "invalid" }; }
    try {
      const identity = securityFingerprint(data.actorId || data.fingerprint || "unattributed");
      const minute = Math.floor(data.occurredAt.getTime() / securityLogPolicy.aggregateMilliseconds), day = Math.floor(data.occurredAt.getTime() / 86400000);
      await connectDB();
      const run = async (query: { setOptions(options: Record<string, unknown>): { exec(): Promise<unknown> } }) => { controller.signal.throwIfAborted(); return query.setOptions({ signal: controller.signal, maxTimeMS: 150 }).exec(); };
      // Stop at the global day budget before allocating per-identity bucket documents.
      for (const [key, maximum] of [[`day:${day}`, securityLogPolicy.maxPerDay], [`minute:${minute}`, securityLogPolicy.maxPerMinute], [`identity:${identity}:${minute}`, securityLogPolicy.maxPerIdentityPerMinute]] as const) {
        const filter = { _id: `security-log:${key}` }, update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((day + 2) * 86400000) } };
        let bucket;
        try { bucket = await run(SecurityEventBudget.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" })); }
        catch (error) { if (!isDuplicateKey(error)) throw error; bucket = await run(SecurityEventBudget.findOneAndUpdate(filter, { $inc: { count: 1 } }, { returnDocument: "after" })); }
        if (!bucket || !Number.isFinite((bucket as { count: number }).count)) return { stored: false, reason: "unavailable" };
        if ((bucket as { count: number }).count > maximum) return { stored: false, reason: "limited" };
      }
      const id = securityFingerprint(`${input.code}:${input.operation}:${identity}:${data.resourceId || ""}:${minute}`);
      const update = { $setOnInsert: { ...data, _id: id }, $set: { lastOccurredAt: data.occurredAt }, $inc: { count: 1 } };
      // No count/lastOccurredAt conflict across $setOnInsert and update operators.
      delete (update.$setOnInsert as Partial<typeof data>).lastOccurredAt;
      let written;
      try { written = await run(SecurityEvent.updateOne({ _id: id }, update, { upsert: true, runValidators: true })); }
      catch (error) { if (!isDuplicateKey(error)) throw error; written = await run(SecurityEvent.updateOne({ _id: id }, { $set: { lastOccurredAt: data.occurredAt }, $inc: { count: 1 } }, { runValidators: true })); }
      const result = written as { acknowledged?: boolean; matchedCount?: number; upsertedCount?: number } | null;
      if (!result || result.acknowledged === false || !((result.matchedCount || 0) + (result.upsertedCount || 0))) return { stored: false, reason: "unavailable" };
      return { stored: true };
    } catch { return { stored: false, reason: "unavailable" }; }
  };
  try { return await Promise.race([operation(), aborted]); }
  finally { if (timer) clearTimeout(timer); }
}
export async function recordAdminMutation(operation: SecurityOperation, actorId: string, resourceId?: unknown) {
  return recordSecurityEvent({ code: "admin_change", operation, actorId, resourceId });
}
