import { compare } from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { getAdminByEmail } from "@/lib/admin-users";
import { consumeLoginAttempt } from "@/lib/login-rate-limit";
import { getAuthSecret } from "@/lib/server-env";
import { getMemberByEmail } from "@/lib/users";
import { isEmail, normalizeEmail, safeAuthRedirect } from "@/lib/auth-validation";
import { parseAccountIdentity } from "@/lib/account-identity";
import { currentMemberSession } from "@/lib/member-session";
import { recordSecurityEvent } from "@/lib/security-events";
import { getAuditFingerprint } from "@/lib/request-identity";

export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  secret: getAuthSecret(),
  logger: {
    error(error) {
      // Keep credentials, tokens and database connection strings out of logs.
      if (process.env.NODE_ENV === "development") {
        const type = "type" in error ? String(error.type) : error.name;
        const details = error.cause;
        const cause = details && typeof details === "object" && "err" in details
          ? details.err
          : undefined;
        const causeName = cause instanceof Error ? cause.name : "unknown";
        console.error(`Authentication request failed. type=${type}; cause=${causeName}`);
        return;
      }
      console.error("Authentication request failed.");
    },
  },
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "이메일", type: "email" },
        password: { label: "비밀번호", type: "password" },
      },
      async authorize(credentials, request) {
        const email = normalizeEmail(credentials.email);
        const password =
          typeof credentials.password === "string" ? credentials.password : "";

        // Legacy admins may have shorter passwords; keep their existing login policy.
        if (!isEmail(email) || !password || password.length > 256) {
          await recordSecurityEvent({ code: "login_failure", operation: "auth.login", fingerprint: getAuditFingerprint(request.headers) });
          return null;
        }

        if (!(await consumeLoginAttempt(email, request))) return null;
        const admin = await getAdminByEmail(email);
        // Admin emails are reserved. Do not fall through to a member account
        // with the same email, even if an external provisioning race created one.
        if (admin) {
          if (admin.role !== "admin" || !(await compare(password, admin.passwordHash))) { await recordSecurityEvent({ code: "login_failure", operation: "auth.login", fingerprint: getAuditFingerprint(request.headers) }); return null; }
          await recordSecurityEvent({ code: "login_success", operation: "auth.login", actorId: admin._id.toString(), fingerprint: getAuditFingerprint(request.headers) });
          return { id: admin._id.toString(), email: admin.email, name: admin.name, role: "admin", accountType: "admin" };
        }
        if (Buffer.byteLength(password, "utf8") > 72) { await recordSecurityEvent({ code: "login_failure", operation: "auth.login", fingerprint: getAuditFingerprint(request.headers) }); return null; }
        const member = await getMemberByEmail(email);
        if (!member || member.role !== "user" || !member.active || !(await compare(password, member.passwordHash))) { await recordSecurityEvent({ code: "login_failure", operation: "auth.login", fingerprint: getAuditFingerprint(request.headers) }); return null; }
        await recordSecurityEvent({ code: "login_success", operation: "auth.login", actorId: `member:${member._id.toString()}`, fingerprint: getAuditFingerprint(request.headers) });
        return { id: `member:${member._id.toString()}`, email: member.email, name: member.name, role: "user", accountType: "member", sessionVersion: member.sessionVersion ?? 0 };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user && typeof user.id === "string" && parseAccountIdentity(user)) {
        token.id = user.id;
        token.role = user.role;
        token.accountType = user.accountType;
        if (user.accountType === "member") token.sessionVersion = user.sessionVersion ?? 0;
      }

      return token;
    },
    async session({ session, token }) {
      const identity = parseAccountIdentity(token);
      if (identity?.type === "member") {
        const profile = await currentMemberSession(identity.databaseId, token.sessionVersion);
        if (!profile) { session.user.id = ""; return session; }
        if (profile.name) session.user.name = profile.name;
        if (profile.email) session.user.email = profile.email;
      }
      if (
        session.user &&
        parseAccountIdentity(token)
      ) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.accountType = token.accountType;
      } else if (session.user) {
        // Do not expose a malformed token as an authenticated application user.
        session.user.id = "";
      }

      return session;
    },
    redirect({ url, baseUrl }) { return safeAuthRedirect(url, baseUrl); },
  },
}));
