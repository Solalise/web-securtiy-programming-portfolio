"use client";
export default function Error({ reset }: { reset: () => void }) { return <section><h1>관리 데이터를 불러오지 못했습니다.</h1><p className="admin-message" role="alert">연결 상태와 접근 권한을 확인한 뒤 다시 시도해주세요.</p><button className="admin-button" onClick={reset}>다시 시도</button></section>; }
