# OoM Assist — 프론트엔드

사내 규정과 장애 해결 기록을 함께 검색해 근거 번호를 붙여 답하는 업무 어시스턴트 **OoM Assist** 의 웹 화면입니다.
Next.js(App Router)로 만들었고, API 서버(Spring Boot)와 AI 서비스(FastAPI)는 별도 저장소에 있습니다.

- 운영 주소: https://oomassist.kro.kr
- 버전: `VERSION` 파일, 변경 내역은 `CHANGELOG.md`

## 화면

| 경로 | 화면 | 하는 일 |
| --- | --- | --- |
| `/` · `/login` | 소개 · 로그인 | 사번 로그인. 로그인돼 있으면 내 부서로 이동 |
| `/gate/consent` · `/gate/password` · `/gate/no-workspace` | 첫 로그인 안내 | 개인정보 처리 동의, 비밀번호 변경, 소속 부서 없음 안내 |
| `/w/[wsId]/assistant` | AI 어시스턴트 | 질문 → 실시간 답변(SSE), 근거 번호, 규정 원문과 해결 흐름, 검색 내역, 피드백 |
| `/w/[wsId]/logs/new` | 업무 기록 등록 | 실패 · 성공 · 참고 기록을 기존 기록에 이어 등록, 근거 조문 연결, AI 정리 결과 확인 |
| `/w/[wsId]/timeline` | 트러블슈팅 타임라인 | 장애 건별 흐름(발생 → 원인 → 해결), 진행 단계, 완료 처리, 폐기 · 복원 |
| `/w/[wsId]/reports/[rootId]` | 장애 보고서 | 사내용 · 외부용 보고서, 인쇄 미리보기, Markdown 내보내기 |
| `/w/[wsId]/documents` | 규정 문서 | 문서 목록과 조문, 파일 업로드 → 변환 결과 검수 → 승인, 변경 이력 |
| `/w/[wsId]/dashboard` | 성과 대시보드 | 성능 지표, 내 활동, 부서 운영(관리자만) |
| `/w/[wsId]/admin` | 관리자 | 멤버 초대와 계정 관리, 부서 설정, 접속 기록 |
| `/w/[wsId]/me` | 마이페이지 | 내 정보, 비밀번호 변경, 기본 부서 |

`[wsId]` 는 부서(워크스페이스) 번호입니다. 화면의 데이터는 모두 그 부서 범위입니다.

## 기술

| 구분 | 사용 |
| --- | --- |
| 프레임워크 | Next.js 16 (App Router, Turbopack) · React 19 |
| 언어 | TypeScript |
| 화면 | Tailwind CSS 4 · shadcn/ui(Base UI) · lucide-react |
| 통신 | axios(일반 요청) · fetch 스트림(답변 SSE, 파일 업로드) |
| 실행 환경 | Node.js 22 |

## 시작하기

### 준비

- Node.js 22
- 실행 중인 백엔드(API 서버 `http://localhost:8080`, AI 서비스). 백엔드 저장소의 안내에 따라 DB · 시드 · 서버를 먼저 띄웁니다.

### 실행

```bash
npm install
npm run dev
```

http://localhost:3000 을 엽니다. 로그인 계정은 백엔드 시드가 만든 계정이며, 비밀번호는 백엔드 설정(`SEED_PASSWORD`)을 따릅니다.

### 환경 변수

로컬은 기본값으로 동작합니다. 바꿀 때만 `.env.local` 에 적습니다(이 파일은 커밋하지 않습니다).

| 변수 | 기본값 | 쓰이는 곳 |
| --- | --- | --- |
| `API_ORIGIN` | `http://localhost:8080` | ① 서버 컴포넌트가 API 서버를 부르는 주소(실행 때 읽음) ② `next.config.ts` 의 `/api/v1/*` 프록시 목적지(**빌드 때 고정**) |
| `NEXT_PUBLIC_API_BASE` | `/api/v1` | 브라우저가 부르는 API 경로(빌드 때 고정) |

### 명령

| 명령 | 내용 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 운영 빌드(`.next/standalone`) |
| `npm run start` | 빌드 결과 실행 |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | 타입 검사 |

## 폴더 구조

```
app/                     화면 경로(App Router)
  login/ gate/           로그인, 첫 로그인 안내
  w/[wsId]/              부서 화면(assistant, logs/new, timeline, reports, documents, dashboard, admin, me)
components/
  blocks/                화면 단위 블록(AssistantScreen, TimelineView, LogForm, DashboardView 등)
    account/ admin/ documents/ gate/ report/
  shell/                 사이드바, 머리줄, 사용자 메뉴
  ui/                    공통 요소(버튼, 카드, 입력, 하단 창 등)
lib/
  api/
    server.ts            서버 컴포넌트용 호출(로그인 쿠키를 API 서버로 전달)
    index.ts session.ts  서버 컴포넌트용 조회 함수, 현재 사용자
    client.ts auth.ts    브라우저용 호출, 오류 코드 → 안내 문구, 답변 스트림
  types/                 API 응답 타입(domain.ts, report.ts)
  access.ts guard.ts     화면 권한 판정, 접근 가드
  mode.ts ws.ts          부서 유형(규정 · 사례 사용 여부), 부서 조회
  datetime.ts            날짜 표기(한국 시간, 24시간제)
scripts/                 개발 사례 데이터(notebook_cases.json)와 규칙 검사 스크립트
Dockerfile               운영 이미지
```

