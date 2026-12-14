# Circuit Simulator (피코 클래스) 프로젝트 지침

## 1. 작업 진행 원칙 (필수)

- **아이디어 논의 → 사용자 확정 → 코드 작업** 순서를 반드시 지킨다.
- 새로운 기능 추가, 구조 변경, UI/로직 수정 요청을 받았을 때 **혼자 먼저 코드를 수정하거나 파일을 생성하지 않는다.**
- 먼저 아이디어, 설계 방향, 영향 범위(수정될 파일/기능)를 제안하고 사용자와 충분히 논의한다.
- 사용자가 **"진행해", "확정", "이렇게 만들어줘"** 등으로 명시적으로 승인한 뒤에만 실제 코드/파일 작업을 시작한다.
- 예외: 사용자가 **"바로 고쳐줘", "즉시 수정해"**처럼 즉시 실행을 명시한 단순 수정(오타, 간단한 버그 등)은 바로 진행할 수 있다.

## 2. 소통 스타일

- 모든 설명과 논의는 **한국어**로 간결하고 명확하게 진행한다.
- 방향이 모호하거나 선택지가 여러 개인 경우, 임의로 가정하지 말고 먼저 질문하거나 옵션을 제시한다.

## 3. 프로젝트 개요

- **서비스명**: 피코 클래스 (`Physical Coding Class`) — 아두이노 스마트팜 회로 시뮬레이터 및 올인원 피지컬 코딩 교육 플랫폼
- **기술 스택**: React 18, TypeScript 5, Vite 6, Tailwind CSS 3, `lucide-react`, `jszip`, Supabase (REST/Realtime WebSocket, 미설정 시 `localStorage` 폴백)
- **핵심 명세서**: [PICO_CLASS_DEV_SPEC.md](./PICO_CLASS_DEV_SPEC.md) — 아키텍처, 역할별 라우팅, 기능 명세 참고

## 4. 주요 디렉토리 구조

- `src/App.tsx`: 최상위 상태, 라우팅(`/`, `/teacher`), 시뮬레이션 루프, 실시간 방송
- `src/engine/`: 회로 시뮬레이션 및 아두이노 실행 엔진
- `src/parts/`: 전자 부품 정의
- `src/components/`: UI 컴포넌트
- `src/data/`: 커리큘럼 및 기본 데이터
- `src/types/`: 공통 타입 정의
- `public/fritzing/`: Fritzing 브레드보드 SVG 에셋
- `firmware/` 및 `public/firmware/`: 펌웨어 관련 파일
- `supabase/schema.sql`: Supabase DB 스키마 및 RLS 정책

## 5. 개발 및 검증 규칙

- 코드 수정 작업이 확정되어 완료한 뒤에는 `npm run build`(`tsc && vite build`)로 타입 오류 및 빌드 이상 여부를 확인한다.
- 아키텍처나 기존 명세(`PICO_CLASS_DEV_SPEC.md`)와 달라지는 변경은 작업 전 논의 단계에서 미리 짚고 넘어간다.
