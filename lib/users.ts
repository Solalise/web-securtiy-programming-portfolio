import "server-only";
import { hash } from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import AdminUser from "@/models/AdminUser";
import User from "@/models/User";
import { isDuplicateKey, isEmail, isNickname, isSignupPassword, normalizeEmail } from "@/lib/auth-validation";

export class EmailUnavailableError extends Error {}

export async function getMemberByEmail(email: string) {
  await connectDB();
  return User.findOne({ email: normalizeEmail(email), role: "user", active: true }).select("+passwordHash +sessionVersion").lean().exec();
}

export async function registerMember(input: { name: string; email: string; password: string }): Promise<void> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email) || typeof input.name !== "string" || !isNickname(input.name) || !isSignupPassword(input.password)) throw new Error("Invalid registration input.");
  await connectDB();
  // Unique index is established before accepting writes. Concurrent registrations
  // are finally arbitrated by MongoDB, never by the pre-check alone.
  await User.init();
  const [admin, member] = await Promise.all([AdminUser.exists({ email }), User.exists({ email })]);
  if (admin || member) throw new EmailUnavailableError();
  const passwordHash = await hash(input.password, 12);
  try {
    await User.create({ name: input.name, email, passwordHash, role: "user", active: true });
  } catch (error: unknown) {
    if (isDuplicateKey(error)) throw new EmailUnavailableError();
    throw error;
  }
}
