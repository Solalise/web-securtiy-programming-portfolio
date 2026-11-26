# 보안 정책

개인 포트폴리오 프로젝트입니다. 전담 보안팀, 대응 SLA 또는 외부 보안 인증을 운영하지 않습니다.

## 취약점 신고

저장소의 GitHub **Security → Report a vulnerability**가 활성화되어 있으면 비공개 신고를 사용하세요. 활성화되어 있지 않다면 사이트에 공개된 운영자 연락 방법으로 비공개 연락 가능 여부를 먼저 확인하세요. 실제 시크릿, 개인정보, 비공개 문의 내용이나 재현용 공격 코드를 공개 Issue에 올리지 마세요. 별도 연락처를 이 문서에서 임의로 만들지 않습니다.

## 접근 제어와 민감 정보

- Auth.js JWT는 서버의 DB 계정·활성 상태·역할 및 회원 세션 버전 검사를 대체하지 않습니다. 관리자 작업은 `requireAdmin()`, 개인 데이터는 검증된 소유권 조건으로 보호합니다.
- 클라이언트의 role, userId, authorId를 권한 근거로 사용하지 않습니다. 입력 타입·길이·허용 필드를 검증하고 React 이스케이프와 안전한 URL 처리를 유지합니다.
- 운영 시크릿은 배포 환경변수로 관리합니다. `.env.example`은 가상 예제만 포함합니다. `.env.local`과 토큰·비밀번호·쿠키·개인 데이터 원문을 커밋하거나 로그에 남기지 않습니다.
- 유출이 의심되면 해당 자격증명을 폐기·재발급하고 사용 내역과 영향 범위를 확인합니다. 현재 파일에서 삭제해도 과거 노출은 해소되지 않습니다. Git 이력 정리는 백업과 협의를 거쳐 별도로 수행하며 자동 재작성·강제 push하지 않습니다.

## 검사 명령

Node.js는 `.node-version`, 의존성은 `package-lock.json`을 기준으로 합니다. Windows PowerShell에서는 필요하면 `npm.cmd`를 사용하세요.

| 명령 | 범위 |
| --- | --- |
| `npm ci` | lockfile 기반 설치; 기존 로컬 의존성을 다시 설치하므로 필요할 때 실행 |
| `npm run typecheck` | Next route typegen 및 TypeScript |
| `npm run lint` | ESLint |
| `npm run test:security` | 기존 보안·회귀 테스트와 자동화 설정 검사 |
| `npm run test:automation` | 자동화 설정·실패 정책·오프라인 가드만 빠르게 검사 |
| `npm run build:check` | DB 연결을 차단한 프로덕션 빌드 |
| `npm run verify` | 타입 → 린트 → 테스트 → 오프라인 빌드; 시크릿·audit는 별도 |
| `npm run security:setup` | 공식 Gitleaks 8.30.1을 SHA-256 검증 후 `.security-tools/`에 설치; Windows/Linux x64 지원 |
| `npm run security:secrets` | 현재 추적 파일 + 새 비무시 파일; 무시된 로컬 환경 파일은 포함하지 않음 |
| `npm run security:history` | 모든 로컬 Git ref의 전체 이력; shallow clone은 실패 |
| `npm run audit:dependencies` | 전체 lockfile 취약점; high/critical 실패 |
| `npm run audit:production` | 운영 의존성 audit (`--omit=dev`) |
| `npm run audit:development` | 전체 audit 중 lockfile `dev: true` 노드; npm 자체의 dev-only 모드는 아님 |

Gitleaks 기본 규칙을 확장하고 프로젝트 시크릿 할당·MongoDB 자격증명 규칙을 추가합니다. 정확한 가상 예제만 예외로 허용하며 폴더 전체를 우회하지 않습니다. 원본 탐지 보고서와 스캐너 출력은 공개하지 않고 파일·규칙만 표시한 뒤 임시 보고서를 삭제합니다. 도구·네트워크 오류도 통과가 아닙니다. 공식 출처: https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1

## CI와 실패 정책

`main` push, Pull Request, 수동 실행에서 읽기 전용 GitHub 토큰과 SHA 고정 공식 Actions를 사용합니다. 운영 시크릿·DB를 요구하지 않습니다. `offline-check.cjs`는 자식 프로세스에 검사 전용 값과 Mongoose/MongoDB 연결 차단 preload를 전달하며 실제 환경 파일을 수정하지 않습니다. 일반 `npm run build`는 배포 명령으로 유지되므로 오프라인 검사에는 `build:check`를 사용하세요.

시크릿 탐지, 타입, 린트, 테스트, 빌드 및 audit high/critical은 실패합니다. low/moderate는 출력 후 검토 대상으로 남깁니다. audit는 실제 악용 확인을 의미하지 않으며, 오류 시 0건으로 표시하지 않습니다. `audit fix --force`나 주요 라이브러리 자동 업그레이드는 하지 않습니다.

Actions 실패만으로 병합이 자동 차단되지는 않습니다. 저장소 관리자가 Branch protection/Rulesets에서 `main`에 PR 및 성공한 두 검사 작업을 필수로 지정해야 합니다. 설정 권한과 저장소 정책을 확인하고 실제 Actions 실행 후 표시되는 검사 이름을 선택하세요. 이 프로젝트 스크립트는 해당 설정을 변경하지 않습니다.

## 보장 범위와 남은 한계

- 새 임시 북마크 쿠키 v2는 서명된 30일 만료 시각을 서버에서 검사합니다. 기존 서명 v1은 데이터 보존을 위해 읽기를 허용하며, 다음 추가·삭제·병합 때 v2로 저장합니다. v1에는 서버 검증용 만료가 없어 재전송 가능성이 남습니다. 쿠키는 계정 인증·권한 증명이 아니며 실제 공개 콘텐츠를 서버에서 다시 조회합니다. v1 종료는 별도 공지·운영 결정을 거쳐야 합니다.
- 보안 로그는 1분 집계·기록 예산·90일 TTL 정책의 best-effort입니다. 장애·예산 초과 시 누락될 수 있고 업무 변경과 원자적이지 않습니다. 로그 실패가 접근 거부를 허용으로 바꾸지 않습니다.
- CSP는 Report-Only이며 차단을 보장하지 않습니다. HSTS 강제 적용, nonce CSP, 실제 Origin/Host CSRF 차단, 프록시 IP 헤더, 쿠키의 브라우저 동작, MongoDB 인덱스·TTL·트랜잭션은 격리 DB·실제 배포 환경에서 별도로 확인해야 합니다.
- 모의 테스트와 오프라인 빌드는 운영 DB·실제 HTTP·브라우저 검증을 대신하지 않습니다. Linux 검증은 GitHub 실행 결과를 확인해야 합니다. 운영 DB, 계정, 이력, 인덱스는 검사 중 변경하지 않습니다.
