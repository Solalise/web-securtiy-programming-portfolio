import "server-only";
import { consumeContactRateLimit } from "@/lib/contacts";
import { rateLimitPolicy } from "@/lib/rate-limit-policy";
import { getClientFingerprint, hashRateLimitKey, getAuditFingerprint } from "@/lib/request-identity";
export { getClientAddress, getClientFingerprint, hashRateLimitKey } from "@/lib/request-identity";
import type { SecurityOperation } from "@/lib/security-event-policy";
import { recordSecurityEvent } from "@/lib/security-events";

async function limitedResult(allowed: boolean, operation: SecurityOperation, headers: Headers, signup = false) {
  if (!allowed) await recordSecurityEvent({ code: signup ? "signup_limited" : "rate_limited", operation, fingerprint: getAuditFingerprint(headers) });
  return allowed;
}
export async function consumeInteractionLimit(
  operation: "like" | "commentCreate" | "commentUpdate" | "commentDelete" | "view",
  actor: string, headers: Headers,
): Promise<boolean> {
  try {
    const policy = rateLimitPolicy[operation];
    const result = await Promise.all([
      consumeContactRateLimit(`interaction:${operation}:actor:${hashRateLimitKey(actor)}`, policy.actor),
      consumeContactRateLimit(`interaction:${operation}:address:${getClientFingerprint(headers)}`, policy.address),
    ]);
    return limitedResult(result.every(Boolean), `interaction.${operation}` as SecurityOperation, headers);
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: `interaction.${operation}` as SecurityOperation }); return false; }
}

export async function consumeSignupAttempt(email: string, headers: Headers): Promise<boolean> {
  try {
    const result = await Promise.all([
      consumeContactRateLimit(`signup:email:${hashRateLimitKey(email)}`, rateLimitPolicy.signupEmail),
      consumeContactRateLimit(`signup:address:${getClientFingerprint(headers)}`, rateLimitPolicy.signupAddress),
    ]);
    return limitedResult(result.every(Boolean), "auth.signup", headers, true);
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: "auth.signup" }); return false; }
}

export async function consumePersonalOperation(operation: "bookmarkAdd" | "bookmarkRemove" | "bookmarkMerge" | "profileName" | "profilePassword", accountId: string | undefined, headers: Headers): Promise<boolean> {
  try {
    const policy = rateLimitPolicy[operation];
    const checks = [consumeContactRateLimit(`personal:${operation}:address:${getClientFingerprint(headers)}`, policy.address)];
    if (accountId) checks.push(consumeContactRateLimit(`personal:${operation}:account:${hashRateLimitKey(accountId)}`, policy.actor));
    return limitedResult((await Promise.all(checks)).every(Boolean), ({ bookmarkAdd: "bookmark.add", bookmarkRemove: "bookmark.remove", bookmarkMerge: "bookmark.merge", profileName: "profile.name", profilePassword: "profile.password" } as const)[operation], headers);
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: ({ bookmarkAdd: "bookmark.add", bookmarkRemove: "bookmark.remove", bookmarkMerge: "bookmark.merge", profileName: "profile.name", profilePassword: "profile.password" } as const)[operation] }); return false; }
}

export async function consumeGuestbookOperation(operation: "create" | "update" | "delete", accountId: string, headers: Headers): Promise<boolean> {
  try {
    const policy = rateLimitPolicy[operation === "create" ? "guestbookCreate" : operation === "update" ? "guestbookUpdate" : "guestbookDelete"];
    const checks = await Promise.all([
      consumeContactRateLimit(`guestbook:${operation}:account:${hashRateLimitKey(accountId)}`, policy.actor),
      consumeContactRateLimit(`guestbook:${operation}:address:${getClientFingerprint(headers)}`, policy.address),
    ]);
    return limitedResult(checks.every(Boolean), `guestbook.${operation}`, headers);
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: `guestbook.${operation}` }); return false; }
}

export async function consumeContactOperation(
  operation: "create" | "update" | "delete", accountId: string | undefined, headers: Headers,
): Promise<boolean> {
  try {
    const address = getClientFingerprint(headers);
    const maximum = operation === "create" ? rateLimitPolicy.contactCreate : rateLimitPolicy[operation === "update" ? "contactUpdate" : "contactDelete"].address;
    // Preserve the existing guest creation bucket and its policy.
    const checks = [consumeContactRateLimit(operation === "create" ? address : `contact:${operation}:address:${address}`, maximum)];
    if (accountId) checks.push(consumeContactRateLimit(
      `contact:${operation}:account:${hashRateLimitKey(accountId)}`,
      operation === "create" ? rateLimitPolicy.contactMemberCreate : rateLimitPolicy[operation === "update" ? "contactUpdate" : "contactDelete"].actor,
    ));
    return limitedResult((await Promise.all(checks)).every(Boolean), `contact.${operation}`, headers);
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: `contact.${operation}` }); return false; }
}
