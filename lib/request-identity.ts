import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { getServerSecret } from "@/lib/server-env";
export function hashRateLimitKey(value: string): string { return createHmac("sha256", getServerSecret("CONTACT_RATE_LIMIT_SECRET")).update(value).digest("hex"); }
export function getClientAddress(headers: Headers): string {
  // Trust forwarding headers only when the deployment/proxy replaces client input.
  const raw = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for") : process.env.TRUST_PROXY_HEADERS === "true" ? headers.get("x-forwarded-for") ?? headers.get("x-real-ip") : null;
  if (!raw || raw.length > 1000) return "unknown";
  const address = raw.split(",")[0].trim();
  return isIP(address) ? address.toLowerCase() : "unknown";
}
export function getClientFingerprint(headers: Headers): string { return hashRateLimitKey(getClientAddress(headers)); }
export function getAuditFingerprint(headers: Headers): string | undefined {
  try { return getClientFingerprint(headers); } catch { return undefined; }
}
