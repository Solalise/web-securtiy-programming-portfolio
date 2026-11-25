import { securityStatuses, type CaseStudy } from "../types/case-study";

export function isSafeUrl(value: string, local = false): boolean {
  if (!value) return true;
  if (/[\s\\\u0000-\u001f]/.test(value)) return false;
  if (local && /^\/(?!\/)/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

// Explicit field allowlists prevent nested operators and arbitrary document updates.
export function parseCaseStudy(raw: unknown): CaseStudy {
  if (typeof raw !== "string" || raw.length > 250000) throw new Error("invalid-case-study");
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid-case-study");
  const record = data as Record<string, unknown>;
  const result: Record<string, Record<string, string>[]> = {};
  const fields = {
    developmentSteps: ["title", "description", "image", "link"],
    problemRecords: ["title", "situation", "cause", "solution", "result", "learned", "before", "after", "image", "link"],
    securityChecks: ["title", "purpose", "defense", "method", "result", "evidence", "link", "status"],
  };
  for (const [name, keys] of Object.entries(fields)) {
    const rows = record[name] ?? [];
    if (!Array.isArray(rows) || rows.length > 30) throw new Error("invalid-case-study");
    result[name] = rows.map((row: unknown) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("invalid-case-study");
      const item = row as Record<string, unknown>;
      const clean: Record<string, string> = {};
      for (const key of keys) {
        const value = item[key] ?? (key === "status" ? "pending" : "");
        const maximum = key === "title" ? 160 : key === "link" || key === "image" ? 2000 : 6000;
        if (typeof value !== "string" || value.length > maximum) throw new Error("invalid-case-study");
        clean[key] = value.trim();
      }
      if (!clean.title) throw new Error("invalid-case-study");
      if (!isSafeUrl(clean.link) || !isSafeUrl(clean.image ?? "", true)) throw new Error("invalid-case-study");
      if (name === "securityChecks") {
        if (!Object.hasOwn(securityStatuses, clean.status)) throw new Error("invalid-case-study");
        if (clean.status === "verified" && (!clean.method || !clean.result || !clean.evidence)) throw new Error("invalid-case-study");
      }
      return clean;
    });
  }
  return result as unknown as CaseStudy;
}
