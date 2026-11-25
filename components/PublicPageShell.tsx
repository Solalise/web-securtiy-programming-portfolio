"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
export default function PublicPageShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isPublic = !pathname.startsWith("/admin") && pathname !== "/login";
  return <main id="main-content" className={`mx-auto w-full max-w-7xl flex-1 px-5 sm:px-8 ${isPublic ? "a-site" : "bg-white"}`}>{children}</main>;
}
