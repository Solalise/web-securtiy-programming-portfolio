# 1단계 UI/UX 개편 결과

작성일: 2026-11-21

## A. 수정 파일과 범위

기존 App Router, Tailwind CSS, 관리자 Server Actions, MongoDB 조회 함수를 재사용했다. 이번 단계에서 모델·스키마·인증·인가·Rate Limiting·보안 헤더·환경변수는 변경하지 않았다. 기존 작업에서 이미 추가된 케이스 스터디 기능도 유지했다.

| 파일 | 변경 내용 |
| --- | --- |
| `app/globals.css` | 공통 타이포그래피, 기술 태그, 링크, 미디어 배경, 상세 페이지 평면화, 모바일 입력 크기 |
| `app/layout.tsx` | 고정 Floating UI 제거, Footer에 관리자 세션 상태 전달, 레이아웃 높이 정리 |
| `components/Header.tsx` | 메뉴 간격·글자 두께, 모바일 메뉴 연결 속성, Escape 닫기 및 트리거 포커스 복귀 |
| `components/Footer.tsx` | GitHub·Blog·관리자·로그아웃 링크를 자연스러운 하단 영역으로 이동 |
| `app/page.tsx` | Home에서 올해 목표 제거, 소개·대표 프로젝트·핵심 활동에 집중 |
| `components/HeroSection.tsx` | 균형 잡힌 2열 구성, 프로젝트 기술 데이터 전달, 관리자 문구 제안 안내 |
| `components/ProjectCarousel.tsx` | 카드 겹침과 자동 전환 제거, 대표 프로젝트 한 개와 수동 선택 버튼 표시, 선택 항목 삭제 시 첫 프로젝트 fallback |
| `components/ProjectThumbnail.tsx` | 공통 16:10 이미지 틀, 왜곡 없는 contain, 중립 배경, 이미지 누락·로딩 실패 fallback |
| `data/site.ts` | 제안된 Hero 기본 문구 적용. 저장된 DB 소개 문구는 덮어쓰지 않음 |
| `components/FeaturedExperiences.tsx` | 활동 간 여백과 제목 위계 |
| `components/ExperienceCard.tsx` | 실제 활동 이미지, 날짜가 없으면 숨김, 태그 밀도·텍스트·링크 개선 |
| `app/about/page.tsx` | 프로필 이미지 축소, 보안 관심 분야를 한 섹션의 행으로 통합, 기술 설명 변경, 수상·자격증 중첩 카드 완화, 목표 영역 배치 |
| `components/TechnologyUsage.tsx` | 도넛·비율 제거, Frontend/Backend/Database/Security & Tools 분류, 실제 사용 프로젝트만 펼침 목록에 표시 |
| `components/GrowthJourneyTimeline.tsx` | 줄바꿈 가능한 연도 버튼, 선택 강조, 날짜·유형과 본문 분리, 기존 기록 정렬 유지 |
| `components/YearlyGoals.tsx` | About 내 목표 섹션 및 연도 선택 링크로 이동. 기존 목표 폼·완료 상태 유지 |
| `actions/portfolio-content.ts` | 목표 저장·삭제 후 복귀 경로를 About으로 변경하고 캐시 갱신 연결. 저장 필드·권한 검사는 유지 |
| `app/projects/page.tsx` | 페이지 제목 위계와 공통 스타일 |
| `components/ProjectList.tsx` | 검색·필터 영역을 구분선 기반으로 정리, 카드 간격 개선. 검색·필터 계산 유지 |
| `components/ProjectCard.tsx` | 이미지·본문 위계, 핵심 기술 5개와 나머지 개수 안내, 반응 버튼 터치 영역 |
| `app/experiences/page.tsx` | 페이지 제목 위계 |
| `components/ExperienceExplorer.tsx` | 카드 간격. Activities/Security Labs/General Labs 필터 유지 |
| `app/contact/page.tsx` | 검색 폼 모바일 세로 배치, 버튼 높이, 목록 여백, 빈 상태 개선. 조회·권한 정책 유지 |
| `app/projects/[id]/page.tsx` | 카드 중첩 완화, 제목 두께, 정보 패널 sticky 위치. 케이스 스터디 데이터·관리자 폼 변경 없음 |

`components/FloatingQuickLinks.tsx` 파일은 유지하되 레이아웃에서 더 이상 렌더링하지 않는다. 외부 링크 URL과 관리자 진입 경로는 그대로다. 신규 라이브러리와 의존성 변경은 없다.

## B. 디자인 개선 결과

