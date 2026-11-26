import "server-only";
import { getAuthSecret } from "@/lib/server-env";
import { getClientAddress } from "@/lib/request-rate-limit";
import { rateLimitPolicy } from "@/lib/rate-limit-policy";
import { createHmac } from "node:crypto";
import { consumeContactRateLimit } from "@/lib/contacts";
import { recordSecurityEvent } from "@/lib/security-events";

// Shared MongoDB buckets survive restarts. The proxy must overwrite IP headers.
export async function consumeLoginAttempt(email: string, request: Request): Promise<boolean> {
  try {
    const secret = getAuthSecret();
    const ip = getClientAddress(request.headers);
    const fingerprint = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
    const results = await Promise.all([
      consumeContactRateLimit(`login-account:${fingerprint(email)}`, rateLimitPolicy.loginAccount),
      consumeContactRateLimit(`login-address:${fingerprint(ip)}`, rateLimitPolicy.loginAddress),
    ]);
    const allowed = results.every(Boolean);
    if (!allowed) await recordSecurityEvent({ code: "login_limited", operation: "auth.login", fingerprint: fingerprint(ip) });
    return allowed;
  } catch { await recordSecurityEvent({ code: "rate_check_failed", operation: "auth.login" }); return false; }
}
