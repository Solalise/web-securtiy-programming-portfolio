import "server-only";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { isObjectId } from "@/lib/input-validation";
import { recordSecurityEvent, securityFingerprint } from "@/lib/security-events";
export function memberVersionFilter(value: unknown) {
  const version = value === undefined ? 0 : value;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0) throw Error("Invalid session version");
  return version === 0 ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] } : { sessionVersion: version };
}
export async function currentMemberSession(id: string, version: unknown) {
  if (!isObjectId(id)) return null;
  const filter = memberVersionFilter(version);
  await connectDB();
  const profile = await User.findOne({ _id: id, role: "user", active: true, ...filter }).select({ name: 1, email: 1 }).lean().exec();
  if (!profile) {
    const state = await User.findOne({ _id: id }).select({ role: 1, active: 1, sessionVersion: 1 }).lean().exec();
    const code = state?.role === "user" && state.active === false ? "account_inactive" : state?.role === "user" && state.active === true && (state.sessionVersion ?? 0) !== (version ?? 0) ? "session_invalid" : "account_unavailable";
    await recordSecurityEvent({ code, operation: "auth.session", fingerprint: securityFingerprint(`member:${id}`) });
  }
  return profile;
}
