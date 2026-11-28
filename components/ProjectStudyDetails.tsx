import type { Project } from "@/types/project";
import type { ProjectStudy, StudyFeature } from "@/types/project-study";

export function StudyFeatures({ project, study }: { project: Project; study?: ProjectStudy }) {
  const features: StudyFeature[] = study?.features ?? project.features.map(value => {
    const colon = value.indexOf(":");
    return colon > 0 && colon < 70 ? { title: value.slice(0, colon), description: value.slice(colon + 1).trim() } : { title: value, description: "" };
  });
  return <div className="study-feature-grid">{features.map((feature, index) => <article className="study-feature" key={`${index}:${feature.title}`}><p className="study-kicker">FEATURE {String(index + 1).padStart(2, "0")}</p><h3>{feature.title}</h3>{feature.description ? <p>{feature.description}</p> : null}{feature.technologies?.length ? <ul className="mt-4 flex flex-wrap gap-2" aria-label="기능 관련 기술">{feature.technologies.map(tech => <li className="tech-tag" key={tech}>{tech}</li>)}</ul> : null}<SourcePaths paths={feature.evidence} /></article>)}</div>;
}

export function StudyArchitecture({ study }: { study: ProjectStudy }) {
  return <figure className="study-architecture"><figcaption>확인한 구성 요소를 학습·데이터 흐름 중심으로 정리한 개념도입니다.</figcaption>{study.architecture?.map(lane => <div className="study-lane" key={lane.title}><h3>{lane.title}</h3><ol>{lane.steps.map((step, index) => <li key={step}><span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{step}</li>)}</ol></div>)}</figure>;
}

export function StudyStack({ project, study }: { project: Project; study?: ProjectStudy }) {
  const rows = study?.stack ?? project.techStack.map(name => ({ name, purpose: "" }));
  return <div className="study-table-wrap"><table className="study-stack"><caption className="sr-only">{project.title} 기술 스택과 사용 목적</caption><thead><tr><th scope="col">기술</th>{study?.stack ? <th scope="col">사용 목적 · 설계 의도</th> : null}</tr></thead><tbody>{rows.map(row => <tr key={row.name}><th scope="row">{row.name}</th>{study?.stack ? <td>{row.purpose}</td> : null}</tr>)}</tbody></table></div>;
}

export function StudyProcess({ study }: { study: ProjectStudy }) {
  return <ol className="study-process">{study.process?.map((step, index) => <li key={step.title}><span className="study-step-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span><div><h3>{step.title}</h3><p>{step.description}</p></div></li>)}</ol>;
}

export function StudyIssues({ study }: { study: ProjectStudy }) {
  return <div className="study-issues">{study.issues?.map((issue, index) => <article className="study-issue" key={issue.title}><p className="study-kicker">ISSUE {String(index + 1).padStart(2, "0")}</p><h3>{issue.title}</h3><dl>{[["문제 상황", issue.problem], ["해결 접근", issue.approach], ["확인한 결과", issue.result]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><SourcePaths paths={issue.evidence} /></article>)}</div>;
}

export function StudySecurity({ study }: { study: ProjectStudy }) {
  return <div className="study-feature-grid">{study.security?.map(item => <article className="study-feature" key={item.title}><p className="study-kicker">소스 구현 확인</p><h3>{item.title}</h3><p>{item.description}</p><SourcePaths paths={item.evidence} /></article>)}</div>;
}

export function StudyEvidence({ study }: { study: ProjectStudy }) {
  return <details className="study-evidence"><summary>구현 근거와 확인 범위 · {study.reviewedAt}</summary><p>{study.scope}</p><ul>{study.evidence.map(item => <li key={item.path}><code>{item.path}</code><span>{item.explains}</span></li>)}</ul><h3>실행 검증과 구분할 사항</h3>{study.limitations.map(note => <p key={note}>{note}</p>)}</details>;
}

function SourcePaths({ paths }: { paths?: string[] }) {
  return paths?.length ? <details className="study-source-paths"><summary>구현 근거</summary><ul>{paths.map(path => <li key={path}><code>{path}</code></li>)}</ul></details> : null;
}
