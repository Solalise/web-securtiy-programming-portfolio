import type { CaseStudy } from "./case-study";

export type Project = Partial<CaseStudy> & {
  id: string;
  bookmarkId?: string;
  bookmarked?: boolean;
  interactions?: { likes: number; comments: number; liked: boolean; views: number };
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
  published?: boolean;
  featured: boolean;
  createdAt?: string;
  updatedAt?: string;
};
