"use client";
import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="status-panel" role="alert"><p className="eyebrow">PLEASE TRY AGAIN</p><h1 className="text-3xl font-bold">페이지를 불러오지 못했습니다</h1><p>잠시 후 다시 시도해 주세요. 입력한 내용은 저장되지 않았을 수 있습니다.</p><div><button onClick={reset} className="a-button a-button-primary">다시 시도</button><Link href="/" className="a-button a-button-secondary">홈으로</Link></div></section>;
}
