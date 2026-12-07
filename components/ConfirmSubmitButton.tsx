"use client";
import { useFormStatus } from "react-dom";
export default function ConfirmSubmitButton({ children, message = "변경하시겠습니까?", className = "admin-button" }: { children: React.ReactNode; message?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} onClick={event => { if (!window.confirm(message)) event.preventDefault(); }} className={`${className}${typeof children === "string" && children.includes("삭제") ? " admin-button-danger" : ""}`} aria-disabled={pending}>{pending ? "처리 중…" : children}</button>;
}
