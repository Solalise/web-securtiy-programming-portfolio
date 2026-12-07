import AdminFormSection from "@/components/AdminFormSection";
import { getSiteContent } from "@/lib/portfolio-content";
import { requireAdmin } from "@/lib/require-admin";
import { AboutEdit, ProfileEdit } from "@/components/PortfolioEditors";
import { updateHeroAction, updateSiteLinksAction } from "@/actions/portfolio-content";
import { AdminFeedback } from "@/components/AdminListTools";
import FormSubmitButton from "@/components/FormSubmitButton";
import type { AdminParams } from "@/lib/admin-query";
export default async function Content({ searchParams }: { searchParams: Promise<AdminParams> }) {
  await requireAdmin();
  const content = await getSiteContent(), params = await searchParams;
  const labels = { eyebrow: "상단 문구", titleBefore: "제목 앞부분", titleAccent: "강조 제목", titleAfter: "제목 뒷부분", description: "소개 문구" };
  return <section><h1>프로필 · 사이트 콘텐츠</h1><p>공개 페이지와 같은 데이터와 편집 기능을 사용합니다.</p><AdminFeedback params={params} /><ProfileEdit content={content.about} returnTo="/admin/content" /><AboutEdit content={content.about} returnTo="/admin/content" /><AdminFormSection title="메인 Hero 문구"><form action={updateHeroAction} className="admin-form"><input type="hidden" name="returnTo" value="/admin/content" />{Object.entries(content.hero).map(([key, value]) => <label key={key}>{labels[key as keyof typeof labels]}<textarea name={key} required maxLength={key === "description" ? 800 : 100} defaultValue={value} rows={key === "description" ? 4 : 1} /></label>)}<FormSubmitButton>Hero 저장</FormSubmitButton></form></AdminFormSection><AdminFormSection title="외부 링크 · 연락처"><form action={updateSiteLinksAction} className="admin-form"><label>GitHub URL<input type="url" name="github" required maxLength={500} defaultValue={content.links?.github} /></label><label>블로그 URL<input type="url" name="blog" required maxLength={500} defaultValue={content.links?.blog} /></label><label>공개 연락 이메일 (선택)<input type="email" name="email" maxLength={254} defaultValue={content.links?.email} /></label><p className="admin-muted">저장한 주소와 이메일은 공개 사이트에 표시됩니다.</p><FormSubmitButton>링크 · 연락처 저장</FormSubmitButton></form></AdminFormSection></section>;
}
