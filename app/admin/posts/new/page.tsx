import { requireAdmin } from "@/lib/require-admin";
import PostForm from "@/components/PostForm";
export const metadata = { title: "개발 로그 등록" };
export default async function NewPost({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  return <section><h1>개발 로그 등록</h1><PostForm error={params.error} /></section>;
}
