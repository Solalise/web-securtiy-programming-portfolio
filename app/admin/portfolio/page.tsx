import { getPortfolioItems } from "@/lib/portfolio-content";
import { requireAdmin } from "@/lib/require-admin";
import { ItemCollection } from "@/components/PortfolioEditors";
import { AdminFeedback } from "@/components/AdminListTools";
import type { AdminParams } from "@/lib/admin-query";
export default async function Portfolio({ searchParams }: { searchParams: Promise<AdminParams> }) {
  await requireAdmin();
  const kinds = ["goal", "roadmap", "award", "certification"] as const;
  const titles = ["연간 목표", "학습 로드맵", "수상 경력", "자격증"];
  const items = await Promise.all(kinds.map(getPortfolioItems));
  return <section><h1>목표 · 수상 · 자격증</h1><AdminFeedback params={await searchParams} /><div className="admin-grid">{kinds.map((kind, i) => <ItemCollection key={kind} title={titles[i]} empty="등록된 항목이 없습니다." kind={kind} items={items[i]} isAdmin returnTo="/admin/portfolio" />)}</div></section>;
}
