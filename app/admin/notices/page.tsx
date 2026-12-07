import AdminBadge from "@/components/AdminBadge";
import Link from "next/link";
import { getAdminNotices } from "@/lib/admin-management";
import { deleteNoticeAction, saveNoticeAction } from "@/actions/admin-management";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import FormSubmitButton from "@/components/FormSubmitButton";
import { AdminFeedback, AdminPagination, AdminSearch } from "@/components/AdminListTools";
import type { AdminParams } from "@/lib/admin-query";
function NoticeForm({ notice }: { notice?: { id: string; title: string; content: string } }) { return <form action={saveNoticeAction} className="admin-form">{notice ? <input type="hidden" name="id" value={notice.id} /> : null}<label>제목<input name="title" required maxLength={160} defaultValue={notice?.title} /></label><label>본문<textarea name="content" required rows={8} maxLength={10000} defaultValue={notice?.content} /></label><FormSubmitButton>{notice ? "수정 저장" : "공지 등록"}</FormSubmitButton></form>; }
export default async function Notices({ searchParams }: { searchParams: Promise<AdminParams> }) {
  const params = await searchParams, data = await getAdminNotices(params);
  return <section><h1>공지사항 관리</h1><Link href="/notices" className="admin-button">공개 공지사항 보기 ↗</Link><AdminFeedback params={params} /><details className="admin-card"><summary>새 공지사항 등록</summary><NoticeForm /></details><form className="admin-filters"><AdminSearch q={data.q} /><button className="admin-button">제목 검색</button></form><ul className="admin-list">{data.items.map(item => <li key={item.id}><h2>{item.title}</h2><AdminBadge tone={item.isDefault ? "info" : "neutral"}>{item.isDefault ? "기본 안내" : "직접 등록"}</AdminBadge><p className="admin-muted">작성 {item.createdAt.slice(0, 10)} · 수정 {item.updatedAt.slice(0, 10)}</p><p className="my-4 whitespace-pre-wrap">{item.content}</p><details><summary>공지 수정</summary><NoticeForm notice={item} /></details><form action={deleteNoticeAction} className="mt-4"><input type="hidden" name="id" value={item.id} /><ConfirmSubmitButton message="이 공지사항을 삭제하시겠습니까?">삭제</ConfirmSubmitButton></form></li>)}</ul>{!data.items.length ? <p className="admin-message">조건에 맞는 공지사항이 없습니다.</p> : null}<AdminPagination path="/admin/notices" params={params} {...data} /></section>;
}
