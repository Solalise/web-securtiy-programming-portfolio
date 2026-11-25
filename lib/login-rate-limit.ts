import "server-only";
import { createHmac } from "node:crypto";
import { consumeContactRateLimit } from "@/lib/contacts";

// Shared MongoDB buckets survive restarts. The proxy must overwrite IP headers.
export async function consumeLoginAttempt(email: string, request: Request): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? "unknown").split(",")[0].trim().slice(0, 200);
  const fingerprint = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  try {
    const results = await Promise.all([
      consumeContactRateLimit(`login-account:${fingerprint(email)}`, 10),
      consumeContactRateLimit(`login-address:${fingerprint(ip)}`, 40),
    ]);
    return results.every(Boolean);
  } catch { return false; }
}
