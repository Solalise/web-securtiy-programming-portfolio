# 포트폴리오 고도화 작업 기록

작성일: 2026-11-21 (한국 시간)

## 1단계: 저장소 분석

Next.js 16.3.8 App Router, React 19, TypeScript, Auth.js Credentials/JWT, Mongoose 9 기반이다. `app`, `components`, `actions`, `lib`, `models`, `types`, `data`, `scripts`의 라우트·데이터 흐름을 확인했다. 설치된 Next.js의 데이터 변경·오류 처리·보안 헤더 가이드를 참고했다. 아래의 ‘완료’는 기존 코드의 구현 여부를 뜻하며 실서비스 동작 검증을 뜻하지 않는다.

| 영역 | 기존 상태 | 근거와 보완 방향 |
| --- | --- | --- |
| Home | 보완 필요 | DB 기반 소개·프로젝트 캐러셀·대표 실습·연간 목표가 있음. 최신순 대신 대표 프로젝트 우선 노출 필요 |
| About | 완료 / 보완 필요 | 프로필·관심 분야·실제 기술 사용·수상·자격증 편집 구현. DB 오류 처리와 시각 검증 필요 |
| Projects | 완료 / 보완 필요 | 목록·검색·분류·좋아요·댓글 구현. 서버 입력 검증과 실제 탐색 검증 필요 |
| Project Detail | 보완 필요 | 기존 개요·문제·기능·역할·회고·링크를 재사용. 구조화된 케이스 스터디는 미구현 |
| Experience & Labs | 완료 / 보완 필요 | MongoDB CRUD·분류·상세·빈 상태·오류 UI 존재. 읽기 중 자동 삽입·분류 마이그레이션과 기본 콘텐츠 우선 덮어쓰기 발견 |
| Growth | 보완 필요 | 별도 `/growth`가 아닌 `/about#growth`. 프로젝트·실습 연결은 있으나 수동 기준점만 타임라인에 표시 |
| Contact | 완료 / 보완 필요 | 비밀번호 해시·서명 쿠키·비공개 권한·검색 정규식 이스케이프·DB 요청 제한·관리자 답변 구현. 비정상 서명 만료값 검증 보강 |
| Admin | 완료 / 보완 필요 | 레이아웃과 각 관리자 변경 액션에 `requireAdmin` 존재. 케이스 스터디 편집 및 DB 현재 권한 재확인 필요 |
| 로그인 제한 | 미구현 | Credentials authorize 내부에서 제한해야 직접 인증 요청도 적용됨 |
| 보안 헤더 | 미구현 | Next 설정에 4종 헤더 추가 필요 |
| 제거 검토 | 자동 DB 변경·화면 덮어쓰기·임의 성장 수치 | 공개 조회에서 seed/migration을 실행하지 않도록 변경. 실제 데이터와 관리자 수정값 우선 |

확인한 모델: Project, Experience, AdminUser, Contact, ContactRateLimit, GrowthEvent, SiteContent, PortfolioItem, ProjectLike, ProjectComment, Notice. 기존 컬렉션 명명과 프로젝트 slug/DB ID 경로는 유지한다. 운영 데이터 삭제·초기화·마이그레이션·배포는 수행하지 않는다.

## 단계별 구현 및 변경 전후

### 2단계: 케이스 스터디

- `types/case-study.ts`, `types/project.ts`, `models/Project.ts`, `lib/case-study.ts`, `lib/projects.ts`: 기존 Project에 선택적 배열 3개를 확장했다. 기존 문서는 빈 배열로 읽을 수 있으며 일괄 마이그레이션이 필요 없다.
- `components/ProjectCaseStudy.tsx`, `app/projects/[id]/page.tsx`: 개발 타임라인, 문제 상황→원인→해결→결과→배운 점, 수정 전후 비교, 보안 점검 리포트와 목차를 추가했다. 기존 상세 내용도 유지한다.
- 실제 기록을 자동 생성하지 않는다. 빈 기록은 미등록 상태로 안내하며 보안 항목을 자동 통과시키지 않는다.

### 3단계: 관리자 확장

- `components/CaseStudyEditor.tsx`, `components/ProjectForm.tsx`, `actions/projects.ts`: 기존 등록/수정 폼 안에서 단계·문제·보안 항목 추가, 수정, 삭제, 위/아래 이동을 지원한다. 저장은 기존 Project CRUD를 사용한다.
- 보안 상태는 검증 필요/검증 완료/해당 없음/문제 발견. 새 항목은 검증 필요로 시작한다. 검증 완료에는 방법·결과·증빙 설명이 모두 있어야 저장된다. 내용의 진실성은 작성자의 실제 검증을 전제로 한다.
- 서버에서 중첩 구조·자료형·문자 수·목록 수·상태 enum·URL 프로토콜을 다시 검증하고 허용한 필드만 저장한다. 각 배열 최대 30개, 제목 160자, 본문 6,000자, 링크 2,000자.
- 기존 클라이언트가 새 필드를 전송하지 않는 경우 기존 케이스 스터디 필드를 덮어쓰지 않는다.
- 기존 폼처럼 서버 검증 실패 시 오류 URL로 이동한다. 이때 저장 전 입력 내용이 초기화될 수 있으므로 중요한 초안은 별도 보관한다.

### 4단계: 보안 보완

