import { contentSummary } from "@/lib/content-interactions";
import { getBookmarkKeys } from "@/lib/bookmarks";
import { getPublicPosts } from "@/lib/posts";
import type { PostParams } from "@/lib/post-validation";
import type { Metadata } from "next";

import DevLogList from "@/components/DevLogList";
import { devLogPageContent } from "@/data/devlogs";

export const metadata: Metadata = {
  title: "개발 로그",
  description: "프로젝트를 개발하며 겪은 문제와 해결 과정, 새롭게 배운 내용을 기록합니다.",
};

export const dynamic = "force-dynamic";

export default async function DevLogPage({ searchParams }: { searchParams: Promise<PostParams> }) {
  const query = await searchParams;
  const data = await getPublicPosts(query);
  const keys = await getBookmarkKeys(data.items.map(post => ({ type: "post" as const, id: post.id })));
  const posts = await Promise.all(data.items.map(async post => ({ ...post, bookmarked: keys.includes(`post:${post.id}`), interactions: await contentSummary("post", post.id) })));
  return (
    <section className="py-16 sm:py-24">
      <p className="mb-3 text-sm font-semibold text-blue-600">{devLogPageContent.eyebrow}</p>
      <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
        {devLogPageContent.title}
      </h1>
      <p className="mt-5 max-w-2xl break-keep text-base leading-7 text-zinc-600 sm:text-lg sm:leading-8">
        {devLogPageContent.description[0]}
        <br className="hidden sm:block" /> {devLogPageContent.description[1]}
      </p>

      <div className="mt-10 sm:mt-12">
        <DevLogList devLogs={posts} query={query} total={data.total} page={data.page} pages={data.pages} />
      </div>
    </section>
  );
}
