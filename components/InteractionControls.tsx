"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { setLikeAction, recordViewAction } from "@/actions/content-interactions";
export default function InteractionControls({ type, id, summary, recordView = false, href }: { type: "project" | "post"; id: string; summary: { likes: number; liked: boolean; comments: number; views: number }; recordView?: boolean; href: string }) {
  const router = useRouter(); const [pending, start] = useTransition(); const liked = summary.liked; const count = summary.likes; const [live, setLive] = useState<{ id: string; views: number } | null>(null); const views = live?.id === id ? Math.max(summary.views, live.views) : summary.views; const [message, setMessage] = useState(""); const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!recordView) return;
    const record = () => { if (document.visibilityState !== "visible" || sent.current === `${type}:${id}`) return; sent.current = `${type}:${id}`; void recordViewAction(type, id).then(result => { if (result.ok && "views" in result && typeof result.views === "number") setLive({ id, views: result.views }); }); };
    record(); document.addEventListener("visibilitychange", record); return () => document.removeEventListener("visibilitychange", record);
  }, [type, id, recordView]);
  return <div className="my-4"><div className="flex flex-wrap items-center gap-4 text-sm"><button type="button" aria-label={liked ? "좋아요 취소" : "좋아요"} aria-busy={pending} aria-pressed={liked} disabled={pending} onClick={() => { if (pending) return; start(async () => { const result = await setLikeAction(type, id, liked ? "remove" : "add"); setMessage(result.message); if (result.ok && "count" in result) { router.refresh(); } }); }} className="interaction-like min-h-10 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-blue-700 disabled:opacity-50"><span aria-hidden="true">{liked ? "♥" : "♡"}</span><span>좋아요</span><span className="tabular-nums">{count}</span></button><Link href={`${href}#comments`} className="min-h-10 py-2 text-slate-600">댓글 {summary.comments}</Link><span className="text-slate-500">조회 {views}</span></div>{message ? <p role="status" className="mt-2 text-xs text-slate-600">{message}</p> : null}</div>;
}
