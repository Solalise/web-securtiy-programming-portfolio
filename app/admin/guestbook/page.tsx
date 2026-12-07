import AdminBadge from "@/components/AdminBadge";
import Link from "next/link";
import { getAdminGuestbook } from "@/lib/guestbook";
import { changeGuestbookVisibilityAction, deleteAdminGuestbookAction, saveGuestbookReplyAction, deleteGuestbookReplyAction } from "@/actions/guestbook";
import { AdminPagination, AdminSearch } from "@/components/AdminListTools";
import GuestbookFeedback from "@/components/GuestbookFeedback";
import GuestbookEntryCard from "@/components/GuestbookEntryCard";
import FormSubmitButton from "@/components/FormSubmitButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import type { GuestbookParams } from "@/lib/guestbook-validation";

export const metadata = { title: "방명록 관리" };
export default async function AdminGuestbook({ searchParams }: { searchParams: Promise<GuestbookParams> }) {
  const params = await searchParams, data = await getAdminGuestbook(params);
  return <section><h1>방명록 관리</h1><Link href="/guestbook" className="admin-button">공개 방명록 보기</Link><GuestbookFeedback params={params} /><form className="admin-filters"><AdminSearch q={data.q} /><label>공개 상태<select name="status" defaultValue={data.status}><option value="">전체</option><option value="visible">공개</option><option value="hidden">숨김</option></select></label><label>답글 여부<select name="reply" defaultValue={data.reply}><option value="">전체</option><option value="yes">답글 있음</option><option value="no">답글 없음</option></select></label><button className="admin-button">작성자 · 본문 검색</button></form><p className="admin-muted">타인이 작성한 원문은 수정할 수 없습니다.</p>
    <ul className="mt-5 grid gap-6">{data.items.map(entry => <li key={entry.id} className="admin-card"><div className="mb-4 flex flex-wrap gap-2"><AdminBadge tone={entry.status === "hidden" ? "neutral" : "success"}>{entry.status === "hidden" ? "숨김" : "공개"}</AdminBadge><AdminBadge tone={entry.isExample ? "info" : "neutral"}>{entry.isExample ? "발표용 데이터" : "실제 작성 글"}</AdminBadge></div><GuestbookEntryCard entry={entry} /><div className="admin-row mt-4"><form action={changeGuestbookVisibilityAction}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="status" value={entry.status === "visible" ? "hidden" : "visible"} /><ConfirmSubmitButton message="방명록의 공개 상태를 변경하시겠습니까?">{entry.status === "visible" ? "숨기기" : "공개 복구"}</ConfirmSubmitButton></form><form action={deleteAdminGuestbookAction}><input type="hidden" name="id" value={entry.id} /><ConfirmSubmitButton message="이 방명록과 답글을 삭제하시겠습니까?">방명록 삭제</ConfirmSubmitButton></form></div><form action={saveGuestbookReplyAction} className="admin-form mt-6"><input type="hidden" name="id" value={entry.id} /><label>관리자 답글<textarea name="reply" required minLength={1} maxLength={500} rows={4} defaultValue={entry.reply} /></label><div><FormSubmitButton>{entry.reply ? "답글 수정" : "답글 등록"}</FormSubmitButton></div></form>{entry.reply ? <form action={deleteGuestbookReplyAction} className="mt-3"><input type="hidden" name="id" value={entry.id} /><ConfirmSubmitButton message="관리자 답글을 삭제하시겠습니까?">답글 삭제</ConfirmSubmitButton></form> : null}</li>)}</ul>{!data.items.length ? <p className="admin-message">조건에 맞는 방명록이 없습니다.</p> : null}<AdminPagination path="/admin/guestbook" params={params} {...data} />
  </section>;
}
