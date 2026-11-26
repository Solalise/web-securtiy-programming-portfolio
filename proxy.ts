import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { parseAccountIdentity } from "@/lib/account-identity";
import { getAuthSecret } from "@/lib/server-env";
import { recordSecurityEvent } from "@/lib/security-events";
import { getAuditFingerprint } from "@/lib/request-identity";

// Node.js Proxy performs only an early JWT gate. Layouts/actions recheck DB state.
export async function proxy(request: NextRequest) {
  try {
    const token = await getToken({ req: request, secret: getAuthSecret(), secureCookie: request.nextUrl.protocol === "https:" });
    const identity = parseAccountIdentity(token);
    if (request.nextUrl.pathname === "/mypage" || request.nextUrl.pathname.startsWith("/mypage/")) {
      return identity ? NextResponse.next() : NextResponse.redirect(new URL("/login", request.url));
    }
    if (identity?.type === "admin") return NextResponse.next();
    await recordSecurityEvent({ code: "admin_denied", operation: "admin.route", fingerprint: getAuditFingerprint(request.headers) });
    return NextResponse.redirect(new URL(identity ? "/" : "/login", request.url));
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = { matcher: ["/admin/:path*", "/mypage/:path*"] };
