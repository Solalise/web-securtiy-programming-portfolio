import type { GuestbookParams } from "@/lib/guestbook-validation";
export default function GuestbookFeedback({ params }: { params: GuestbookParams }) {
  return params.error ? <p role="alert" className="my-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{params.error === "rate" ? "요청이 너무 많습니다. 최대 15분 뒤 다시 시도해주세요." : "처리하지 못했습니다. 본문은 공백을 제외한 1~500자로 입력하고, 접근 권한을 확인해주세요."}</p> : params.saved ? <p role="status" className="my-5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">변경 내용을 반영했습니다.</p> : null;
}
