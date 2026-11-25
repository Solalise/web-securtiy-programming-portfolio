export const securityStatuses = {
  pending: "검증 필요",
  verified: "검증 완료",
  "not-applicable": "해당 없음",
  issue: "문제 발견",
} as const;

export type CaseStudyStep = { title: string; description: string; image: string; link: string };
export type ProblemRecord = { title: string; situation: string; cause: string; solution: string; result: string; learned: string; before: string; after: string; image: string; link: string };
export type SecurityCheck = { title: string; purpose: string; defense: string; method: string; result: string; evidence: string; link: string; status: keyof typeof securityStatuses };
export type CaseStudy = { developmentSteps: CaseStudyStep[]; problemRecords: ProblemRecord[]; securityChecks: SecurityCheck[] };