## 동작 방식

### API 호출

- **서버 컴포넌트**는 `lib/api/server.ts` 로 API 서버를 직접 부릅니다. 브라우저의 로그인 쿠키를 그대로 실어 보냅니다.
- **브라우저**는 같은 주소의 `/api/v1/*` 를 부릅니다. 로컬에서는 `next.config.ts` 의 rewrites 가 API 서버로 넘기고, 운영에서는 앞단 프록시(Caddy)가 넘깁니다. 그래서 CORS 설정 없이 쿠키가 한 주소에 붙습니다.
- 부서 범위는 요청 헤더 `X-Workspace-Id` 로 전달합니다.
- 쓰기 요청은 실패를 숨기지 않고 `{ ok, code, message }` 로 돌려주며, 오류 코드별 안내 문구는 `lib/api/client.ts` 에 모여 있습니다.

### 로그인과 접근 제어

- 인증은 서버 세션 쿠키입니다. 브라우저 저장소에 토큰을 두지 않습니다.
- 로그인 여부와 권한은 화면을 그리기 전에 서버에서 확인합니다(`lib/guard.ts`). 모든 부서 화면이 이 가드를 거칩니다.
- 동의나 비밀번호 변경을 마치지 않은 계정은 `/gate/*` 로 이동합니다. API 가 403 `CONSENT_REQUIRED` · `PASSWORD_CHANGE_REQUIRED` 를 주는 경우도 같습니다.
- 메뉴와 버튼의 표시 여부는 `lib/access.ts` 한 곳에서 판정합니다.

### 답변 스트림

`POST /api/v1/chat` 의 SSE 이벤트(단계, 규정, 사례 흐름, 글, 인용 검증, 완료)를 받아 화면에 반영합니다. 답변이 실제로 인용한 근거만 근거로 표시하고, 검색만 된 조문은 구분해 보여 줍니다.

### 화면 폭

휴대폰(375px)부터 4K(3,840px)까지 대응합니다. 1,024px 아래에서는 메뉴가 하단 탭으로, 오른쪽 보조 영역이 아래에서 올라오는 창으로 바뀝니다. 1,920px 을 넘으면 기준 글자 크기가 폭에 비례해 커집니다(`app/globals.css`).

## Docker

운영 이미지는 `output: "standalone"` 빌드 결과를 담습니다.

```bash
docker build -t oom-web .
```

API 프록시 목적지(`API_ORIGIN`)는 **빌드 때 고정**됩니다. 운영에서는 앞단 프록시가 `/api/v1` 을 API 서버로 먼저 보내므로 기본값 그대로 둡니다.
프록시 없이 이미지 하나만 띄워 확인하려면 빌드할 때 목적지를 지정합니다.

```bash
docker build --build-arg API_ORIGIN=http://host.docker.internal:8080 -t oom-web:local .
docker run --rm -p 3000:3000 -e API_ORIGIN=http://host.docker.internal:8080 oom-web:local
```

## 배포

`main` 에 병합하면 운영 서버에 자동으로 반영됩니다. 배포 구성(컨테이너 구성, 프록시, 자동 배포)은 백엔드 저장소에 있습니다.
변경은 작업 브랜치에서 만들어 PR 로 병합합니다.

## 문제 해결

| 증상 | 원인과 조치 |
| --- | --- |
| 모든 API 가 500, 응답 본문이 `Internal Server Error`(평문) | API 서버에 닿지 못한 것입니다. API 서버가 떠 있는지, `API_ORIGIN` 포트가 맞는지 확인합니다. API 서버의 오류는 `{ code, message }` JSON 으로 옵니다 |
| 이미지로 띄웠는데 브라우저 요청만 500 | 프록시 목적지가 빌드 때 기본값으로 고정된 것입니다. `--build-arg API_ORIGIN=...` 로 다시 빌드합니다 |
| 로그인 직후 화면이 계속 되돌아감 | 로그인 쿠키의 경로가 `/` 가 아닌 경우입니다. 백엔드의 쿠키 설정을 확인합니다 |
| 경로를 지우거나 옮긴 뒤 타입 검사 · 빌드가 없는 파일을 가리키며 실패 | `.next/` 캐시가 옛 경로를 기억하는 것입니다. `.next/` 를 지우고 다시 실행합니다 |
| 개발 서버에서 답변이 한 번에 몰려 나옴 | 개발용 프록시가 스트림을 모았다가 보내는 것입니다. 운영 구성에서는 실시간으로 나옵니다 |
| 갑자기 로그인 화면으로 이동 | 30분 미사용, 비밀번호 변경, 같은 브라우저에서 다른 계정으로 로그인한 경우입니다 |

## 작업 규칙

- 작업 지침은 `AGENTS.md` 에 있습니다.
- 변경하면 `CHANGELOG.md` 에 한 줄을 남깁니다.
- 커밋 전에 `npx tsc --noEmit` 과 `npm run lint` 를 통과시킵니다.
- 백엔드 응답이 바뀌면 `lib/types/` 의 타입부터 고칩니다. 항상 오는 값은 필수로 선언합니다.
- API 키, 비밀번호, `.env*` 파일은 커밋하지 않습니다.

## 팀

| 이름 | 담당 |
| --- | --- |
| 배종현 | 팀장 · 프론트엔드 · PM |
| 홍경표 | 프론트엔드 |
| 장문경 | 설계 · 백엔드 · AI · 배포 |
| 신동준 | API · 데이터 |