- `auth.ts`, `lib/login-rate-limit.ts`: bcrypt 및 계정 조회 전에 15분 고정 구간 기준 계정당 10회, IP당 40회를 검사한다. 기존 ContactRateLimit 컬렉션을 접두사가 다른 키로 재사용한다. 식별자는 AUTH_SECRET 기반 HMAC으로 저장한다. DB/시크릿 오류 시 인증을 허용하지 않는다. 성공한 인증 시도도 횟수에 포함된다.
- DB 기반 제한은 프로세스 재시작·다중 인스턴스에서 공유된다. 구간 경계에서 짧은 시간 내 허용량이 늘어날 수 있다. 계정 기준 제한은 제3자가 계정을 일시 차단하는 데 악용할 수 있다. 프록시는 클라이언트가 보낸 전달 IP 헤더를 덮어써야 한다. IP가 없는 환경에서는 IP 버킷이 공유된다.
- `lib/require-admin.ts`: 세션 role 확인에 더해 DB에서 같은 ID의 현재 관리자 존재 여부를 재확인한다. 권한이 회수된 JWT만으로 변경할 수 없도록 한다.
- `lib/contact-access.ts`: 비정상 만료 시각·서명 형태를 거부한다.
- `next.config.ts`: nosniff, DENY, strict-origin-when-cross-origin, camera/microphone/geolocation 금지 헤더 설정. X-Powered-By 제거.
- 입력은 React 텍스트로 출력한다. HTML 직접 삽입 없이 처리하며 HTTP(S) 외 링크와 사용자정보 포함 URL을 거부한다. 입력 객체를 Mongo 쿼리로 직접 전달하지 않는다.
- `lib/projects.ts`, `lib/experiences.ts`, `lib/admin-users.ts`: 조회·로그인 과정의 자동 seed와 운영 분류 마이그레이션을 제거했다. 기존 계정은 유지하며 신규 계정 생성은 기존 명시적 관리 스크립트를 사용한다. 초기 콘텐츠 파일은 삭제하지 않는다.
- `.env.local`은 Git 추적 대상이 아닌 것으로 확인했다. 환경변수 값은 보고서나 로그에 출력하지 않았다.
- 외부 이미지·링크, 기존 프로필 data 이미지, Next 런타임 스크립트 호환을 고려해 CSP는 강제 적용하지 않았다. 실제 리소스 출처 수집과 Report-Only 검증은 후속 작업이다.

### 5단계: Home·Growth

- `components/HeroSection.tsx`, `lib/projects.ts`: 대표 표시된 프로젝트를 우선하고 최신 프로젝트로 채운다. 기존 소개 문구·이미지·링크·관리자 편집은 재사용한다.
- `lib/growth.ts`: 날짜가 있는 프로젝트·실습을 타임라인에 재사용한다. 수동 기록과 연결된 항목은 중복 표시하지 않고 기술 정보도 합친다. 프로젝트의 배운 점과 실습의 학습 결과를 함께 표시한다.
- 선택적 차트 데이터는 실제 프로젝트·실습의 월별 누적 건수로 계산한다. 관리자 입력 점수와 활동 수를 합산하던 계산은 제거했다. 현재 About은 차트 대신 타임라인만 표시한다.
- 날짜가 연도/월까지만 있는 기록은 정렬을 위해 그 기간의 첫날을 내부 사용한다. 생성일 fallback은 데이터 등록일이며 실제 개발 시작일과 다를 수 있다.

### 6단계: 공통 품질

- `app/globals.css`: 기존 파란 계열 토큰을 차분한 슬레이트 계열로 통일하고 키보드 포커스, 편집 폼, reduced-motion 대응을 추가했다.
- `app/layout.tsx`, `app/error.tsx`, `app/not-found.tsx`: 본문 건너뛰기와 공통 재시도/404 화면을 추가했다. 기존 페이지를 전면 재작성하지 않았다.

## 7단계: 검증 기록

결과는 최종 검증 후 이 문서 아래에 기록한다. 자동화 테스트와 브라우저 확인은 별도로 구분한다.

실행 방법:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js .
node scripts/security-checks.cjs
node --require ./dns-preload.cjs node_modules/next/dist/bin/next build --webpack
```

`scripts/security-checks.cjs`는 실제 애플리케이션 모듈을 TypeScript로 변환해 테스트하며 DB 경계를 대체하므로 운영 데이터를 쓰지 않는다. 링크 프로토콜, 구조화된 입력, 증빙 없는 검증 완료 거부, 로그인 제한 검사 순서, 제한 저장소 실패 시 차단, Growth 연결 중복 제거를 검사한다.

## 학습성과보고서 작성 시 구분

AI 활용: 저장소 분석, 스키마/컴포넌트/서버 검증 구현, 테스트 및 보고서 초안 작성.

도구로 직접 실행한 검증: 아래 최종 실행 결과에 한정한다. 모의 DB 경계 테스트는 실제 MongoDB CRUD 검증을 대신하지 않는다. 개발자 본인이 프로젝트별 실제 과정과 보안 검증 증빙을 입력해야 한다. 보고서에 가상의 문제 해결 경험이나 취약점 진단 성과를 추가하지 않는다.

남은 확인: 격리 DB에서 관리자 저장→재조회→수정→삭제→권한 회수 흐름, 로그인 제한 동시 요청/구간 경계, 비공개 문의 원문 비노출, 모바일·태블릿·PC 시각 확인, 외부 링크와 이미지 실사용 접근성, CSP 검토. 운영 DB 변경 및 실제 배포는 별도 승인 대상이다.
