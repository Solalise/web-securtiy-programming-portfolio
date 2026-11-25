"use client";
import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="py-24"><h1 className="text-3xl font-bold">페이지를 불러오지 못했습니다</h1><p className="mt-5 text-slate-600">잠시 후 다시 시도해 주세요. 입력한 내용은 저장되지 않았을 수 있습니다.</p><div className="mt-8 flex gap-4"><button onClick={reset} className="editor-button">다시 시도</button><Link href="/" className="editor-button">홈으로</Link></div></section>;
}
