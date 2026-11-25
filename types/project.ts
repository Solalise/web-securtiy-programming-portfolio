import type { CaseStudy } from "./case-study";

export type Project = Partial<CaseStudy> & {
  id: string;
  title: string;
  summary: string;
  category: string;
  techStack: string[];
  thumbnail?: string;
  overview: string;
  problem: string;
  features: string[];
  role: string;
  troubleshooting: string;
  learned: string[];
  githubUrl?: string;
  demoUrl?: string;
  period?: string;
  teamSize?: string;
  status?: string;
  featured: boolean;
  createdAt?: string;
};
