"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { bookmarkAction } from "@/actions/bookmarks";
export default function BookmarkButton({ type, id, saved = false }: { type: "project" | "post"; id: string; saved?: boolean }) {
  const [state, action] = useActionState(bookmarkAction, { ok: false, message: "" });
  return <form action={action} className="my-3"><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="operation" value={saved ? "remove" : "add"} /><Submit saved={saved} />{state.message ? <p role={state.ok ? "status" : "alert"} className="mt-2 text-xs text-slate-600">{state.message}</p> : null}</form>;
}
function Submit({ saved }: { saved: boolean }) { const { pending } = useFormStatus(); return <button type="submit" disabled={pending} aria-pressed={saved} aria-busy={pending} className="min-h-10 rounded-lg border border-blue-200 bg-white px-3 text-sm font-semibold text-blue-700 disabled:opacity-50">{pending ? "처리 중…" : saved ? "북마크 삭제" : "북마크 저장"}</button>; }
