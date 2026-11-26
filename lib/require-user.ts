import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { parseAccountIdentity } from "@/lib/account-identity";
import AdminUser from "@/models/AdminUser";
import User from "@/models/User";
import { recordSecurityEvent, securityFingerprint } from "@/lib/security-events";

export async function getVerifiedUser() {
  const session = await auth();
  const identity = parseAccountIdentity(session?.user);
  if (!session || !identity) return null;
  await connectDB();
  const exists = identity.type === "admin"
    ? await AdminUser.exists({ _id: identity.databaseId, role: "admin" })
    : await User.exists({ _id: identity.databaseId, role: "user", active: true });
  if (!exists) await recordSecurityEvent({ code: identity.type === "admin" ? "admin_verification_denied" : "account_unavailable", operation: "auth.session", fingerprint: securityFingerprint(session.user.id) });
  return exists ? session : null;
}

export async function requireUser() {
  const session = await getVerifiedUser();
  if (!session) redirect("/login");
  return session;
}
