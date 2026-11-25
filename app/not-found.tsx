import Link from "next/link";

export default function NotFound() {
  return <section className="py-24"><p className="text-sm font-semibold text-slate-500">404</p><h1 className="mt-3 text-3xl font-bold">페이지를 찾을 수 없습니다</h1><p className="mt-5 text-slate-600">주소가 변경되었거나 삭제된 기록입니다.</p><Link href="/projects" className="editor-button mt-8 inline-block">프로젝트 목록</Link></section>;
}
