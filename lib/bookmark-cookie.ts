import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAuthSecret } from "@/lib/server-env";
import { bookmarkTarget, bookmarkKey, type BookmarkTarget } from "@/lib/bookmark-validation";
export const bookmarkCookieName = "portfolio_bookmarks";
export const maxTemporaryBookmarks = 15;
export const maxBookmarkCookieBytes = 3500;
export const bookmarkCookieLifetime = 30 * 24 * 60 * 60;
const sign = (payload: string, version = "v1") => createHmac("sha256", getAuthSecret()).update(`bookmarks:${version}:${payload}`).digest("hex");
export function encodeBookmarkCookie(items: BookmarkTarget[], now = Date.now()) {
  if (items.length > maxTemporaryBookmarks) throw Error("Temporary bookmark limit");
  const clean = [...new Map(items.map(item => { const target = bookmarkTarget(item.type, item.id); return [bookmarkKey(target), target]; })).values()];
  const payload = Buffer.from(JSON.stringify({ items: clean, expiresAt: Math.floor(now / 1000) + bookmarkCookieLifetime })).toString("base64url");
  const token = `v2.${payload}.${sign(payload, "v2")}`;
  if (Buffer.byteLength(token) > maxBookmarkCookieBytes) throw Error("Temporary bookmark limit");
  return token;
}
export function decodeBookmarkCookie(value: unknown, now = Date.now()): BookmarkTarget[] {
  if (typeof value !== "string" || !value || Buffer.byteLength(value) > maxBookmarkCookieBytes) return [];
  try {
    const parts = value.split(".");
    const version = parts[0] === "v2" ? "v2" : "v1";
    if (parts.length !== (version === "v2" ? 3 : 2)) return [];
    const [payload, signature] = version === "v2" ? parts.slice(1) : parts;
    if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[a-f0-9]{64}$/.test(signature || "")) return [];
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(payload, version), "hex"))) return [];
    let parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (version === "v2") {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.keys(parsed).sort().join() !== "expiresAt,items") return [];
      const envelope = parsed as { expiresAt: unknown; items: unknown };
      const seconds = Math.floor(now / 1000);
      if (typeof envelope.expiresAt !== "number" || !Number.isSafeInteger(envelope.expiresAt) || envelope.expiresAt <= seconds || envelope.expiresAt > seconds + bookmarkCookieLifetime) return [];
      parsed = envelope.items;
    }
    // Signed v1 data remains readable to avoid losing temporary saves. A user
    // add/remove/merge writes v2; v1 cannot prove server-side expiration.
    if (!Array.isArray(parsed) || parsed.length > maxTemporaryBookmarks) return [];
    const clean = parsed.map(item => { if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).sort().join() !== "id,type") throw Error("Invalid cookie"); return bookmarkTarget(item.type, item.id); });
    return [...new Map(clean.map(item => [bookmarkKey(item), item])).values()];
  } catch { return []; }
}
export async function readTemporaryBookmarks() { return decodeBookmarkCookie((await cookies()).get(bookmarkCookieName)?.value); }
export async function writeTemporaryBookmarks(items: BookmarkTarget[]) {
  const token = items.length ? encodeBookmarkCookie(items) : "";
  (await cookies()).set(bookmarkCookieName, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: items.length ? bookmarkCookieLifetime : 0 });
}
