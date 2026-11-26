import Link from "next/link";
import { getAdminPosts } from "@/lib/posts";
import { postCategories, type PostParams } from "@/lib/post-validation";
import { deletePostAction, changePostStatusAction } from "@/actions/posts";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import { AdminFeedback, AdminPagination, AdminSearch } from "@/components/AdminListTools";
export const metadata = { title: "개발 로그 관리" };
export default async function Posts({ searchParams }: { searchParams: Promise<PostParams> }) {
  const params = await searchParams;
  const data = await getAdminPosts(params);
  return <section><h1>개발 로그 관리</h1><Link href="/admin/posts/new" className="admin-button">새 게시글 등록</Link><AdminFeedback params={params} />
    <form className="admin-filters"><AdminSearch q={data.q} /><label>카테고리<select name="category" defaultValue={data.category}><option value="">전체</option>{postCategories.map(category => <option key={category}>{category}</option>)}</select></label><label>상태<select name="status" defaultValue={data.status}><option value="">전체</option><option value="published">공개</option><option value="draft">임시 저장 · 비공개</option></select></label><button className="admin-button">제목 검색 · 필터</button></form>
    <ul className="admin-list">{data.items.map(post => <li key={post.id}><div className="admin-row"><div><strong>{post.title}</strong><p className="admin-muted">{post.category} · {post.status === "published" ? "공개" : "임시 저장"} · 작성 {post.createdAt.slice(0, 10)} · 수정 {post.updatedAt.slice(0, 10)}</p><p className="admin-muted">{post.id}</p></div><div className="flex flex-wrap gap-2"><Link href={`/admin/posts/${post.id}/edit`} className="admin-button">수정 · 미리보기</Link>{post.status === "published" ? <Link href={`/devlog/${post.id}`} className="admin-button">공개 글 보기</Link> : null}<form action={changePostStatusAction}><input type="hidden" name="id" value={post.id} /><input type="hidden" name="status" value={post.status === "published" ? "draft" : "published"} /><ConfirmSubmitButton message="게시글 공개 상태를 변경하시겠습니까?">{post.status === "published" ? "비공개로 변경" : "공개"}</ConfirmSubmitButton></form><form action={deletePostAction}><input type="hidden" name="id" value={post.id} /><ConfirmSubmitButton message="이 게시글을 삭제하시겠습니까? 공개 목록에서 제거되며 삭제 표시가 DB에 유지됩니다.">삭제</ConfirmSubmitButton></form></div></div></li>)}</ul>
    {!data.items.length ? <p className="admin-message">조건에 맞는 게시글이 없습니다.</p> : null}<AdminPagination path="/admin/posts" params={params} {...data} />
  </section>;
}
