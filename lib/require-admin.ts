import "server-only";

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import AdminUser from "@/models/AdminUser";

export async function requireAdmin() {
  const session = await auth();

  if (!session?.user || session.user.role !== "admin") {
    redirect("/login");
  }

  if (!/^[a-f0-9]{24}$/i.test(session.user.id ?? "")) redirect("/login");
  await connectDB();
  if (!(await AdminUser.exists({ _id: session.user.id, role: "admin" }))) redirect("/login");

  return session;
}
