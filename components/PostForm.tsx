"use client";
import { useState } from "react";
import Link from "next/link";
import { createPostAction, updatePostAction } from "@/actions/posts";
import FormSubmitButton from "@/components/FormSubmitButton";
import PostBody from "@/components/PostBody";
import { postCategories } from "@/lib/post-validation";
import type { BlogPost } from "@/types/devlog";

export default function PostForm({ post, error }: { post?: BlogPost; error?: string }) {
  const [body, setBody] = useState(post?.body || "");
  const [preview, setPreview] = useState(false);
  return <form action={post ? updatePostAction : createPostAction} className="admin-form admin-card">
    {post ? <input type="hidden" name="id" value={post.id} /> : null}
    {error ? <p role="alert" className="admin-message">{error === "duplicate" ? "이미 사용 중이거나 예약된 주소입니다. 다른 slug를 입력해주세요." : "저장하지 못했습니다. 입력 형식·길이·링크와 접근 권한을 확인해주세요."}</p> : null}
    <label>Slug · 고정 주소<input name="slug" required readOnly={Boolean(post)} defaultValue={post?.slug} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="my-development-note" /></label><p className="admin-muted">주소와 참조 관계 보존을 위해 등록 후 slug는 변경하지 않습니다.</p>
    <label>제목<input name="title" required maxLength={160} defaultValue={post?.title} /></label>
    <label>요약<textarea name="summary" required maxLength={600} rows={3} defaultValue={post?.summary} /></label>
    <label>카테고리<select name="category" defaultValue={post?.category || "미분류"}>{postCategories.map(category => <option key={category}>{category}</option>)}</select></label>
    <label>기술 태그 · 쉼표로 구분<input name="tags" maxLength={1000} defaultValue={post?.tags.join(", ")} /></label><p className="admin-muted">태그당 40자, 최대 20개</p>
    <label>대표 이미지 URL 또는 /images/… 경로 (선택)<input name="image" maxLength={2000} defaultValue={post?.image || ""} /></label>
    <label>공개 상태<select name="status" defaultValue={post?.status || "draft"}><option value="draft">임시 저장 · 비공개</option><option value="published">공개</option></select></label>
    <label>본문<textarea name="body" required rows={22} maxLength={60000} value={body} onChange={event => setBody(event.target.value)} /></label>
    <p className="admin-muted">## 제목, 1. 순서 목록, ```언어명으로 시작하고 ```로 끝나는 코드 블록을 지원합니다. HTML·링크·이미지 문법은 실행 없이 텍스트로 표시됩니다.</p>
    <button type="button" className="admin-button" aria-expanded={preview} aria-controls="post-preview" onClick={() => setPreview(!preview)}>{preview ? "미리보기 닫기" : "본문 미리보기"}</button>
    {preview ? <section id="post-preview" className="admin-card" aria-label="본문 미리보기"><PostBody body={body} /></section> : null}
    <div className="admin-row"><FormSubmitButton>{post ? "변경 내용 저장" : "게시글 저장"}</FormSubmitButton><Link href="/admin/posts" className="admin-button">목록으로</Link></div>
  </form>;
}
