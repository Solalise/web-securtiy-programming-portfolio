import type { ReactNode } from "react";

import { requireAdmin } from "@/lib/require-admin";
import AdminShell from "@/components/AdminShell";
import "./admin.css";
import "./enhancements.css";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requireAdmin();

  return <AdminShell name={session.user.name || "관리자"}>{children}</AdminShell>;
}
