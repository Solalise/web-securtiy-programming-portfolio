"use client";

import { useState } from "react";
import { securityStatuses, type CaseStudy } from "@/types/case-study";

const groups = {
  developmentSteps: { label: "개발 과정", fields: { title: "단계 제목", description: "설명", image: "이미지 URL", link: "관련 링크" } },
  problemRecords: { label: "문제 해결 기록", fields: { title: "기록 제목", situation: "문제 상황", cause: "발생 원인", solution: "해결 과정", result: "최종 결과", learned: "배운 점", before: "수정 전", after: "수정 후", image: "이미지 URL", link: "참고 링크" } },
  securityChecks: { label: "보안 점검 리포트", fields: { title: "점검 항목명", purpose: "점검 목적", defense: "방어 방법", method: "검증 방법", result: "검증 결과", evidence: "설명 및 증빙 기록", link: "증빙 링크", status: "검증 상태" } },
};

export default function CaseStudyEditor({ initial }: { initial: Partial<CaseStudy> }) {
  const [data, setData] = useState<Record<string, Record<string, string>[]>>({
    developmentSteps: initial.developmentSteps ?? [], problemRecords: initial.problemRecords ?? [], securityChecks: initial.securityChecks ?? [],
  });
  function update(group: string, index: number, field: string, value: string) {
    setData(previous => ({ ...previous, [group]: previous[group].map((row, i) => i === index ? { ...row, [field]: value } : row) }));
  }
  function move(group: string, index: number, direction: number) {
    setData(previous => { const rows = [...previous[group]]; [rows[index], rows[index + direction]] = [rows[index + direction], rows[index]]; return { ...previous, [group]: rows }; });
  }
  return <fieldset className="space-y-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
    <legend className="px-2 text-lg font-bold">케이스 스터디</legend>
    <p className="text-sm leading-7 text-slate-600">실제 기록만 추가하세요. 각 목록은 최대 30개이며, 위·아래 버튼으로 순서를 바꿀 수 있습니다. 검증 완료에는 검증 방법·결과·증빙 기록이 필요합니다.</p>
    <input type="hidden" name="caseStudy" value={JSON.stringify(data)} />
    {Object.entries(groups).map(([group, config]) => <section key={group} className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">{config.label}</h2>
      {!data[group].length && <p className="text-sm text-slate-500">등록된 기록이 없습니다.</p>}
      {data[group].map((row, index) => <div key={`${group}-${index}`} className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center gap-3"><span className="mr-auto text-sm font-semibold">{row.title || "새 기록"}</span>
          <button type="button" disabled={index === 0} onClick={() => move(group, index, -1)} aria-label={`${config.label} ${index + 1} 위로 이동`} className="editor-button">위로</button>
          <button type="button" disabled={index === data[group].length - 1} onClick={() => move(group, index, 1)} aria-label={`${config.label} ${index + 1} 아래로 이동`} className="editor-button">아래로</button>
          <button type="button" onClick={() => setData(previous => ({ ...previous, [group]: previous[group].filter((_, i) => i !== index) }))} className="editor-button text-red-700">삭제</button>
        </div>
        {Object.entries(config.fields).map(([field, label]) => <label key={field} className="block text-sm font-semibold text-slate-700">{label}
          {field === "status" ? <select value={row.status ?? "pending"} onChange={event => update(group, index, field, event.target.value)} className="editor-input">{Object.entries(securityStatuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
            : <textarea value={row[field] ?? ""} onChange={event => update(group, index, field, event.target.value)} required={field === "title" || (row.status === "verified" && ["method", "result", "evidence"].includes(field))} rows={["title", "link", "image"].includes(field) ? 1 : 3} maxLength={field === "title" ? 160 : ["link", "image"].includes(field) ? 2000 : 6000} className="editor-input" />}
        </label>)}
      </div>)}
      <button type="button" disabled={data[group].length >= 30} onClick={() => setData(previous => ({ ...previous, [group]: [...previous[group], Object.fromEntries(Object.keys(config.fields).map(field => [field, field === "status" ? "pending" : ""]))] }))} className="editor-button">{config.label} 추가</button>
    </section>)}
  </fieldset>;
}
