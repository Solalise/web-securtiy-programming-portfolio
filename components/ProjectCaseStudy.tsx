import Image from "next/image";
import type { Project } from "@/types/project";
import { securityStatuses } from "@/types/case-study";
import { isSafeUrl } from "@/lib/case-study";

const statusStyle = { pending: "bg-amber-50 text-amber-800", verified: "bg-emerald-50 text-emerald-800", "not-applicable": "bg-slate-100 text-slate-600", issue: "bg-red-50 text-red-800" };

export default function ProjectCaseStudy({ project }: { project: Project }) {
  if (!project.developmentSteps?.length && !project.problemRecords?.length && !project.securityChecks?.length) return null;
  return <div className="case-study a-case-study">
    {!!project.developmentSteps?.length && <section id="process" className="scroll-mt-24"><Heading eyebrow="DEVELOPMENT PROCESS" title="개발 과정" /><p className="mt-3 text-base leading-7 text-slate-600">어떤 순서로 기능을 만들고 수정했는지 정리했습니다.</p>
      {project.developmentSteps?.length ? <ol className="ml-3 mt-7 border-l border-slate-300">{project.developmentSteps.map((step, index) => <li key={index} className="relative pb-8 pl-8 last:pb-0"><span aria-hidden="true" className="absolute -left-1.5 top-2 size-3 rounded-full bg-slate-600 ring-4 ring-white" /><h3 className="text-xl font-bold text-slate-900">{step.title}</h3><Text value={step.description} /><Evidence image={step.image} link={step.link} title={step.title} /></li>)}</ol> : <Empty text="개발 과정이 아직 등록되지 않았습니다." />}
    </section>}
    {!!project.problemRecords?.length && <section id="solutions" className="scroll-mt-24"><Heading eyebrow="PROBLEM SOLVING" title="문제 해결 기록" /><p className="mt-3 text-base leading-7 text-slate-600">개발하면서 겪었던 문제와 해결 과정을 기록했습니다.</p>
      {project.problemRecords?.length ? <div className="mt-7 space-y-5">{project.problemRecords.map((record, index) => <article key={index} className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"><h3 className="text-xl font-bold">{record.title}</h3><Fields entries={[["문제 상황", record.situation], ["발생 원인", record.cause], ["해결 과정", record.solution], ["최종 결과", record.result], ["배운 점", record.learned]]} />{(record.before || record.after) && <div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-slate-100 p-5"><h4 className="font-semibold">수정 전</h4><Text value={record.before} /></div><div className="rounded-xl border border-slate-300 bg-slate-50 p-5"><h4 className="font-semibold">수정 후</h4><Text value={record.after} /></div></div>}<Evidence image={record.image} link={record.link} title={record.title} /></article>)}</div> : <Empty text="구조화된 문제 해결 기록이 아직 없습니다. 기존 트러블슈팅은 아래에서 확인할 수 있습니다." />}
    </section>}
    {!!project.securityChecks?.length && <section id="security" className="scroll-mt-24"><Heading eyebrow="SECURITY REVIEW" title="보안 검증 리포트" /><p className="mt-3 text-sm leading-7 text-slate-600">직접 확인한 보안 항목과 검증 결과를 정리했습니다. 자동 진단이나 보안 인증을 의미하지 않습니다.</p>
      {project.securityChecks?.length ? <div className="mt-7 space-y-4">{project.securityChecks.map((check, index) => <article key={index} className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold">{check.title}</h3><span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusStyle[check.status]}`}>{securityStatuses[check.status]}</span></div><Fields entries={[["점검 목적", check.purpose], ["방어 방법", check.defense], ["검증 방법", check.method], ["검증 결과", check.result], ["설명 및 증빙", check.evidence]]} /><Evidence link={check.link} title={check.title} /></article>)}</div> : <Empty text="보안 점검 기록이 아직 없습니다. 검증된 항목으로 처리되지 않습니다." />}
    </section>}
  </div>;
}
function Heading({ eyebrow, title }: { eyebrow: string; title: string }) { return <><p className="text-sm font-semibold tracking-widest text-slate-500">{eyebrow}</p><h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{title}</h2></>; }
function Text({ value }: { value?: string }) { return value ? <p className="mt-2 whitespace-pre-wrap break-words text-base leading-8 text-slate-600">{value}</p> : null; }
function Fields({ entries }: { entries: string[][] }) { return <dl className="mt-5 grid gap-5 sm:grid-cols-2">{entries.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-sm font-semibold text-slate-800">{label}</dt><dd><Text value={value} /></dd></div>)}</dl>; }
function Empty({ text }: { text: string }) { return <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm leading-7 text-slate-600">{text}</p>; }
function Evidence({ image, link, title }: { image?: string; link?: string; title: string }) { return <>{image && isSafeUrl(image, true) ? <a href={image} target="_blank" rel="noreferrer" className="mt-5 block"><Image unoptimized width={1200} height={800} src={image} alt={`${title} 관련 자료`} loading="lazy" className="max-h-96 max-w-full rounded-lg border border-slate-200 object-contain" /></a> : null}{link && isSafeUrl(link) ? <a href={link} target="_blank" rel="noreferrer" className="mt-4 inline-block break-all text-sm font-semibold text-slate-700 underline underline-offset-4">관련 자료 보기</a> : null}</>; }
