import Link from "next/link";
import { selectCompactAboutTimeline, type AboutTimelineItem } from "@/lib/about-presentation";

export default function AboutGrowthTimeline({ items }: { items: AboutTimelineItem[] }) {
  const records = selectCompactAboutTimeline(items);
  const years = [...new Set(records.map(item => item.date.slice(0, 4)))];
  return <div className="about-compact-journey">{records.length ? years.map(year => <section id={`about-year-${year}`} className="about-compact-year" key={year}><h3>{year}</h3><ol>{records.filter(item => item.date.startsWith(year)).map(item => <li key={item.key}><time dateTime={item.dateTime}>{item.dateSource ? `${item.dateSource} · ` : ""}{item.displayDate}</time><h4>{item.href ? <Link href={item.href}>{item.title}</Link> : item.title}</h4></li>)}</ol></section>) : <p className="about-empty">아직 등록된 성장 기록이 없습니다.</p>}<Link href="/experiences" className="text-link about-full-records">활동·실습 전체 기록 보기</Link></div>;
}
