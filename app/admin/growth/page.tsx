import { getAdminGrowthEvents } from "@/lib/growth";
import { getAdminProjects } from "@/lib/projects";
import { getAdminExperiences } from "@/lib/experiences";
import GrowthAdmin from "@/components/GrowthAdmin";
import { AdminFeedback } from "@/components/AdminListTools";
import type { AdminParams } from "@/lib/admin-query";
export default async function Growth({ searchParams }: { searchParams: Promise<AdminParams> }) {
  const [events, projects, experiences] = await Promise.all([getAdminGrowthEvents(), getAdminProjects(), getAdminExperiences()]);
  return <section><h1>성장 기록 관리</h1><AdminFeedback params={await searchParams} /><GrowthAdmin {...{ events, projects, experiences }} returnTo="/admin/growth" /></section>;
}
