"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
export default function PublicPageShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = !pathname.startsWith("/admin");
  return <main id="main-content" className={`page-main ${isPublic ? "a-site" : "admin-main"} ${pathname === "/" ? "home-main" : ""}`}>{children}</main>;
}
