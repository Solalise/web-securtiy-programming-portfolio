export type StudyFeature = { title: string; description: string; technologies?: string[]; evidence?: string[] };
export type StudyIssue = { title: string; problem: string; approach: string; result: string; evidence: string[] };
export type ProjectStudy = {
  reviewedAt: string;
  scope: string;
  overview?: string;
  background?: string;
  stack?: { name: string; purpose: string }[];
  features?: StudyFeature[];
  architecture?: { title: string; steps: string[] }[];
  process?: { title: string; description: string }[];
  issues?: StudyIssue[];
  security?: { title: string; description: string; evidence: string[] }[];
  future?: string[];
  evidence: { path: string; explains: string }[];
  limitations: string[];
};
