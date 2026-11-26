"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { commentAction, loadCommentsAction, moderateCommentAction } from "@/actions/content-interactions";
import FormSubmitButton from "@/components/FormSubmitButton";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import type { ContentComment, InteractionTarget } from "@/lib/content-interactions";
const initial = { ok: false, message: "" };
function CommentForm({ type, id, operation = "create", entry, guest = false }: { type: "project" | "post"; id: string; operation?: string; entry?: ContentComment; guest?: boolean }) {
  const [state, action] = useActionState(commentAction, initial); const router = useRouter();
  useEffect(() => { if (state.ok) router.refresh(); }, [state, router]);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="type" value={type} /><input type="hidden" name="contentId" value={id} /><input type="hidden" name="operation" value={operation} />{entry ? <input type="hidden" name="commentId" value={entry.id} /> : null}{guest ? <label className="grid gap-2 text-sm">방문자 표시 이름<input name="authorName" required maxLength={80} className="rounded-lg border border-slate-300 bg-white p-3" /></label> : null}{operation !== "delete" ? <label className="grid gap-2 text-sm">댓글 본문<textarea name="content" required maxLength={1000} rows={3} defaultValue={entry?.content} className="rounded-lg border border-slate-300 bg-white p-3" /></label> : null}<div>{operation === "delete" ? <ConfirmSubmitButton className="a-button a-button-secondary" message="내 댓글을 삭제하시겠습니까?">내 댓글 삭제</ConfirmSubmitButton> : <FormSubmitButton>{operation === "create" ? "댓글 작성" : "본문 수정"}</FormSubmitButton>}</div>{state.message ? <p role={state.ok ? "status" : "alert"} className="text-sm text-slate-600">{state.message}</p> : null}</form>;
}
export function CommentEntry({ entry, target, admin = false }: { entry: ContentComment; target?: InteractionTarget; admin?: boolean }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm"><strong>{entry.authorName}</strong> · {entry.createdAt?.slice(0, 10)}{entry.edited ? " · 수정됨" : ""}{entry.status === "hidden" ? " · 숨김" : ""}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{entry.content}</p>{target ? <p className="mt-3 text-xs text-blue-700">{target.type === "post" ? "개발 로그" : "프로젝트"} · <a href={target.href}>{target.title}</a></p> : null}{!admin && entry.canManage && target ? <details className="mt-4"><summary className="cursor-pointer text-sm text-blue-700">내 댓글 관리</summary><CommentForm type={target.type} id={target.id} operation="update" entry={entry} /><CommentForm type={target.type} id={target.id} operation="delete" entry={entry} /></details> : null}{admin ? <ModerateForm entry={entry} /> : null}</article>;
}
function ModerateForm({ entry }: { entry: ContentComment }) {
  const [state, action] = useActionState(moderateCommentAction, initial);
  return <form action={action} className="mt-4 grid gap-3"><input type="hidden" name="commentId" value={entry.id} /><label className="text-sm">관리 작업 <select name="operation" className="rounded border border-slate-300 p-2" defaultValue={entry.status === "hidden" ? "visible" : "hidden"}><option value="hidden">숨기기</option><option value="visible">공개 복구</option><option value="delete">삭제</option></select></label><div><ConfirmSubmitButton message="선택한 댓글 관리 작업을 실행하시겠습니까?">관리 작업 적용</ConfirmSubmitButton></div>{state.message ? <p role={state.ok ? "status" : "alert"} className="text-sm">{state.message}</p> : null}</form>;
}
type CommentPage = { total: number; page: number; pages: number; signedIn: boolean; items: ContentComment[] };
export default function ContentComments({ type, id, initialPage, target }: { type: "project" | "post"; id: string; initialPage: CommentPage; target: InteractionTarget }) {
  const [data, setData] = useState(initialPage); const [message, setMessage] = useState(""); const [pending, start] = useTransition();
  const [previousPage, setPreviousPage] = useState(initialPage);
  if (previousPage !== initialPage) { setPreviousPage(initialPage); setData(initialPage); }
  const load = (page: number) => start(async () => { const result = await loadCommentsAction(type, id, String(page)); if (result.ok) { setData(result.data); setMessage(""); } else setMessage(result.message); });
  return <section id="comments" className="mt-12 border-t border-slate-200 pt-8"><h2 className="text-2xl font-bold">댓글 {data.total}</h2>{type === "project" || data.signedIn ? <CommentForm type={type} id={id} guest={!data.signedIn} /> : <p className="my-5 text-sm">블로그 댓글은 로그인 후 작성할 수 있습니다.</p>}<div className="mt-6 grid gap-4">{data.items.map(entry => <CommentEntry key={entry.id} entry={entry} target={target} />)}</div>{!data.items.length ? <p className="my-6 text-sm text-slate-500">아직 댓글이 없습니다.</p> : null}<nav aria-label="댓글 페이지" className="mt-6 flex items-center gap-4"><button type="button" disabled={pending || data.page <= 1} onClick={() => load(data.page - 1)} className="a-button a-button-secondary disabled:opacity-40">이전</button><span>{data.page} / {data.pages}</span><button type="button" disabled={pending || data.page >= data.pages} onClick={() => load(data.page + 1)} className="a-button a-button-secondary disabled:opacity-40">다음</button></nav>{message ? <p role="alert" className="mt-4 text-sm">{message}</p> : null}</section>;
}
