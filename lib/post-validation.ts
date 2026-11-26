import { escapeRegExp, isProjectSlug } from "@/lib/input-validation";
import { isSafeUrl } from "@/lib/case-study";

export const postCategories = ["미분류", "개발", "트러블슈팅", "보안 학습"] as const;
export const postStatuses = ["draft", "published"] as const;
export type PostStatus = typeof postStatuses[number];
export type PostFields = { title: string; summary: string; body: string; category: string; tags: string[]; image: string; status: PostStatus };
export type PostParams = Record<string, string | string[] | undefined>;
export function parsePostFields(value: Record<string, unknown>): PostFields {
  const text = (key: string, max: number, required = true) => {
    const input = value[key];
    if (typeof input !== "string" || input.length > max || (required && !input.trim())) throw Error("Invalid post input");
    return input.trim();
  };
  const title = text("title", 160), summary = text("summary", 600), body = text("body", 60000);
  const category = text("category", 30), status = text("status", 20), image = text("image", 2000, false);
  if (!(postCategories as readonly string[]).includes(category) || !(postStatuses as readonly string[]).includes(status) || !isSafeUrl(image, true)) throw Error("Invalid post input");
  if (!Array.isArray(value.tags) || value.tags.length > 20 || value.tags.some(tag => typeof tag !== "string" || !tag.trim() || tag.length > 40 || /[\u0000-\u001f]/.test(tag))) throw Error("Invalid post tags");
  return { title, summary, body, category, status: status as PostStatus, image, tags: [...new Set(value.tags.map(tag => (tag as string).trim()))] };
}
export function postQuery(params: PostParams, admin = false) {
  const string = (key: string, max: number) => {
    const value = params[key];
    if (value === undefined || value === "") return "";
    if (typeof value !== "string" || value.length > max) throw Error("Invalid blog query");
    return value.trim();
  };
  const q = string("q", 80), category = string("category", 30), tag = string("tag", 40), status = string("status", 20);
  if (category && !(postCategories as readonly string[]).includes(category)) throw Error("Invalid blog category");
  if (status && (!admin || !(postStatuses as readonly string[]).includes(status))) throw Error("Invalid blog status");
  const rawPage = string("page", 4);
  if (rawPage && (!/^[1-9]\d*$/.test(rawPage) || Number(rawPage) > 1000)) throw Error("Invalid blog page");
  return { q, category, tag, status, page: Number(rawPage || 1), size: admin ? 20 : 12, regex: q ? new RegExp(escapeRegExp(q), "i") : undefined };
}
export function requirePostId(value: unknown): string {
  if (!isProjectSlug(value)) throw Error("Invalid post identifier");
  return value;
}
