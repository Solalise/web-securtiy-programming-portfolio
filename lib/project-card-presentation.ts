const coreTechnologies = [
  ["TypeScript", "typescript", "ts"], ["JavaScript", "javascript", "js"],
  ["Python", "python"], ["C", "c"], ["C++", "c++"], ["C#", "c#"],
  ["Java", "java"], ["Kotlin", "kotlin"], ["Go", "go", "golang"],
  ["Rust", "rust"], ["Swift", "swift"], ["PHP", "php"], ["Ruby", "ruby"],
  ["React", "react"], ["React Native", "reactnative"], ["Next.js", "nextjs", "next"],
  ["Vue", "vue", "vuejs"], ["Nuxt", "nuxt", "nuxtjs"], ["Angular", "angular"],
  ["Svelte", "svelte", "sveltekit"], ["Node.js", "nodejs", "node"],
  ["Express", "express", "expressjs"], ["Django", "django"], ["FastAPI", "fastapi"],
  ["Flask", "flask"], ["Spring Boot", "springboot"], ["Spring", "spring"],
  [".NET", "net", "aspnet"], ["Laravel", "laravel"], ["Expo", "expo"],
  ["Flutter", "flutter"], ["HTML", "html"], ["CSS", "css"],
];

// Select only recorded languages/frameworks; keep the full stack on detail pages.
export function projectCardTechnologies(technologies: string[]): string[] {
  const keys = new Set(technologies.map(value => value.trim().toLowerCase().replace(/\s*v?\d[\d.]*$/, "").replace(/[\s._-]/g, "")));
  return coreTechnologies.filter(([, ...aliases]) => aliases.some(alias => keys.has(alias)))
    .slice(0, 4).map(([label]) => label);
}
