export default function ProjectCardDescription({ summary }: { summary: string }) {
  return <div className="project-description"><p className="project-summary">{summary}</p></div>;
}
