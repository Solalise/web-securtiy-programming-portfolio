import { isObjectId, isProjectSlug } from "@/lib/input-validation";
export type BookmarkTarget = { type: "project" | "post"; id: string };
export function bookmarkTarget(type: unknown, id: unknown): BookmarkTarget {
  if ((type !== "project" && type !== "post") || (type === "project" ? !isObjectId(id) : !isProjectSlug(id))) throw Error("Invalid bookmark");
  return { type, id: type === "project" ? (id as string).toLowerCase() : id as string };
}
export const bookmarkKey = (item: BookmarkTarget) => `${item.type}:${item.id}`;
export function personalQuery(params: Record<string, unknown>) {
  const page = params.page;
  if (page !== undefined && (typeof page !== "string" || !/^[1-9]\d{0,3}$/.test(page) || Number(page) > 1000)) throw Error("Invalid page");
  const type = params.type;
  if (type !== undefined && type !== "" && type !== "project" && type !== "post") throw Error("Invalid content type");
  return { page: Number(page || 1), type: type || undefined } as { page: number; type?: "project" | "post" };
}
