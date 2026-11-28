import type { Project } from "../types/project";
import type { Experience } from "../types/experience";
import type { GrowthEvent, GrowthTimelineItem } from "../types/growth";

export function presentInterestSummary(value: string): string {
  return value.trim() === "웹 보안 / 백엔드 개발 / 취약점 분석" ? "웹 보안 / 취약점 분석 / 시큐어 코딩" : value;
}

export function presentProfileParagraph(value: string): string {
  const previous = "기능 구현에 그치지 않고 웹 애플리케이션의 동작 구조와 보안 문제의 원인을 이해하는 개발자를 목표로 합니다.";
  return value.replace(/\s/g, "") === previous.replace(/\s/g, "")
    ? "여러 보안 방법을 배우고 실습하며, 취약점이 발생하는 원인과 동작 방식을 분석하고 적절한 대응 방법을 익히고자 합니다."
    : value;
}

export function presentProfileParagraphs(paragraphs: string[]): string[] {
  const result: string[] = [];
  for (let index = 0; index < paragraphs.length; index++) {
    const joined = paragraphs.slice(index, index + 2).join(" ");
    const replacement = presentProfileParagraph(joined);
    if (replacement !== joined) { result.push(replacement); index++; }
    else result.push(presentProfileParagraph(paragraphs[index]));
  }
  return result;
}

export const aboutSkillCategories = ["Frontend", "Backend / Database", "Authentication / Security", "Tools"] as const;
type SkillCategory = typeof aboutSkillCategories[number];
export type AboutSkill = { name: string; category: SkillCategory; status: string; references: { title: string; href: string; kind: string }[] };

function canonical(value: string): string {
  const aliases: Record<string, string> = { next: "Next.js", nextjs: "Next.js", "next.js": "Next.js", "next.js 16": "Next.js", react: "React", "react 19": "React", ts: "TypeScript", typescript: "TypeScript", js: "JavaScript", javascript: "JavaScript", html: "HTML", css: "CSS", "tailwind css": "Tailwind CSS", tailwindcss: "Tailwind CSS", mongo: "MongoDB", mongodb: "MongoDB", "mongodb atlas": "MongoDB", mongoose: "Mongoose", authjs: "Auth.js", "auth.js": "Auth.js", "server actions": "Next.js Server Actions", "next.js server actions": "Next.js Server Actions", nodejs: "Node.js", "node.js": "Node.js", git: "Git", github: "GitHub", "vs code": "VS Code", vscode: "VS Code", owasp: "OWASP", xss: "XSS", jwt: "JWT" };
  return aliases[value.trim().toLowerCase()] ?? value.trim();
}
function categoryFor(name: string): SkillCategory {
  if (/^(html|css|javascript|typescript|react|next\.js|tailwind css|expo|react native)$/i.test(name)) return "Frontend";
  if (/mongo|mongoose|node\.js|server action|route handler|rest api|express|sql|prisma|supabase|python|java\b/i.test(name) && !/injection/i.test(name)) return "Backend / Database";
  if (/auth|owasp|xss|idor|injection|jwt|bcrypt|rbac|access control|web security/i.test(name)) return "Authentication / Security";
  return "Tools";
}

export function buildAboutSkills(projects: Project[], experiences: Experience[], extraLines: string[]): AboutSkill[] {
  const skills = new Map<string, AboutSkill>();
  const extras = extraLines.map(line => line.split("|").map(value => value.trim()));
  const extraAliases = new Map<string, string>();
  for (const [, name, , aliases = ""] of extras) {
    if (!name) continue;
    for (const alias of aliases.split(",").map(value => value.trim()).filter(Boolean)) extraAliases.set(canonical(alias).toLowerCase(), canonical(name));
  }
  const add = (raw: string, status: string, reference?: AboutSkill["references"][number], override?: SkillCategory) => {
    const name = extraAliases.get(canonical(raw).toLowerCase()) ?? canonical(raw);
    if (!name) return;
    const key = name.toLowerCase();
    const skill = skills.get(key) ?? { name, category: override ?? categoryFor(name), status, references: [] };
    if (reference && !skill.references.some(item => item.href === reference.href)) skill.references.push(reference);
    if (status === "프로젝트 사용") skill.status = status;
    if (override) skill.category = override;
    skills.set(key, skill);
  };
  for (const project of projects) for (const name of project.techStack) add(name, "프로젝트 사용", { title: project.title, href: `/projects/${project.id}`, kind: "프로젝트" });
  for (const experience of experiences) for (const name of experience.technologies) add(name, "실습·활동 기록", { title: experience.title, href: `/experiences/${experience.id}`, kind: "활동·실습" });
  for (const [rawCategory, name, rawStatus] of extras) {
    if (!name) continue;
    const category = /front/i.test(rawCategory) ? "Frontend" : /back|database/i.test(rawCategory) ? "Backend / Database" : /security|auth/i.test(rawCategory) ? "Authentication / Security" : /tools/i.test(rawCategory) ? "Tools" : undefined;
    add(name, rawStatus || "관리자 학습 기록", undefined, category);
  }
  return [...skills.values()].sort((a, b) => aboutSkillCategories.indexOf(a.category) - aboutSkillCategories.indexOf(b.category) || a.name.localeCompare(b.name));
}

