"use client";
export default function Error({ reset }: { reset: () => void }) { return <section className="py-12"><h1 className="text-2xl font-bold">내 활동을 불러오지 못했습니다.</h1><p role="alert" className="my-5">계정 상태·입력 조건·연결 상태를 확인한 뒤 다시 시도해주세요.</p><button className="a-button a-button-primary" onClick={reset}>다시 시도</button></section>; }
