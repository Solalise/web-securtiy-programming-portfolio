import Link from "next/link";

export default function NotFound() {
  return <section className="status-panel"><p className="eyebrow">404 · PAGE NOT FOUND</p><h1 className="mt-3 text-3xl font-bold">페이지를 찾을 수 없습니다</h1><p>주소가 변경되었거나 접근할 수 없는 페이지입니다.</p><div><Link href="/" className="a-button a-button-primary">홈으로</Link><Link href="/projects" className="a-button a-button-secondary">프로젝트 목록</Link></div></section>;
}
