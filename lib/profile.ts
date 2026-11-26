import "server-only";
import { compare, hash } from "bcryptjs";
import { requireUser } from "@/lib/require-user";
import { parseAccountIdentity } from "@/lib/account-identity";
import { connectDB } from "@/lib/mongodb";
import { isNickname, isSignupPassword } from "@/lib/auth-validation";
import { memberVersionFilter } from "@/lib/member-session";
import User from "@/models/User";
import AdminUser from "@/models/AdminUser";
import { recordSecurityEvent } from "@/lib/security-events";
export async function getOwnProfile() {
  const session = await requireUser(), identity = parseAccountIdentity(session.user)!;
  await connectDB();
  const doc = identity.type === "member"
    ? await User.findOne({ _id: identity.databaseId, role: "user", active: true }).select({ name: 1, email: 1, createdAt: 1 }).lean().exec()
    : await AdminUser.findOne({ _id: identity.databaseId, role: "admin" }).select({ name: 1, email: 1, createdAt: 1 }).lean().exec();
  if (!doc) throw Error("Account unavailable");
  return { name: doc.name, email: doc.email, createdAt: doc.createdAt.toISOString(), isMember: identity.type === "member" };
}
async function memberId() {
  const session = await requireUser(), identity = parseAccountIdentity(session.user);
  if (identity?.type !== "member") throw Error("Members only");
  return identity.databaseId;
}
export async function changeOwnNickname(input: unknown) {
  const id = await memberId();
  if (typeof input !== "string" || !isNickname(input.trim())) throw Error("Invalid nickname");
  await connectDB(); await memberId();
  if (!(await User.updateOne({ _id: id, role: "user", active: true }, { $set: { name: input.trim() } }, { runValidators: true })).matchedCount) throw Error("Account unavailable");
}
export async function changeOwnPassword(current: unknown, next: unknown, confirmation: unknown) {
  const id = await memberId();
  if (typeof current !== "string" || !current || Buffer.byteLength(current) > 72 || !isSignupPassword(next) || next !== confirmation) throw Error("Invalid password input");
  await connectDB();
  const doc = await User.findOne({ _id: id, role: "user", active: true }).select("+passwordHash +sessionVersion").lean().exec();
  if (!doc || !await compare(current, doc.passwordHash)) throw Error("Password change failed");
  const passwordHash = await hash(next, 12);
  await memberId();
  const result = await User.updateOne({ _id: id, role: "user", active: true, passwordHash: doc.passwordHash, ...memberVersionFilter(doc.sessionVersion) }, { $set: { passwordHash }, $inc: { sessionVersion: 1 } }, { runValidators: true });
  if (!result.matchedCount) throw Error("Password change failed");
  await recordSecurityEvent({ code: "password_changed", operation: "profile.password", actorId: `member:${id}` });
}