- Home: 자동으로 움직이는 겹친 카드 대신 이미지·설명·핵심 기술을 볼 수 있는 단일 대표 프로젝트 미리보기. DB에 저장된 대표 설정과 소개 편집 연결 유지.
- About: 작은 프로필 사진과 넓은 소개 영역. 보안 설명은 카드 3개 대신 행 구조. 기술은 실제 프로젝트 연결 목록으로 전환. 기존 성장 기록 아래에 올해 목표 배치.
- Projects: 통일된 이미지 비율, 중립 배경, 본문과 태그 위계. 전체 기술은 상세 페이지에서 계속 확인 가능.
- Experience & Labs: 실제 이미지가 있으면 활용하고 날짜가 없으면 날짜 영역을 생략. 활동 유형 배지와 필터 유지.
- Contact: 모바일에서 검색 폼이 세로로 배치되고 게시판 행을 읽기 쉽게 정리.
- 공통: 기존 화이트·차콜·슬레이트 블루 유지. 고정 링크를 Footer로 이동. 키보드 포커스·모바일 메뉴 Escape 지원과 기존 reduced-motion 유지.

## C. 기능 유지 확인

| 기능 | 소스 확인 | 실제 동작 |
| --- | --- | --- |
| 프로젝트 검색·개인/팀 필터 | 기존 계산 및 이벤트 유지 | 미검증 |
| 좋아요·댓글 | 기존 액션 및 다이얼로그 유지 | 미검증 |
| 활동·실습 필터와 상세 링크 | 기존 필터·경로 유지 | 미검증 |
| 관리자 CRUD 및 콘텐츠 편집 | 기존 폼·액션 유지. 목표 복귀 경로만 이동 | 미검증 |
| 문의 게시판·비공개 정책 | 데이터 조회·권한 코드 유지 | 미검증 |
| Growth 연도 선택·기록 정렬 | 기존 그룹화·정렬·연도 이동 유지 | 미검증 |
| 인증·인가·요청 제한 | 이번 단계 변경 없음 | 실제 로그인 미검증 |
| MongoDB 연동 | 기존 조회·저장 함수 재사용, DB 쓰기 테스트 없음 | 미검증 |

운영 DB 변경·초기화·시드·계정 생성·삭제·배포는 수행하지 않았다. 브라우저 자동 조작은 사용하지 않았다.

## D. 검증 결과

최종 실행 결과: TypeScript 성공, ESLint 성공(오류·경고 없음), 기존 보안 자동 테스트 8/8 성공, Webpack 프로덕션 빌드 성공(종료 코드 0), `git diff --check` 성공. 브라우저 화면 확인과 모바일 실기기 확인은 미실행이다. CSS 반응형 규칙과 접근성 속성의 소스 검토를 실제 화면 검증으로 간주하지 않는다.

빌드 충돌을 방지하기 위해 이전에 실행했던 3100 포트의 프로덕션 서버를 종료했다. 직접 확인 시 `npm.cmd run dev -- --webpack --hostname 127.0.0.1 --port 3100`으로 시작할 수 있다. 개발 모드의 로그인 가능 여부는 별도 확인 대상이다.

재현 명령:

```powershell
npm.cmd run lint
node node_modules/typescript/bin/tsc --noEmit
npm.cmd run test:security
npm.cmd run build -- --webpack
```

보안 테스트 8개는 기존 입력 검증·제한 순서·Growth 데이터 연결에 대한 모의 경계 테스트이며, UI 이벤트·MongoDB CRUD·시각 회귀를 검증하지 않는다.

기존 로컬 프로덕션 서버를 종료할 때 로그에서 Auth.js `UntrustedHost` 오류를 확인했다. 이전의 `/login` HTTP 200만으로 로그인 가능 여부가 입증되지는 않는다. 인증 설정 수정 금지 범위에 따라 이번 단계에서 설정을 변경하지 않았다. 로컬 관리자 로그인 검증 전에 별도 확인이 필요하다.

## E. 후속 작업

- 사용자 직접 브라우저 검증: Home 프로젝트 선택, Projects 검색·필터·반응, 실습 필터, 모바일 메뉴, About 기술 펼침·Growth·목표 연도 선택, Contact 검색.
- 모바일 폭 360/390/768px에서 이미지 비율, 긴 제목/URL, 버튼 줄바꿈, 목표 관리자 폼, Footer 링크와 키보드 탐색 확인.
- 격리 테스트 DB에서 목표·프로젝트 관리자 저장과 재조회 확인. 운영 데이터에 테스트 기록을 작성하지 않음.
- 로컬 Auth.js 호스트 신뢰 설정 검토는 별도 승인된 보안/실행 환경 작업으로 진행.
- 2단계에서는 이미 존재하는 개발 과정·문제 해결·보안 점검의 상세 정보 구조와 본문 통합, 증빙 이미지 탐색, 미등록 섹션 표현을 사용자 확인 후 검토. 이번 단계에서는 스키마나 관련 관리자 폼을 확장하지 않음.
- 기술 분류는 UI상의 분류이며 숙련도나 역할을 의미하지 않는다. 더 세밀한 언어·도구 분류가 필요하면 후속 UI 개선으로 검토.

이번 결과 보고 이후 추가 변경은 사용자 확인 후 진행한다.
