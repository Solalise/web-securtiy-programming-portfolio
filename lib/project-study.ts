import { projectStudies } from "@/data/project-studies";
import type { Project } from "@/types/project";

// Public presentation only. Do not mutate persisted/admin input or revive missing records.
export function presentReviewedProject(project: Project): Project {
  if (project.id !== "repotutor") return project;
  const stack = projectStudies.repotutor?.stack;
  return stack ? { ...project, techStack: stack.map(item => item.name) } : project;
}
