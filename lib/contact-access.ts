import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import { getServerSecret } from "@/lib/server-env";
import { isObjectId } from "@/lib/input-validation";

const accessLifetimeSeconds = 60 * 60 * 24 * 7;

function getSecret(): string {
  return getServerSecret("CONTACT_ACCESS_SECRET");
}

function getCookieName(id: string): string {
  return `contact_access_${id}`;
}

function sign(id: string, expiresAt: string): string {
  return createHmac("sha256", getSecret())
    .update(`${id}.${expiresAt}`)
    .digest("hex");
}

export async function grantContactAccess(id: string): Promise<void> {
  if (!isObjectId(id)) throw new Error("Invalid contact ID.");
  const expiresAt = String(Math.floor(Date.now() / 1000) + accessLifetimeSeconds);
  const token = `${expiresAt}.${sign(id, expiresAt)}`;
  const cookieStore = await cookies();

  cookieStore.set(getCookieName(id), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/contact",
    maxAge: accessLifetimeSeconds,
  });
}

export async function hasContactAccess(id: string): Promise<boolean> {
  if (!isObjectId(id)) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(getCookieName(id))?.value;
  if (!token || token.length !== 75 || token.split(".").length !== 2) return false;

  const [expiresAt, signature] = token.split(".");
  if (!/^\d{10}$/.test(expiresAt ?? "") || !/^[a-f0-9]{64}$/.test(signature ?? "") || !Number.isFinite(Number(expiresAt)) || Number(expiresAt) <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = Buffer.from(sign(id, expiresAt), "hex");
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function clearContactAccess(id: string): Promise<void> {
  const cookieStore = await cookies();
  if (!isObjectId(id)) return;
  cookieStore.set(getCookieName(id), "", { path: "/contact", maxAge: 0, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
}
