import InteractionControls from "@/components/InteractionControls";
import BookmarkButton from "@/components/BookmarkButton";
import Link from "next/link";

import type { DevLog } from "@/types/devlog";

type DevLogCardProps = {
  devLog: DevLog & { category?: string };
};

export function formatDevLogDate(date: string): string {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);

  return `${year}. ${month}. ${day}.`;
}

export default function DevLogCard({ devLog }: DevLogCardProps) {
  return (
    <article className="devlog-card group">
      <time
        dateTime={devLog.createdAt}
        className="text-xs font-semibold text-zinc-400"
      >
        {formatDevLogDate(devLog.createdAt)}
      </time>

      {devLog.category ? <p className="mt-2 text-xs text-blue-600">{devLog.category}</p> : null}
      <h2 className="mt-3 text-xl font-bold tracking-tight text-zinc-950">
        <Link
          href={`/devlog/${devLog.id}`}
          className="break-keep transition-colors group-hover:text-blue-600 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {devLog.title}
        </Link>
      </h2>

      <p className="mt-3 flex-1 break-keep text-sm leading-6 text-zinc-600">
        {devLog.summary}
      </p>

      {devLog.interactions ? <InteractionControls type="post" id={devLog.id} summary={devLog.interactions} href={`/devlog/${devLog.id}`} /> : null}
      <BookmarkButton type="post" id={devLog.id} saved={devLog.bookmarked} />
      <ul className="mt-5 flex flex-wrap gap-2" aria-label="개발 로그 태그">
        {devLog.tags.map((tag) => (
          <li
            key={tag}
            className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
          >
            {tag}
          </li>
        ))}
      </ul>

      <Link
        href={`/devlog/${devLog.id}`}
        className="mt-6 w-fit text-sm font-semibold text-zinc-700 transition-colors group-hover:text-blue-600 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        자세히 보기 <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}
