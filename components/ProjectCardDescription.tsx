export default function ProjectCardDescription({ summary, features }: { summary: string; features: string[] }) {
  const recordedFeatures = [...new Set(features.map(feature => feature.trim()).filter(Boolean))]
    .filter(feature => !/예정|계획|향후|추가할/.test(feature) && !summary.includes(feature))
    .slice(0, 2);
  return <div className="project-description"><p className="project-summary">{summary}</p>{recordedFeatures.length ? <p className="project-feature-note"><span>기능 기록</span>{recordedFeatures.join(" · ")}</p> : null}</div>;
}
