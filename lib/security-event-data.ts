import { isAccountId } from "@/lib/account-identity";
import { isObjectId, isProjectSlug } from "@/lib/input-validation";
import { securityEventCatalog, securityOperations, securityLogPolicy, type SecurityCode, type SecurityOperation } from "@/lib/security-event-policy";
export type SecurityInput = { code: SecurityCode; operation: SecurityOperation; actorId?: string; fingerprint?: string; resourceId?: unknown };
export function securityEventData(input: SecurityInput, now: Date) {
  if (!input || !Object.hasOwn(securityEventCatalog, input.code) || !(securityOperations as readonly string[]).includes(input.operation) || !Number.isFinite(now.getTime())) throw Error("Invalid security event");
  if (input.actorId !== undefined && !isAccountId(input.actorId)) throw Error("Invalid verified account identifier");
  if (input.fingerprint !== undefined && (typeof input.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(input.fingerprint))) throw Error("Invalid security fingerprint");
  const resourceId = isObjectId(input.resourceId) || isProjectSlug(input.resourceId) ? input.resourceId : undefined;
  // The description, category, severity and outcome come only from the server catalog.
  return { ...securityEventCatalog[input.code], code: input.code, operation: input.operation, ...(input.actorId ? { actorId: input.actorId } : {}), ...(input.fingerprint ? { fingerprint: input.fingerprint } : {}), resourceType: input.operation.split(".")[0], ...(resourceId ? { resourceId } : {}), occurredAt: now, lastOccurredAt: now, expiresAt: new Date(now.getTime() + securityLogPolicy.retentionDays * 86400000) };
}
