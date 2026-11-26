export const securityEventCatalog = {
  login_success: { category: "authentication", severity: "info", result: "success", description: "계정 인증에 성공했습니다." },
  login_failure: { category: "authentication", severity: "warning", result: "failure", description: "로그인 요청을 인증하지 못했습니다." },
  login_limited: { category: "rate_limit", severity: "warning", result: "blocked", description: "로그인 요청 제한에 도달했습니다." },
  signup_limited: { category: "rate_limit", severity: "warning", result: "blocked", description: "회원가입 요청 제한에 도달했습니다." },
  account_inactive: { category: "authentication", severity: "warning", result: "blocked", description: "비활성 계정의 세션을 거부했습니다." },
  session_invalid: { category: "authentication", severity: "warning", result: "blocked", description: "계정의 현재 세션 버전과 일치하지 않는 세션을 거부했습니다." },
  account_unavailable: { category: "authentication", severity: "warning", result: "blocked", description: "현재 유효한 계정으로 확인할 수 없어 접근을 거부했습니다." },
  admin_denied: { category: "access_control", severity: "warning", result: "blocked", description: "관리자 권한이 필요한 요청을 거부했습니다." },
  admin_verification_denied: { category: "access_control", severity: "warning", result: "blocked", description: "세션의 관리자 계정 또는 현재 DB 권한을 확인할 수 없어 거부했습니다." },
  resource_access_denied: { category: "access_control", severity: "warning", result: "blocked", description: "리소스를 요청 계정의 권한으로 확인하거나 변경할 수 없었습니다." },
  rate_limited: { category: "rate_limit", severity: "warning", result: "blocked", description: "기능별 요청 제한에 도달했습니다." },
  rate_check_failed: { category: "rate_limit", severity: "warning", result: "blocked", description: "요청 제한을 확인할 수 없어 요청을 차단했습니다." },
  password_changed: { category: "authentication", severity: "info", result: "success", description: "본인 비밀번호 변경과 기존 세션 무효화를 완료했습니다." },
  admin_change: { category: "administration", severity: "info", result: "success", description: "검증된 관리자 작업을 완료했습니다." },
} as const;
export type SecurityCode = keyof typeof securityEventCatalog;
export const securitySeverities = ["info", "warning", "high"] as const;
export const securityResults = ["success", "failure", "blocked"] as const;
export const securityOperations = [
  "auth.login", "auth.signup", "auth.session", "admin.route", "admin.guard", "mypage.route",
  "contact.create", "contact.read", "contact.update", "contact.delete", "contact.unlock", "contact.answer", "contact.answer.delete",
  "guestbook.create", "guestbook.update", "guestbook.delete", "guestbook.visible", "guestbook.hidden", "guestbook.reply", "guestbook.reply.delete",
  "interaction.like", "interaction.commentCreate", "interaction.commentUpdate", "interaction.commentDelete", "interaction.view",
  "comment.visible", "comment.hidden", "comment.delete",
  "bookmark.add", "bookmark.remove", "bookmark.merge", "profile.name", "profile.password",
  "project.create", "project.update", "project.delete", "project.read", "experience.create", "experience.update", "experience.delete", "experience.read",
  "post.create", "post.update", "post.delete", "post.published", "post.draft", "post.read",
  "notice.create", "notice.update", "notice.delete", "member.activate", "member.deactivate",
  "site.update", "portfolio.create", "portfolio.update", "portfolio.delete", "growth.create", "growth.update", "growth.delete",
] as const;
export type SecurityOperation = typeof securityOperations[number];
export const securityLogPolicy = { retentionDays: 90, aggregateMilliseconds: 60000, maxPerMinute: 60, maxPerIdentityPerMinute: 10, maxPerDay: 1000, deadlineMilliseconds: 500 } as const;
