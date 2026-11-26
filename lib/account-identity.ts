import { isObjectId } from "@/lib/input-validation";

export type AccountRole = "user" | "admin";
export type AccountType = "member" | "admin";

export function isAccountId(value: unknown): value is string {
  return isObjectId(value) || (typeof value === "string" && value.startsWith("member:") && isObjectId(value.slice(7)));
}

export function parseAccountIdentity(user: { id?: unknown; role?: unknown; accountType?: unknown } | undefined | null) {
  if (!user) return null;
  // Existing admin JWTs have no accountType. Never interpret a member ID as an admin ID.
  if (user.role === "admin" && (user.accountType === undefined || user.accountType === "admin") && isObjectId(user.id)) {
    return { type: "admin" as const, databaseId: user.id };
  }
  if (user.role === "user" && user.accountType === "member" && typeof user.id === "string" && user.id.startsWith("member:") && isObjectId(user.id.slice(7))) {
    return { type: "member" as const, databaseId: user.id.slice(7) };
  }
  return null;
}

export function commentOwnerIds(id: string): string[] {
  if (!isAccountId(id)) return [];
  return isObjectId(id) ? [`user:${id}`, id] : [`user:${id}`];
}
