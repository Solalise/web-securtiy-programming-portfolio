import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAuthSecret } from "@/lib/server-env";

export const visitorCookieName = "portfolio_like_visitor";
export const visitorLifetime = 60 * 60 * 24 * 365;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function signature(payload: string): string {
  return createHmac("sha256", getAuthSecret()).update(`portfolio-visitor:${payload}`).digest("hex");
}

export function encodeVisitor(id: string, now = Date.now()): string {
  if (!uuid.test(id)) throw new Error("Invalid visitor ID.");
  const payload = `v1.${id}.${Math.floor(now / 1000) + visitorLifetime}`;
  return `${payload}.${signature(payload)}`;
}

// Unsigned UUIDs cannot prove possession of an old visitor identity. Rotate them;
// keep old rows intact rather than signing attacker-supplied identifiers.
export function decodeVisitor(value: unknown, now = Date.now()): { id: string; legacy: boolean } | null {
  if (typeof value !== "string" || value.length > 160) return null;
  if (uuid.test(value)) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [version, id, expires, mac] = parts;
  const seconds = Math.floor(now / 1000);
  if (version !== "v1" || !uuid.test(id) || !/^\d{10}$/.test(expires) || Number(expires) <= seconds || Number(expires) > seconds + visitorLifetime || !/^[a-f0-9]{64}$/.test(mac)) return null;
  const expected = Buffer.from(signature(parts.slice(0, 3).join(".")), "hex");
  return timingSafeEqual(expected, Buffer.from(mac, "hex")) ? { id, legacy: false } : null;
}

export async function getVisitorId(): Promise<string> {
  const store = await cookies();
  const current = decodeVisitor(store.get(visitorCookieName)?.value);
  const id = current?.id ?? randomUUID();
  if (!current || current.legacy) store.set(visitorCookieName, encodeVisitor(id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: visitorLifetime,
  });
  return id;
}
