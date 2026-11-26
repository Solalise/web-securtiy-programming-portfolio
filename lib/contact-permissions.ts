import "server-only";
import { getVerifiedUser } from "@/lib/require-user";
import { hasContactAccess } from "@/lib/contact-access";

export const legacyContactFilter = { authorType: { $ne: "member" }, ownerId: { $exists: false } };

export async function getContactPermissions(id: string) {
  const session = await getVerifiedUser();
  const actor = session ? { id: session.user.id, isAdmin: session.user.role === "admin" } : null;
  const guestAccess = await hasContactAccess(id);
  const owned = actor ? [{ authorType: "member", ownerId: actor.id }] : [];
  const guest = guestAccess ? [legacyContactFilter] : [];
  const manage = [...owned, ...guest];
  return {
    actor, guestAccess,
    readFilter: actor?.isAdmin ? { _id: id } : { _id: id, $or: [{ isPrivate: { $ne: true } }, ...manage] },
    manageFilter: actor?.isAdmin ? { _id: id } : { _id: id, $or: manage.length ? manage : [{ _id: { $in: [] } }] },
  };
}

export function canManageContact(
  record: { ownerId?: string | null; authorType?: string | null },
  permissions: Awaited<ReturnType<typeof getContactPermissions>>,
): boolean {
  if (permissions.actor?.isAdmin) return true;
  if (record.authorType === "member") return Boolean(permissions.actor && record.ownerId === permissions.actor.id);
  return record.ownerId === undefined && permissions.guestAccess;
}