export function selectAboutProjects(projects: Project[]): Project[] {
  const preferred = ["security-guide", "repotutor", "majormate"];
  const selected = preferred.flatMap(id => projects.find(project => project.id === id) ?? []);
  for (const project of [...projects].sort((a, b) => Number(b.featured) - Number(a.featured))) {
    if (selected.length >= 3) break;
    if (!selected.some(item => item.id === project.id)) selected.push(project);
  }
  return selected.slice(0, 3);
}

export type AboutTimelineItem = GrowthTimelineItem & { displayDate: string; dateSource: string; dateTime?: string };
export function selectCoreAboutSkills(skills: AboutSkill[]): { category: string; names: string[] }[] {
  const groups = [
    { category: "Frontend", candidates: ["Next.js", "React", "TypeScript", "HTML", "CSS", "JavaScript", "Tailwind CSS"], limit: 6 },
    { category: "Backend & Database", candidates: ["MongoDB", "Mongoose", "Next.js Server Actions", "Node.js", "PostgreSQL", "Supabase"], limit: 4 },
    { category: "Security & Development", candidates: ["Auth.js", "Git", "GitHub", "OWASP", "VS Code"], limit: 4 },
  ];
  return groups.map(group => ({ category: group.category, names: group.candidates.filter(name => skills.some(skill => skill.name === name && skill.references.length > 0)).slice(0, group.limit) }));
}

export function selectCompactAboutTimeline(items: AboutTimelineItem[]): AboutTimelineItem[] {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const important = sorted.filter(item => item.key.startsWith("anchor:") || ["project", "activity", "enrollment", "military", "return"].includes(item.type));
  const selected: AboutTimelineItem[] = [];
  for (const year of [...new Set(sorted.map(item => item.date.slice(0, 4)))]) {
    if (selected.length === 6) break;
    const inYear = sorted.filter(item => item.date.startsWith(year));
    const record = inYear.find(item => ["enrollment", "military", "return"].includes(item.type)) ?? inYear.find(item => important.includes(item)) ?? inYear[0];
    selected.push(record);
  }
  for (const item of [...important, ...sorted]) {
    if (selected.length === 6) break;
    if (!selected.some(record => record.key === item.key)) selected.push(item);
  }
  return selected.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export function presentAboutTimeline(items: GrowthTimelineItem[], projects: Project[], experiences: Experience[], events: GrowthEvent[]): AboutTimelineItem[] {
  return [...items].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)).map(item => {
    const project = item.key.startsWith("project:") ? projects.find(project => item.key === `project:${project.id}`) : undefined;
    const experience = item.key.startsWith("experience:") ? experiences.find(experience => item.key === `experience:${experience.id}`) : undefined;
    const event = events.find(event => item.key === `anchor:${event.id}`);
    const registeredDate = project?.createdAt || experience?.createdAt;
    const date = event?.date || experience?.startDate;
    if (date) return { ...item, displayDate: date.replaceAll("-", "."), dateTime: date, dateSource: "" };
    if (project?.period) return { ...item, displayDate: project.period, dateSource: "개발 기간" };
    if (registeredDate) return { ...item, displayDate: registeredDate.slice(0, 10).replaceAll("-", "."), dateTime: registeredDate.slice(0, 10), dateSource: "등록일" };
    return { ...item, displayDate: item.date.replaceAll("-", "."), dateTime: item.date, dateSource: "기록일" };
  });
}
