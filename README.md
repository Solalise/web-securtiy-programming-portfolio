# BW. Portfolio

웹 개발과 보안을 공부하며 만든 프로젝트·활동·실습 기록을 소개하는 개인 포트폴리오입니다. **1차 개발 및 배포 완료** 후 콘텐츠와 사용성을 개선하고 있습니다.

- 배포: https://web-securtiy-programming-portfolio-nine.vercel.app
- 저장소: https://github.com/Solalise/web-securtiy-programming-portfolio
- 기술: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, MongoDB Atlas, Mongoose, Auth.js, bcryptjs

## 구현 기능

| 영역 | 기능 |
| --- | --- |
| 포트폴리오 | 프로젝트·활동·실습 목록과 상세, 소개·성장 기록·자격증, 홈 대표 프로젝트 |
| 계정 | 회원가입, 로그인·로그아웃, 프로필·비밀번호 변경, 회원·관리자 역할 분리 |
| 커뮤니티 | 방명록·관리자 답글, 프로젝트 댓글·좋아요·조회 집계, 북마크 |
| 문의 | 공개·비공개 문의, 회원 소유권·비회원 비밀번호 확인, 관리자 답변 |
| 관리자 | 그룹별 통계와 바로가기, 콘텐츠 CRUD, 공개 상태, 검색·필터, 회원 활성 상태, 댓글·방명록 관리 |
| 보안 관찰 | 한글 이벤트 유형·심각도 배지·기간별 통계, 접힌 내부 식별 정보 |

공개 개발 로그는 제거된 기능이며 `/devlog` 경로는 404를 반환합니다. 기존 관련 데이터는 삭제하지 않습니다.

## 로컬 실행

Node 버전은 [.node-version](.node-version)을 따릅니다.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

`.env.local`의 `MONGODB_URI`, `AUTH_SECRET`, `AUTH_URL`과 필요한 비회원 접근·요청 제한 키를 설정합니다. 정확한 항목은 [.env.example](.env.example)을 참고하세요. 키·비밀번호·DB URI는 커밋하지 않습니다. MongoDB SRV 조회에 별도 DNS가 필요한 경우에만 `MONGODB_DNS_SERVERS`를 설정합니다.

```bash
npm run admin:check
npm run admin:create
```

관리자 계정은 `adminusers`, 일반 회원은 `users`로 분리합니다. `/signup`은 일반 회원만 생성하고 관리자 승격을 허용하지 않습니다. 기존 관리자 환경변수 기반 초기화 정책은 유지합니다. 관리자 로그인 후 `/admin`에서 콘텐츠를 관리합니다.

## 발표용 콘텐츠 준비

```bash
npm run presentation:preview
npm run presentation:prepare
```

`preview`는 읽기만 수행합니다. `prepare`는 명시적인 DB 유지보수 명령이며 기본 공지 4개와 발표용 방명록 5개를 고정 ID와 `$setOnInsert`로 중복 없이 등록합니다. 실제 방명록을 덮어쓰지 않습니다. 기본 공지는 관리자에서 수정·삭제할 수 있고, 발표용 방명록은 공개·관리자 화면에 표시하며 관리자 답글·숨김·삭제 기능을 사용합니다. 통계는 실제 글과 발표용 글의 수를 구분합니다.

이 명령은 현재 포트폴리오 소개를 갱신하고, 소유자가 선택한 기존 자격증 날짜를 기준으로 연도와 성장 기록을 맞춥니다. 변경 전 공개 콘텐츠는 Git에서 제외한 `.local-finalization-backups/`에 백업합니다. 포트폴리오 갱신에는 완료 표식을 두어 이후 실행 시 관리자 수정 사항을 덮어쓰지 않습니다. 페이지 렌더링·빌드에서 자동으로 초기 데이터를 쓰지 않습니다.

## 보안 설계와 검증

- Auth.js JWT 인증에 더해 현재 DB 계정·권한·활성 상태와 회원 세션 버전을 확인합니다.
- 관리자 서버 작업과 개인 데이터 변경은 서버에서 권한과 소유권을 검사합니다.
- 입력 타입·길이·URL·허용 필드를 검증하고 검색 정규식은 이스케이프합니다.
- bcrypt 해시, HMAC 서명 쿠키, MongoDB 원자적 요청 제한을 사용합니다.
- 보안 이벤트는 민감 값을 제외하고 예산·집계·90일 TTL 정책에 따라 기록합니다. 저장 실패·집계 제한으로 누락될 수 있습니다.
- CSP는 Report-Only입니다. 소스 검사 통과가 운영 환경 보안 인증을 의미하지 않습니다.

```bash
npm run typecheck
npm run lint
npm run test:security
npm run build:check
npm run audit:dependencies
```

타입·보안 테스트·검사용 프로덕션 빌드는 `offline-check.cjs`와 연결 차단 preload를 사용하며 운영 DB에 연결하지 않습니다. 의존성 검사는 온라인 npm 보안 데이터가 필요하고, high/critical은 실패 처리합니다. 검사를 낮추거나 우회하지 않습니다. GitHub Actions는 파일·전체 Git 이력 시크릿 검사도 실행합니다.

실제 배포 빌드는 `npm run build`, 서버 실행은 `npm start`를 사용합니다. Vercel의 환경변수·Atlas 허용 네트워크·신뢰 프록시 설정은 배포 환경에서 별도로 관리합니다. 자세한 정책은 [SECURITY.md](SECURITY.md), 최종 변경·검증 기록은 [docs/FINAL_RELEASE.md](docs/FINAL_RELEASE.md)를 참고하세요.
