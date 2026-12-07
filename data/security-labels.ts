export const securityCodeLabels: Record<string, string> = {
  login_success: "로그인 성공", login_failure: "로그인 실패", login_limited: "로그인 요청 제한",
  signup_limited: "회원가입 요청 제한", account_inactive: "비활성 계정 접근", session_invalid: "만료된 세션",
  account_unavailable: "계정 확인 실패", admin_denied: "관리자 접근 거부", admin_verification_denied: "관리자 권한 확인 실패",
  resource_access_denied: "소유권 · 접근 권한 거부", rate_limited: "요청 횟수 제한", rate_check_failed: "요청 제한 확인 실패",
  password_changed: "비밀번호 변경", admin_change: "관리자 변경 작업",
};
export const severityLabels: Record<string, string> = { info: "정보", warning: "주의", high: "높음" } as const;
export const resultLabels: Record<string, string> = { success: "성공", failure: "실패", blocked: "차단" } as const;
