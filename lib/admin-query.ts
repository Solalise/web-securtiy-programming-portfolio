import { escapeRegExp } from "@/lib/input-validation";

export type AdminParams = Record<string, string | string[] | undefined>;
export function adminQuery(params: AdminParams) {
  const q = typeof params.q === "string" && params.q.length <= 80 ? params.q.trim() : "";
  const page = typeof params.page === "string" && /^[1-9]\d{0,4}$/.test(params.page) ? Number(params.page) : 1;
  return { q, page, size: 20, regex: q ? new RegExp(escapeRegExp(q), "i") : undefined };
}
export function adminReturn(data: FormData, fallback = "/about") {
  const value = data.get("returnTo");
  return value === "/admin/content" || value === "/admin/portfolio" || value === "/admin/growth" ? value : fallback;
}
