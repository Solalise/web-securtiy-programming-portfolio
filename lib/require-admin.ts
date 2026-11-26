import "server-only";

import { redirect } from "next/navigation";

import { getVerifiedUser } from "@/lib/require-user";
import { recordSecurityEvent } from "@/lib/security-events";

export async function getVerifiedAdmin() {
  const session = await getVerifiedUser();
  return session?.user.role === "admin" ? session : null;
}

export async function requireAdmin() {
  const session = await getVerifiedUser();

  if (!session?.user || session.user.role !== "admin") {
    await recordSecurityEvent({ code: "admin_denied", operation: "admin.guard", ...(session ? { actorId: session.user.id } : {}) });
    redirect("/login");
  }

  return session;
}
