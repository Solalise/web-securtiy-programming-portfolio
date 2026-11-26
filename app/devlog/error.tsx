"use client";
export default function Error({ reset }: { reset: () => void }) { return <section className="py-16"><h1 className="text-2xl font-bold">개발 로그를 불러오지 못했습니다.</h1><p role="alert" className="my-6">입력 조건 또는 DB 연결 상태를 확인한 뒤 다시 시도해주세요.</p><button onClick={reset} className="a-button a-button-primary">다시 시도</button></section>; }
