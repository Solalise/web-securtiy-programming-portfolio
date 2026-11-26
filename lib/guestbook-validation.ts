import { escapeRegExp, isObjectId } from "@/lib/input-validation";

export type GuestbookParams = Record<string, string | string[] | undefined>;
export function guestbookText(value: unknown): string {
  if (typeof value !== "string" || value.length > 500 || !value.trim()) throw Error("Invalid guestbook text");
  return value.trim();
}
export function guestbookId(value: unknown): string {
  if (!isObjectId(value)) throw Error("Invalid guestbook identifier");
  return value;
}
export function guestbookQuery(params: GuestbookParams, admin = false) {
  const text = (key: string, max: number) => {
    const value = params[key];
    if (value === undefined || value === "") return "";
    if (typeof value !== "string" || value.length > max) throw Error("Invalid guestbook query");
    return value.trim();
  };
  const rawPage = text("page", 4), q = text("q", 80), status = text("status", 10), reply = text("reply", 10);
  if (rawPage && (!/^[1-9]\d*$/.test(rawPage) || Number(rawPage) > 1000)) throw Error("Invalid guestbook page");
  if (status && (!admin || !["visible", "hidden"].includes(status))) throw Error("Invalid guestbook status");
  if (reply && (!admin || !["yes", "no"].includes(reply))) throw Error("Invalid guestbook reply filter");
  if (q && !admin) throw Error("Invalid guestbook query");
  return { page: Number(rawPage || 1), size: admin ? 20 : 10, q, status, reply, regex: q ? new RegExp(escapeRegExp(q), "i") : undefined };
}
