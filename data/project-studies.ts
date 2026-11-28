import type { ProjectStudy } from "@/types/project-study";

// Manually reviewed source snapshots, not automatically inferred completion or DB seeds.
// Keep deployment settings, credentials, fabricated metrics and unexecuted test results out.
export const projectStudies: Partial<Record<string, ProjectStudy>> = {
  repotutor: {
    reviewedAt: "2026-11-26",
    scope: "RepoTutor 로컬 소스의 분석기·그래프·AI 설명·인증·DB 모델을 확인했습니다. 아래 구현 설명은 소스 확인 기준이며 운영 환경의 실행 검증 결과가 아닙니다.",
    overview: "RepoTutor는 GitHub 저장소의 코드 구조와 기능별 연결 관계를 분석하여 개발자가 프로젝트를 이해하고 학습할 수 있도록 돕는 AI 기반 코드 학습 서비스입니다.\n\n코드 생성이나 수정 자체보다 이미 작성된 코드가 어떤 파일과 함수, 컴포넌트와 API를 통해 연결되는지 설명하는 데 초점을 맞췄습니다. AST 기반 정적 분석, 그래프 탐색, 시각화와 AI 설명을 결합해 원본 코드와 분석 근거를 함께 살펴볼 수 있도록 구성했습니다.",
    background: "AI 도구로 코드를 빠르게 작성하더라도 전체 구조와 동작 원리를 이해하는 과정은 별도로 필요합니다. 여러 파일에 분산된 함수와 API 관계를 직접 추적해야 하는 초보 개발자나 프로젝트의 신규 참여자는 특히 많은 맥락을 확인해야 합니다.\n\n이에 실제 소스에서 코드 관계를 먼저 추출하고, 선택한 기능에 필요한 코드와 줄 번호를 바탕으로 학습 설명을 제공하는 방향으로 설계했습니다. 정적 분석에서 추론한 관계는 실행을 관측한 사실과 구분해야 합니다.",
    stack: [
      { name: "Next.js", purpose: "페이지와 서버 API를 하나의 App Router 프로젝트에서 구성" },
      { name: "TypeScript", purpose: "함수·호출 관계·분석 근거와 그래프 데이터의 타입 관리" },
      { name: "React", purpose: "기능 선택, 그래프 탐색과 코드 확인 화면 구성" },
      { name: "Tailwind CSS", purpose: "화면별 스타일과 반응형 UI 구성" },
      { name: "Auth.js", purpose: "GitHub 로그인과 Prisma 어댑터 기반 DB 세션 관리" },
      { name: "GitHub App / API", purpose: "사용자에게 허용된 설치·저장소와 Contents 읽기 권한 확인" },
      { name: "Prisma", purpose: "사용자·연결 저장소·분석 실행 등의 관계형 데이터 모델과 접근 관리" },
      { name: "PostgreSQL", purpose: "Prisma PostgreSQL datasource와 pg 어댑터를 통한 데이터 저장" },
      { name: "ts-morph", purpose: "JavaScript·TypeScript의 AST 및 코드 위치 분석" },
      { name: "DFS", purpose: "선택 지점의 코드 관계 탐색과 깊이·표시 범위 제어" },
      { name: "React Flow", purpose: "함수·기능·저장소 관계를 노드와 연결선으로 시각화" },
      { name: "Groq API", purpose: "선별된 코드 문맥을 바탕으로 학습 설명 생성" },
    ],
    features: [
      { title: "GitHub 로그인과 저장소 접근 확인", description: "GitHub 인증으로 사용자를 식별하고, 연결 저장소가 해당 사용자 소유인지 DB 조건으로 확인합니다. GitHub App 설치와 현재 저장소 읽기 권한도 다시 조회하며, 권한이 회수되거나 확인에 실패하면 보호된 데이터를 반환하지 않습니다.", technologies: ["Auth.js", "GitHub App", "Prisma"], evidence: ["src/auth.ts", "src/lib/github/repositoryAccess.ts"] },
      { title: "AST 기반 코드 구조 분석", description: "함수 선언·메서드·콜백 등의 위치와 코드를 분석하고 import, 호출, API, 컴포넌트 관계를 수집합니다. HTTP 요청, DB 접근, 서버 응답 등의 분석을 연결해 코드의 역할과 흐름을 탐색할 수 있는 데이터로 구성합니다.", technologies: ["ts-morph", "TypeScript", "AST"], evidence: ["src/lib/ast/analyzer.ts", "src/lib/ast/callAnalyzer.ts"] },
      { title: "기능별 코드 흐름 탐색", description: "DFS 기반 탐색으로 선택한 지점과 연결된 관계를 찾고 깊이·노드·연결선 한도를 적용합니다. 중복 관계의 근거는 보존하면서 화면 표시를 집계하고, 더 짧은 경로로 도달한 노드는 탐색 예산을 다시 평가합니다.", technologies: ["DFS", "그래프 탐색", "React Flow"], evidence: ["src/lib/graph/dfs.ts", "src/components/flow/CodeFlow.tsx"] },
      { title: "근거를 선별한 AI 설명", description: "함수 또는 기능을 선택하면 관련 코드와 줄 번호를 문맥으로 구성하고 토큰 예산에 맞춰 선별합니다. Groq 응답을 JSON으로 파싱한 뒤 전달한 코드 범위와 설명의 근거가 일치하는지 검사합니다.", technologies: ["Groq API", "코드 문맥 선별", "응답 검증"], evidence: ["src/lib/ai/learningContext.ts", "src/lib/ai/groq.ts", "src/lib/ai/learningExplanation.ts"] },
      { title: "원본 코드와 분석 근거 비교", description: "분석 문맥에 파일 경로, 함수 이름, 시작·종료 줄과 관계 근거를 포함합니다. 설명이 어떤 코드에 기반했는지 확인할 수 있도록 하며, 문맥 밖의 파일·줄을 근거로 제시한 응답은 거부합니다.", technologies: ["파일·줄 번호", "근거 검증"], evidence: ["src/lib/ai/learningExplanation.ts", "src/lib/ai/learningContext.ts"] },
    ],
    architecture: [
      { title: "코드 분석·탐색 흐름", steps: ["GitHub 로그인", "설치·저장소 권한 확인", "소스 입력", "ts-morph 정적 분석", "기능 발견·DFS 탐색", "React Flow 시각화"] },
      { title: "AI 학습 설명 흐름", steps: ["함수·기능 선택", "관련 코드·근거 선별", "토큰 예산 적용", "Groq 설명 생성", "JSON·코드 근거 검증", "원본 코드와 함께 확인"] },
      { title: "데이터 관리", steps: ["Auth.js DB 세션", "Prisma 데이터 접근", "PostgreSQL 사용자·연결·분석 실행 모델"] },
    ],
    process: [
      { title: "학습 문제와 분석 단위 정의", description: "전체 저장소를 한꺼번에 설명하기보다 기능과 함수 단위로 코드의 관계를 탐색하는 방향을 설정했습니다." },
      { title: "정적 분석 결과 구조화", description: "AST에서 함수·파일·관계·코드 위치를 추출하고 기능 발견과 그래프 탐색에 사용할 데이터로 연결했습니다." },
      { title: "시각화 범위와 탐색 규칙 정리", description: "탐색 깊이, 표시 노드·연결선 한도, 중복 관계 집계와 근거 보존을 구분하는 구조를 구성했습니다." },
      { title: "사용자·저장소별 접근 경계 구성", description: "GitHub 로그인, 연결 저장소의 소유권, 현재 GitHub 권한과 DB 세션을 연결했습니다." },
      { title: "AI 설명의 입력과 출력 제어", description: "토큰 예산에 맞춘 문맥 선별과 응답의 코드 근거 검증을 분리하고, 검증할 수 없는 응답을 오류로 처리했습니다." },
    ],
    issues: [
      { title: "저장소 전체 코드와 AI 문맥의 크기", problem: "저장소 전체를 설명 입력으로 삼으면 선택한 기능과 무관한 코드까지 문맥을 차지하게 됩니다.", approach: "선택한 함수·기능과 연결된 코드에 중요도와 거리를 부여하고, 토큰 예산 및 중복 코드 범위를 고려해 문맥을 구성합니다.", result: "포함·제외·잘린 코드와 예상 토큰을 구조적으로 기록하는 구현을 확인했습니다. 실제 토큰 절감률이나 처리 시간 개선치는 이번 검토에서 측정하지 않았습니다.", evidence: ["src/lib/ai/learningContext.ts"] },
      { title: "그래프 표시량과 탐색 근거의 분리", problem: "관계가 많은 그래프에서 모든 항목을 표시하면 핵심 흐름을 파악하기 어렵고, 단순 제한은 연결 경로나 근거를 잃을 수 있습니다.", approach: "깊이·노드·연결선 제한, 연결된 경로의 선택, 중복 표시 집계와 occurrence 근거 보존을 각각 처리합니다.", result: "표시 제한과 숨겨진 항목 수를 계산하고, 더 짧은 경로로 도달한 노드를 다시 탐색하는 코드와 회귀 테스트 정의를 확인했습니다. 표시량 개선 수치는 별도의 재현 실험으로 확인할 예정입니다.", evidence: ["src/lib/graph/dfs.ts", "src/lib/graph/dfs.regression.test.ts"] },
      { title: "AI 설명의 근거 범위 이탈", problem: "AI 설명이 실제로 전달하지 않은 코드나 줄 번호를 인용하면 학습자가 잘못된 근거를 신뢰할 수 있습니다.", approach: "입력에 허용된 근거 ID와 코드 범위를 포함하고, 응답의 형식·함수·파일·줄 번호를 검증합니다. 검증 가능한 근거를 찾지 못하면 설명을 반환하지 않습니다.", result: "검증·복구 경로와 실패 시 오류 응답 처리를 확인했습니다. 모든 AI 설명의 의미적 정확성을 보장하거나 실서비스 정확도를 측정한 결과는 아닙니다.", evidence: ["src/lib/ai/learningExplanation.ts", "src/lib/ai/groq.ts", "src/lib/ai/learningExplanation.test.ts"] },
    ],
    security: [
      { title: "인증과 저장소 권한 분리", description: "Auth.js DB 세션과 별개로 연결 저장소의 사용자 ID·활성 상태, 설치 소유권과 현재 GitHub Contents 권한을 확인합니다.", evidence: ["src/auth.ts", "src/lib/github/repositoryAccess.ts"] },
      { title: "비공개 응답과 오류 처리", description: "저장소 응답에 private, no-store와 Vary: Cookie를 적용합니다. 권한 조회 장애를 허용으로 해석하지 않으며, AI 공급자의 임의 오류 문구·생성 본문·인증정보를 그대로 반환하지 않습니다.", evidence: ["src/lib/github/repositoryAccess.ts", "src/lib/ai/groq.ts"] },
      { title: "AI 요청 예산", description: "사용자별 60초 동안 5회인 AI 학습 요청 제한 구현을 확인했습니다. 이 제한은 프로세스 메모리 Map이므로 여러 인스턴스에 걸친 공유 제한은 보장하지 않습니다.", evidence: ["src/lib/ai/learningRateLimit.ts"] },
      { title: "AI 설명 검증", description: "응답 형식과 제공된 코드 근거 범위를 검사합니다. 정적 분석에 기반한 설명과 실제 실행을 관측한 결과는 구분합니다.", evidence: ["src/lib/ai/learningExplanation.ts"] },
    ],
    future: ["동적 호출과 복잡한 의존성에 대한 분석 범위·정확도 검토", "대규모 저장소에서 분석 시간과 AI 토큰 사용량의 재현 가능한 측정", "다중 인스턴스에서 공유할 수 있는 AI 요청 제한 저장소 검토", "AI 설명의 의미적 정확성과 사용자 학습 효과 평가", "코드 변경에 따른 학습 기록 갱신 방식 개선"],
    evidence: [
      { path: "package.json", explains: "실제 선언된 프레임워크·분석기·시각화 라이브러리" },
      { path: "prisma/schema.prisma", explains: "PostgreSQL datasource와 사용자·연결·분석 실행 모델" },
      { path: "src/lib/db.ts", explains: "Prisma pg 어댑터를 통한 DB 접근" },
      { path: "src/lib/ast/analyzer.ts", explains: "함수·관계·코드 위치를 수집하는 분석 진입점" },
      { path: "src/lib/repository/loadGithubRepository.ts", explains: "저장소 아카이브 수집과 파일·크기·시간 제한" },
      { path: "src/lib/graph/dfs.ts", explains: "깊이·표시량 제한과 중복 관계 근거 관리" },
      { path: "src/lib/ai/learningContext.ts", explains: "AI 문맥과 토큰 예산 구성" },
      { path: "src/lib/ai/learningExplanation.ts", explains: "AI 응답과 코드 근거 검증" },
    ],
    limitations: ["외부 RepoTutor 테스트·GitHub API·AI API·DB 접속은 이번 포트폴리오 수정 과정에서 실행하지 않았습니다. 테스트 파일은 검증 항목의 근거이며 통과 결과가 아닙니다.", "실제 GitHub App 설치 권한과 배포 DB 공급자·연결 설정은 확인하지 않았습니다. PostgreSQL은 확인되지만 Supabase 운영 연결과 특정 AI 모델은 확정하지 않습니다.", "개발 과정은 확인한 구성 요소를 설명하는 순서이며 커밋 이력으로 확정한 구현 시간 순서는 아닙니다."],
  },
  portfolio: {
    reviewedAt: "2026-11-26", scope: "현재 포트폴리오 저장소의 서버·모델·보안 검사 코드를 기준으로 정리했습니다. 운영 DB와 실제 배포 환경의 검증은 별도로 구분합니다.",
    architecture: [
      { title: "공개 콘텐츠와 관리자 변경", steps: ["App Router 페이지", "서버 데이터 조회", "Mongoose 모델", "MongoDB", "관리자 Action·권한 재검증", "화면 갱신"] },
      { title: "개인 데이터 접근", steps: ["Auth.js JWT 세션", "현재 계정·역할 확인", "소유권 포함 쿼리", "개인 문의·북마크·프로필"] },
    ],
    stack: [{ name: "Next.js / React", purpose: "App Router, Server Component와 Client Component, Server Action 기반 화면·변경 처리" }, { name: "TypeScript", purpose: "콘텐츠 DTO, 폼 입력과 서버 반환 타입 관리" }, { name: "MongoDB / Mongoose", purpose: "콘텐츠·계정·소유 데이터와 공유 Fixed Window 제한 저장" }, { name: "Auth.js / bcrypt", purpose: "Credentials 로그인, JWT 세션과 비밀번호 해싱" }, { name: "Tailwind CSS", purpose: "공개 사이트·관리자 화면과 반응형 UI 구성" }, { name: "Gitleaks / GitHub Actions", purpose: "시크릿·타입·린트·모의 보안 테스트·DB 차단 빌드·의존성 검사 자동화 구성" }],
    issues: [
      { title: "계정 식별자와 소유권의 일관성", problem: "기존 관리자, 일반 회원과 방문자 기록을 같은 식별 방식으로 취급하면 충돌하거나 다른 사람의 기록을 잘못 관리할 수 있습니다.", approach: "계정 유형별 식별자를 분리하고 서버에서 검증한 작성자와 대상 조건을 변경 쿼리에 포함합니다. 소유자가 불명확한 기존 기록은 임의로 연결하지 않습니다.", result: "댓글·문의·북마크의 서버 소유권 검사와 기존 데이터 호환 경로를 구성했습니다.", evidence: ["lib/account-identity.ts", "lib/contact-permissions.ts", "lib/content-interactions.ts"] },
      { title: "검사 과정의 운영 DB 접근 차단", problem: "빌드·보안 검사에서 실제 환경 설정을 사용하면 운영 DB에 연결할 가능성이 있습니다.", approach: "검사 전용 자식 프로세스 환경과 Mongoose·MongoDB 연결 차단 preload를 공통 실행기에 적용합니다.", result: "운영 DB 없이 모의 테스트와 빌드를 실행하는 검사 경로를 마련했습니다. 실제 DB 인덱스·TTL·트랜잭션은 별도의 통합 검증 대상입니다.", evidence: ["scripts/offline-check.cjs", "scripts/offline-guard.cjs", "scripts/automation-checks.cjs"] },
    ],
    security: [
      { title: "RBAC와 세션 재검증", description: "Proxy·관리자 레이아웃·서버 함수의 검사를 겹쳐 적용하고 현재 DB 계정, 역할·활성 상태 및 회원 세션 버전을 확인합니다.", evidence: ["proxy.ts", "lib/require-user.ts", "lib/require-admin.ts", "lib/member-session.ts"] },
      { title: "비공개 문의와 IDOR 방어", description: "회원 문의의 소유권을 서버에서 결정하고 조회·변경 조건에 포함합니다. 비회원 서명 쿠키는 회원 소유권을 증명하지 못하도록 구분합니다.", evidence: ["lib/contact-permissions.ts", "lib/contacts.ts"] },
      { title: "입력·쿠키·공유 요청 제한", description: "타입·길이·허용 필드 검증, React 이스케이프, HMAC 쿠키와 MongoDB 기반 원자적 제한 카운터를 사용합니다.", evidence: ["lib/input-validation.ts", "lib/visitor-identity.ts", "lib/bookmark-cookie.ts", "lib/request-rate-limit.ts"] },
      { title: "보안 이벤트와 검사 자동화", description: "민감 정보를 제외한 이벤트를 예산·TTL 기준으로 기록합니다. 시크릿 검사와 high/critical 의존성 실패 정책을 워크플로에 구성했습니다.", evidence: ["lib/security-events.ts", ".github/workflows/security.yml", "scripts/scan-secrets.cjs"] },
    ],
    future: ["격리 MongoDB에서 실제 인덱스·TTL·동시 요청·트랜잭션 검증", "GitHub 서버에서 Actions와 필수 검사 설정 확인", "실제 HTTP·브라우저에서 CSRF·쿠키·CSP 호환성과 프록시 헤더 확인"],
    evidence: [{ path: "models/", explains: "콘텐츠·계정·개인 데이터·요청 제한·로그 모델" }, { path: "lib/require-admin.ts", explains: "DB 기반 관리자 권한 재검증" }, { path: "scripts/security-checks.cjs", explains: "모의 DB 기반 보안·회귀 검증 정의" }, { path: "scripts/automation-checks.cjs", explains: "DB 차단 및 CI 실패 정책 검증 정의" }],
    limitations: ["CSP는 Report-Only이며 HSTS를 새로 강제하지 않았습니다.", "로그는 기록 예산·장애로 누락될 수 있고 업무 변경과 원자적이지 않습니다.", "이 페이지의 소스 검토 자체가 운영 환경 보안 인증이나 실제 GitHub Actions 실행 확인을 의미하지 않습니다."],
  },
  majormate: {
    reviewedAt: "2026-11-26", scope: "MajorMate 로컬 소스의 게시판 조회·변경·입력 검증과 의존성을 확인했습니다. 개인 담당 범위는 기존 작성 기록을 유지합니다.",
    architecture: [{ title: "담당 게시판 기능의 데이터 흐름", steps: ["커뮤니티 목록·상세", "검색·페이지 입력 검증", "서버 조회·Action", "작성자 조건·변경 필드 검증", "Mongoose 게시글 모델", "MongoDB"] }],
    features: [
      { title: "게시판 목록·검색·페이지네이션", description: "제목과 본문 검색어를 정규식 리터럴로 이스케이프하고, 카테고리 필터·정렬·skip/limit을 DB 조회에 적용합니다. 목록에는 본문 미리보기와 필요한 메타데이터를 반환합니다.", technologies: ["Next.js", "MongoDB", "Mongoose"], evidence: ["src/lib/community.ts", "src/lib/community-validation.ts"] },
      { title: "게시글 등록·수정·삭제", description: "서버 인증 후 검증된 입력만 사용하며 수정·삭제 쿼리에 게시글 ID와 작성자 ID를 함께 포함합니다. 제목·본문 길이와 카테고리를 Zod 스키마로 검사합니다.", technologies: ["Server Actions", "Zod", "소유권 검사"], evidence: ["src/app/actions/community.ts", "src/lib/community-validation.ts"] },
      { title: "댓글 및 관련 데이터 처리", description: "댓글 작성·변경에서도 서버의 사용자 식별자를 사용하고, 변경 대상에 작성자 조건을 포함합니다. 게시글·댓글·스크랩 모델을 분리해 관리합니다.", technologies: ["Mongoose", "서버 입력 검증"], evidence: ["src/app/actions/community.ts", "src/lib/community.ts"] },
    ],
    security: [{ title: "게시글·댓글 소유권", description: "인증된 사용자와 대상 ID를 서버에서 확인하고 작성자 조건을 포함한 update/delete 쿼리를 사용합니다.", evidence: ["src/app/actions/community.ts"] }, { title: "검색·변경 입력 검증", description: "검색어 길이 제한과 정규식 이스케이프를 적용하고, 게시글 입력은 허용된 카테고리·제목·본문 스키마로 검사합니다.", evidence: ["src/lib/community.ts", "src/lib/community-validation.ts"] }],
    evidence: [{ path: "package.json", explains: "Next.js·React·Mongoose·Auth.js·Zod 선언" }, { path: "src/lib/community.ts", explains: "목록·검색·페이지네이션·상세 데이터 조회" }, { path: "src/app/actions/community.ts", explains: "인증·작성자 조건을 포함한 게시판 변경" }, { path: "src/lib/community-validation.ts", explains: "게시글·댓글·목록 입력 스키마" }],
    limitations: ["외부 팀 프로젝트의 테스트·실제 DB·배포 동작은 이번 작업에서 실행하지 않았습니다.", "팀원의 전체 구현을 개인 성과로 확장하지 않습니다. 협업 역할과 과거 트러블슈팅의 시간 순서는 기존 작성 기록 기준입니다."],
  },
};
