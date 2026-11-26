"use client";
export default function Error({ reset }: { reset: () => void }) { return <section className="py-16"><h1 className="text-2xl font-bold text-slate-950">방명록을 불러오지 못했습니다.</h1><p role="alert" className="my-6 text-slate-600">페이지 번호나 연결 상태를 확인하고 다시 시도해주세요.</p><button className="a-button a-button-primary" onClick={reset}>다시 시도</button></section>; }
