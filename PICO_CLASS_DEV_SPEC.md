# 피코 클래스 (Physical Coding Class) 개발 명세서

> 이 문서는 **피코 클래스(Physical Coding Class)** 웹 플랫폼을 다른 개발자나 AI 에이전트가 이 문서 하나만 보고도 동일한 아키텍처·기능·UX로 처음부터 끝까지 재구현할 수 있도록 작성된 기술 설계서입니다.

---

## 1. 프로젝트 개요

### 1.1 제품 비전
- **서비스명**: `피코 클래스 (Physical Coding Class)`
- **목적**: 아두이노 피지컬 코딩 수업에서 패들렛, 구글폼, 회로 시뮬레이터(Tinkercad/Fritzing), 슬라이드 뷰어를 오가야 하는 번거로움을 없애고, **하나의 웹 화면에서 이론 → Fritzing 실물 회로 시뮬레이션 → 아두이노 코드 실행 → 루브릭 퀴즈 → 학생 소감 & 생기부(세특) 기록 추출**까지 완결하는 올인원 교육 플랫폼.
- **타깃 키트(기본 커리큘럼)**: 펀키트랩 아두이노 스마트팜 키트(식물 물주기)
  - Arduino Uno R3 (`×1`), 브레드보드 400홀 (`×1`), 토양 수분 센서 FC-28/YL-69 (`×1`), L9110S 모터 드라이버 (`×1`), 워터펌프 점퍼선형 (`×1`), 능동형 피에조 부저 (`×1`), 5mm LED 5색 (`×5`), 막대저항 220Ω (`×5`), 9V 건전지 (`×1`)

### 1.2 역할별 페이지 분리 (라우팅)
- **학생용 랜딩 페이지 (`/`, `/?room=XXXX`)**:
  - 회원가입/로그인 없이 **수업 방 코드(4자리) + 학번 + 이름** 3초 입력 후 즉시 수업 입장.
  - 학생이 입장한 실습 화면에서는 `선생님 모드` 전환 버튼을 숨김.
- **강사용 랜딩 페이지 (`/teacher`, `#teacher`, `?role=teacher`)**:
  - **비로그인 상태 (공개 예시 모드)**: 플랫폼 소개와 예시 수업 카드를 볼 수 있으며, **`예시 미리보기`**로 로그인 없이 시뮬레이터를 자유롭게 체험 가능(단, 수업 편성·실시간 방송·생기부 기록은 잠금).
  - **강사 로그인 후**: Supabase Auth 이메일/비밀번호(`Authentication → Users`) 또는 간편 강사 PIN(`VITE_TEACHER_PIN`, 기본값 `1234`)으로 인증 시 학교·날짜별 수업 편성, 컨텐츠 스튜디오, 실시간 방송, 학생 생기부 기록 대시보드 전체 해금.
- **공유 링크 바로 진입 (`/#share=<base64url>`)**:
  - 선생님이 미리 연결한 회로와 예제 코드가 담긴 URL 해시로 접속 시 랜딩을 건너뛰고 즉시 워크스페이스 로드.

---

## 2. 기술 스택 & 디렉토리 구조

### 2.1 기술 스택
- **Frontend**: React 18, TypeScript 5, Vite 6, Tailwind CSS 3
- **Icons**: `lucide-react`
- **ZIP/XML 파싱**: `jszip` (실제 Fritzing `.fzpz` 부품 파싱 및 로컬 `.pptx` 슬라이드 텍스트 추출에 사용)
- **Realtime & DB**: **Zero-dependency Supabase 연동** (별도 SDK 없이 브라우저 표준 `WebSocket` Phoenix v1.0.0 프로토콜 + `fetch` REST API 사용; 미설정 시 `localStorage` 자동 폴백)
- **배포**: Vercel (정적 SPA + `vercel.json` rewrite) + Supabase (PostgreSQL + Realtime Broadcast)

### 2.2 디렉토리 구조
```text
Circuit_Simulator/
├── index.html                        # 타이틀: 피코 클래스 (Physical Coding Class)
├── package.json                      # react, jszip, lucide-react, tailwindcss, vite
├── vercel.json                       # SPA 라우팅 rewrite (/(.*) -> /index.html)
├── .env.example                      # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├── supabase/
│   └── schema.sql                    # student_submissions 테이블 및 RLS 정책 SQL
├── firmware/
│   └── pico_bridge/pico_bridge.ino   # 아두이노 실물 연동용 PiCo Bridge 펌웨어 소스
├── public/
│   ├── favicon.svg                   # 피코 클래스 SVG 파비콘
│   ├── firmware/pico_bridge_uno.hex  # Arduino Uno용 사전 컴파일 브릿지 펌웨어
│   └── fritzing/                     # 실제 Fritzing 공식/커뮤니티 브레드보드 SVG 에셋
│       ├── arduino-uno.svg           # fritzing/fritzing-parts: arduino_Uno_Rev3_breadboard.svg
│       ├── breadboard-400.svg        # fritzing/fritzing-parts: halfBreadboard.svg
│       ├── fc28-module.svg           # Teutatis/Fritzing-Parts: FC-28 LM393 4핀 모듈
│       ├── fc28-probe.svg            # Teutatis/Fritzing-Parts: YL-69 포크형 프로브
│       ├── l9110s-driver.svg         # johnyHV/fritzing-parts: Driver L9110.fzpz 추출
│       ├── water-pump.svg            # fritzing/fritzing-parts: dc_motor_leg.svg
│       ├── buzzer.svg                # johnyHV/fritzing-parts: Buzzer.fzpz 추출
│       ├── battery-9v.svg            # fritzing/fritzing-parts: Battery_block_9V85_leg.svg
│       ├── resistor-220.svg          # fritzing/fritzing-parts: resistor_220.svg
│       └── led-5mm.svg               # fritzing/fritzing-parts: LED-5mm-red-leg.svg
└── src/
    ├── main.tsx / index.css / vite-env.d.ts
    ├── App.tsx                       # 최상위 상태, 라우팅(/, /teacher), Undo/Redo, 시뮬레이션 루프, 실시간 방송
    ├── types/
    │   └── circuit.ts                # 전체 핵심 TypeScript 데이터 모델
    ├── parts/
    │   ├── catalog.ts                # 0.1인치(BB_PITCH) 통일 스케일 부품 정의 및 실제 핀 끝점(Tip) 좌표 매핑
    │   ├── FritzingPartSvg.tsx       # 공식 SVG 렌더링 + 브레드보드 +/- 전원선 + 실시간 LED/펌프/부저/USB 오버레이
    │   └── fzpzImporter.ts           # 사용자 .fzpz 파일 ZIP/XML/SVG 파서 (getBBox/getCTM 기반 핀 끝점 자동 추출)
    ├── engine/
    │   ├── geometry.ts               # 회전/반전/스케일 핀 좌표 변환, 브레드보드 자석 스냅 & 꽂힘 탐지
    │   ├── netlist.ts                # Union-Find 전기적 넷리스트, 합선 탐지, 가변 저항 직렬 도통·밝기, 하드웨어 평가
    │   ├── codeCircuitMatcher.ts     # 웹 코드 핀 추출 ↔ 실시간 브레드보드 배선 대조 진단
    │   ├── codeComposer.ts           # 단계별 상태 기록(StepRecord) 판정 & 학생 작성 코드 보존 누적 합성기
    │   ├── arduinoRuntime.ts         # Arduino C++ -> async JS 트랜스파일러 + 정적/실행 오류 줄 번호 진단(lintArduinoSketch)
    │   ├── webSerialBridge.ts        # Chrome/Edge Web Serial 실물 아두이노 통신 브릿지 & 스케치 .hex 직접 플래싱
    │   ├── stk500Uploader.ts         # 브라우저 내 STK500v1(.hex) 펌웨어·스케치 업로더
    │   ├── exportPng.ts              # Offscreen HTML5 Canvas 2D 2배 고화질 PNG 내보내기 (가변 저항 4색 띠 포함)
    │   ├── excelTemplate.ts          # 엑셀 CSV 양식 생성/파싱, 구글 시트 CSV 연동, 슬라이드/유튜브/PPTX 처리
    │   └── supabaseClassroom.ts      # Native WebSocket Realtime Broadcast + REST 제출 + 세특 CSV 내보내기
    ├── data/
    │   ├── lessons.ts                # 3차시 9개 모듈 스마트팜 커리큘럼 (모듈 02~07, 기본 빈 배선, 단방향 누적 진행)
    │   └── crops.ts                  # 작물 재배 환경 프리셋 및 성장 시뮬레이션 데이터
    └── components/
        ├── PicoLogo.tsx              # 피코 스카이(#02A2EC) 브랜드 SVG 로고
        ├── StudentLandingPage.tsx    # 학생 전용 입장 랜딩 (/)
        ├── LandingPage.tsx           # 강사 전용 포털 랜딩 (/teacher)
        ├── TeacherLoginModal.tsx     # 강사 인증 모달 (Supabase Auth / PIN)
        ├── PartsSidebar.tsx          # 좌측 Fritzing 부품함 (LED 5색·가변 저항 값 선택, .fzpz 업로드)
        ├── CircuitCanvas.tsx         # 중앙 인터랙티브 캔버스 (확대/축소, 회전/반전, 저항값 편집, 전선 드래그, PNG 저장)
        ├── CodeEditor.tsx            # 줄 번호·문법 하이라이팅·오류 줄 빨간 하이라이트·translate3d 스크롤 동기화 에디터
        ├── RightPanel.tsx            # 우측 탭 (이론 자동 선택/판별·단계기록/코드·시리얼·힌트/퀴즈) + 모듈 07 작물 조사 기록 주석 반영
        ├── HardwareBridgeModal.tsx   # 실물 USB 연결, PiCo Bridge 설치, Arduino IDE .hex 직접 업로드, 핀 테스트 모달
        ├── ClassroomModal.tsx        # 실시간 수업 방송/입장/과제 제출/강사 생기부 대시보드 모달
        └── LessonStudioModal.tsx     # 강사 스튜디오 (학교·날짜별 편성 vs 학습 컨텐츠 라이브러리)
```

---

## 3. 핵심 데이터 모델 (`src/types/circuit.ts`)

```ts
export interface PartPin {
  id: string;
  label: string;
  x: number;
  y: number;
  role: 'power' | 'gnd' | 'digital' | 'analog' | 'signal' | 'relay_com' | 'relay_no' | 'relay_nc' | 'motor' | 'i2c_sda' | 'i2c_scl' | 'breadboard' | 'generic';
  busId?: string; // 같은 부품 내 내부 전기적 연결 (브레드보드 레일/열, Uno GND 3개)
}

export interface PlacedPart {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  rotation?: number; // 0 | 90 | 180 | 270
  flipX?: boolean;   // 좌우 반전 (핀 좌우 스왑)
  scale?: number;    // 0.6 ~ 2.0
  resistanceOhms?: number; // 저항 부품의 가변 저항값(Ω, 기본 220)
}

export interface Wire {
  id: string;
  fromPartId: string;
  fromPinId: string;
  toPartId: string;
  toPinId: string;
  color: string;
  midX?: number;     // 사용자가 드래그한 전선 중간점 X
  midY?: number;     // 사용자가 드래그한 전선 중간점 Y
}

export interface TheoryMedia {
  id: string;
  title: string;
  kind: 'google-slides' | 'pdf' | 'pptx' | 'youtube' | 'video';
  url: string;
}

export interface RubricCriterion {
  id: string;
  domain: string;
  high: string;
  mid: string;
  low: string;
}

export interface QuizQuestion {
  id: string;
  rubricDomain: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  courseName?: string;
  enabledInFlow?: boolean;
  title: string;
  subtitle: string;
  description: string;
  theory?: TheorySection[];
  theoryMedia?: TheoryMedia[];
  rubricCriteria?: RubricCriterion[];
  quiz?: QuizQuestion[];
  availablePartTypes: string[];
  initialParts: PlacedPart[];
  initialWires?: Wire[]; // 선생님 기본 제공 배선
  answerWires: Wire[];
  rules: ConnectionRule[];
  exampleCode: string;
}

export interface ClassSchedule {
  id: string;
  schoolName: string;
  classGroup: string;
  date: string;       // YYYY-MM-DD
  roomCode: string;   // 학교·날짜 전용 방 코드
  memo?: string;
  lessonIds: string[]; // 컨텐츠 라이브러리에서 조립한 차시 ID 순서
}

export interface CodeDiagnosticError {
  line: number;       // 1-based 오류 줄 번호
  message: string;    // 한국어 오류 안내 메시지
}

export interface StepRecord {
  lessonId: string;
  lessonTitle: string;
  isMission: boolean;
  status: 'completed' | 'partial' | 'skipped';
  circuitScore: number;
  passedRules: number;
  totalRules: number;
  hasShortCircuit: boolean;
  codeModified: boolean;
  codePassed: boolean;
  codeNote: string;
  codeSnapshot: string;
  recordedAt: number;
}
```

---

## 4. Fritzing 부품 시스템 & 물리 스케일 설계 (`src/parts/catalog.ts`)

### 4.1 0.1인치 물리 피치(`BB_PITCH`) 통일 원칙
브레드보드에 부품을 올렸을 때 **모든 다리가 동시에 브레드보드 구멍 정중앙에 꽂히도록** 모든 브레드보드 장착 부품의 크기를 단일 상수 `BB_PITCH`의 정확한 정수배로 계산합니다.

- 기준 브레드보드: `breadboard-400.svg` (`viewBox="0 0 245.037 151.2"`, 렌더링 크기 `342 × 211 px`)
- `BB_PITCH = (342 / 245.037) * 7.2 = 10.0488 px` (0.1인치 = 7.2 SVG units)

| 부품 | SVG 원본 | 핀 간격 규칙 |
| :--- | :--- | :--- |
| **브레드보드 400홀** | `breadboard-400.svg` + `FritzingPartSvg` 오버레이 | 실제 SVG 중앙 32열(`cx=10.92..234.12`, 양쪽 사이드 `L1`·`30`열 포함) × 10행(320홀) + 상하 전원 레일 25×4(100홀) = **총 420핀**, 간격 `1 × BB_PITCH`; 상·하단 빨강(`+`)·파랑(`−`) 선 및 기호 표시 |
| **아두이노 Uno R3** | `arduino_Uno_Rev3_breadboard.svg` | `BB_PITCH / 7.2` 배율 (브레드보드와 1:1 물리 스케일), `GND1/2/3`은 `busId: 'uno_gnd'`로 내부 통합 |
| **5mm LED (5색)** | `LED-5mm-red-leg.svg` | 두 다리 간격 = **정확히 `2 × BB_PITCH`**, 연결 포인트는 실제 다리 맨 끝(`svgY = 40.565`)에 정렬 (`hue-rotate` CSS 필터로 5색 구현) |
| **막대저항 (가변 Ω / kΩ)** | 동적 4색 띠 SVG (`FritzingPartSvg.tsx`) | 양쪽 다리 간격 = **정확히 `6 × BB_PITCH`** (다리 끝 `(1.455, 5.045)` / `(41.462, 5.045)`), `resistanceOhms`에 따라 4색 띠 자동 계산 |
| **피에조 부저 (능동형)** | `Buzzer.fzpz` 추출 SVG | 양쪽 핀 간격 = **정확히 `4 × BB_PITCH`** |
| **토양 수분 센서 (FC-28)** | `fc28-module.svg` + `fc28-probe.svg` | 하단 4핀(`A0, D0, GND, VCC`) 간격 = **정확히 `1 × BB_PITCH`**; 옆에 2선 케이블 + YL-69 포크 프로브 함께 렌더링 |
| **L9110S 모터 드라이버** | `Driver L9110.fzpz` 추출 SVG | 하단 6핀(`B-1A, B-1B, GND, VCC, A-1A, A-1B`) 간격 = **정확히 `1 × BB_PITCH`**, 상단 `MOTOR B/A` 4핀 |
| **워터펌프 / 9V 건전지** | `dc_motor_leg.svg` / `Battery_block_9V85_leg.svg` | 연결 포인트를 실제 전선 끝점(`x = 0` / `x = 95.269`)에 정확히 정렬 |

### 4.2 사용자 `.fzpz` 임포터 (`src/parts/fzpzImporter.ts`)
1. `JSZip.loadAsync(file)`로 `.fzpz` 압축 해제 후 `.fzp` XML에서 `<title>`, `<description>`, `<connectors><connector>` (`svgId`, `terminalId`, `legId`) 및 `breadboardView` SVG 파싱
2. **오프스크린 SVG 렌더링 좌표 해석**: 숨김 `<svg>`의 `getBBox()` + `getCTM()`으로 `<g transform="...">`, `<path>`, `<polygon>`이 포함된 어떤 부품도 실제 화면 좌표를 정확히 계산하고 종횡비 1:1(`scaleX`/`scaleY`) 유지
3. **3단계 우선순위 핀 끝점(Tip) 자동 추출**:
   - **1순위 (`legId`)**: LED·저항 등 다리 선분의 외곽 끝점을 `viewBox` 경계선과 교차(Liang–Barsky)시켜 화면에 보이는 다리 맨 끝으로 정렬
   - **2순위 (`terminalId`)**: `.fzp`에 명시된 단자 끝점 사용
   - **3순위 (`svgId`)**: 길쭉한 핀 형태면 부품 중심에서 더 먼 외곽 끝단(Tip) 선택, 원형/정사각형 패드·나사 단자는 중심 유지

---

## 5. 인터랙티브 캔버스 & 브레드보드 물리 엔진

### 5.1 6단계 Z-Index 레이어 아키텍처 (`src/components/CircuitCanvas.tsx`)
| Z-Index | 레이어 | 역할 |
| :---: | :--- | :--- |
| `1` | 브레드보드 (`breadboard-half`) | 항상 맨 아래 바닥면 |
| `5 ~ 17` | 부품 그래픽 | Uno(`5`), 모듈/센서(`10`), 저항·LED·부저(`15`), 선택 시 `+2` |
| `20` | SVG 점퍼선 레이어 | 2차 베지어 곡선 + 중간점 핸들 (`pointer-events-none` on SVG, `auto` on 선/핸들) |
| `30` | 전용 핀 히트타겟 레이어 | 전선 끝점보다 위에 있어 다중 배선 가능; **부품 몸체로 가려진 브레드보드 홀은 자동 제외** |
| `35` | 선택 전선 `×` 삭제 버튼 | 핀홀보다 위에 위치해 삭제 클릭 시 아래 브레드보드 홀이 절대 활성화되지 않음 |
| `40` | 핀 호버 툴팁 | `[부품명] · 핀 이름 (브레드보드 꽂힘 ✓)` |

### 5.2 회전·좌우반전·크기 변환 공식 (`src/engine/geometry.ts`)
부품 중심 `(cx, cy) = (part.x + w/2, part.y + h/2)` 기준으로:
```ts
const dx = (pinX - def.width / 2) * scale * (part.flipX ? -1 : 1);
const dy = (pinY - def.height / 2) * scale;
const rad = (rotation * Math.PI) / 180;
absX = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
absY = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
```
- **가려진 브레드보드 홀 마스킹(`isPointInsidePartBody`)**: 역변환(`-rotation`, `/scale`)으로 로컬 좌표 계산 후, **피에조 부저는 원형 반지름(`w/2 - 7`)**, **LED는 상단 돔 영역(`y <= 0.62*h`)**, 일반 부품은 `4px` 안쪽 사각형으로 판정해 가려진 홀만 비활성화.

### 5.3 브레드보드 자석 스냅 & 동반 이동
- **드롭 시 자석 스냅**: `computeBreadboardSnapDelta` (`snapRadiusPx = 14px`)로 가장 가까운 홀 정중앙으로 자동 이동.
- **전기적 꽂힘 판정**: `findBreadboardPlugLinks` (`thresholdPx = 4.6px < BB_PITCH / 2`)로 꽂힌 핀을 초록색 원으로 표시하고 넷리스트에 자동 결합.
- **브레드보드 동반 이동**: 브레드보드 드래그 시작 시 `findBreadboardPlugLinks`로 꽂혀 있는 모든 부품 ID를 수집해 `onMoveParts`로 동일 `(dx, dy)`만큼 원자적 이동.
- **이름 라벨 자동 숨김**: 전선이 연결되거나(`wiredPartIds`) 브레드보드에 꽂힌(`pluggedPartIds`) 부품은 상단 라벨 자동 숨김.

### 5.4 전선 UX, 줌/팬, Undo/Redo, PNG 저장
- **2차 베지어 전선 경로**: 중간 핸들 `(hx, hy)`를 정확히 통과하도록 제어점 `cx = 2*hx - 0.5*(x1+x2)`, `cy = 2*hy - 0.5*(y1+y2)` 계산.
- **전선 조작**: 드래그(4px 이상 이동 시 구부리기), 우클릭 즉시 삭제, 선택 후 빨간 `×` 클릭 또는 `Delete/Backspace`, 툴바 색상 클릭으로 기존 전선 색 변경.
- **화면 줌/팬**: 마우스 휠 커서 기준 50%~250% 줌 + 빈 배경 드래그 팬.
- **Undo/Redo**: 최대 50단계 스냅샷 스택 (`Ctrl+Z`, `Ctrl+Y` / `Ctrl+Shift+Z`).
- **PNG 저장 (`src/engine/exportPng.ts`)**: Offscreen Canvas 2D(2x DPR)로 모든 부품 SVG(회전·반전·LED 색상 필터·FC-28 프로브 포함)와 곡선 전선을 자동 여백 크롭해 다운로드.

---

## 6. 전기적 넷리스트 판별기 & 아두이노 비동기 런타임

### 6.1 Union-Find 넷리스트 (`src/engine/netlist.ts`)
1. 모든 부품 핀 등록 + 동일 `busId` 내부 결합 (브레드보드 5홀 세로 열, 상하 +/- 레일, Uno GND)
2. 모든 `Wire` 결합
3. `findBreadboardPlugLinks`로 브레드보드에 꽂힌 핀 결합
4. **합선 탐지 (`detectShortCircuits`)**: `5V / 3V3 / 9V+`가 어떤 `GND / 9V-`와도 직접 연결되면 즉시 경고하고 시뮬레이션 차단
5. **가변 직렬 저항 도통 및 LED 밝기 시뮬레이션 (`buildResistorBridgedNetlist`, `computeSeriesResistanceOhms`)**: 저항(`P1-P2`)을 신호 도통용 Union-Find에서 브릿지하고, LED 직렬 경로의 합산 저항값에 따라 밝기(`100Ω~1kΩ`: 100%, `1kΩ~10kΩ`: 45%, `10kΩ 초과`: 18%) 및 과전류 주의(`< 100Ω`)를 계산
6. **하드웨어 실시간 평가 (`evaluateHardwareState`)**:
   - **토양 수분 센서**: `VCC/GND` 전원 인가 + `AO`가 아두이노 아날로그 핀에 연결된 경우에만 `analogRead`가 실제 수분값(`950 - percent * 7`) 반환
   - **L9110S + 워터펌프**: `VCC/GND` 전원 인가 + `MOTOR A`(또는 `B`)에 펌프 연결 + `digitalOutputs[A_IA] !== digitalOutputs[A_IB]`일 때 `pumpRunning = true` (D5+D6 2핀 방식과 D5+GND 1핀 방식 모두 지원!)
   - **5mm LED**: 배치된 모든 색상의 LED를 `part.id`별 `ledStates`, `ledBrightness`, `ledOvercurrent`로 개별 점등 및 밝기/주의 표시

### 6.2 아두이노 C++ 비동기 런타임 & 오류 줄 진단 (`src/engine/arduinoRuntime.ts`)
- **정적·실행 오류 줄 번호 진단 (`lintArduinoSketch`, `diagnoseRuntimeError`)**: `[코드 실행]` 시 세미콜론(`;`) 누락, 괄호/중괄호 짝 불일치, 따옴표 미닫힘, 대소문자/철자 오타(`pinmode`, `Delay` 등), 미입력 빈칸(`= ;`, `( , )`), 선언되지 않은 변수(`ReferenceError`)를 1-based 줄 번호와 친절한 한국어 메시지로 추출
- `#include` 제거, `#define` → `const`, C++ 타입 선언(`const int`, `int`, `float`, `String`) → `const`/`let`, 함수 정의 → `async function`, `delay(...)` 및 사용자 정의 헬퍼 함수(`pumpOn()`, `pumpOff()` 등) 호출부 → 자동 `await` 주입으로 트랜스파일
- 아두이노 표준 유틸 `map()`, `constrain()`, `Serial.print/println` 내장 지원
- `runIdRef` 취소 토큰을 사용해 **`실행 정지`** 클릭 시 `delay()` 대기 중에도 즉시 안전 종료
- **폐루프 스마트팜 시뮬레이션**: `pumpRunning === true`인 동안 `loop()` 주기마다 토양 수분이 `+4%`씩 증가해 기준 수분에 도달하면 펌프가 자동으로 정지
- **USB 전원 시각화**: 실행 시 아두이노 우노 좌측 포트에 파란색 USB Type-B 케이블이 꽂히며 `🔌 USB 5V 전원 ON` 표시
- **`.ino` 다운로드 & 복사**: 현재 코드를 Arduino IDE에서 바로 열 수 있는 `.ino` 파일로 다운로드

### 6.3 코드 ↔ 회로 핀 대조 & PiCo Bridge / `.hex` 직접 업로드 (`codeCircuitMatcher.ts`, `webSerialBridge.ts`, `stk500Uploader.ts`)
- **코드-회로 자동 대조**: 웹 코드 에디터(`CodeEditor.tsx`)의 `#define`/`const int`/`int` 핀 별칭을 해석해 실제 브레드보드 배선과 대조(`연결됨` / `미연결` / `GND 필요` / `핀 확인` + 상세 조치 안내)
- **PiCo Bridge (Web Serial)**: Chrome/Edge 브라우저에서 USB로 Arduino Uno를 직접 연결해 `D2~D13` 디지털 출력, `A0~A5` 아날로그 센서 실시간 읽기, 웹 `[코드 실행]`과 실물 보드 동시 실행 지원
- **브라우저 STK500v1 업로더 (2가지 모드)**:
  1. **PiCo Bridge 설치 (`flashBridgeHex`)**: 내장 `pico_bridge_uno.hex` 또는 사용자 브릿지 `.hex` 플래싱 후 `115200 baud` `PING` 연결
  2. **Arduino IDE 스케치 `.hex` 직접 업로드 (`flashSketchHex`)**: Arduino IDE(`스케치 → 컴파일된 바이너리 내보내기`)로 생성한 일반 `.hex` 파일을 Intel HEX 사전 검증 후 보드에 직접 플래싱하고 `9600 baud`로 리셋·단독 실행
  - 포트 점유/CH340/부트로더 오류 시 한국어 해결 가이드 제공

### 6.4 브랜드 & 라이트 UI 디자인 시스템
- **피코 스카이 라이트 테마**: 상단 바 `#0294DC` / 액센트 `#02A2EC` / 실행 버튼 `#2DD48F` / 강사 강조 `#FBBF24` + 밝은 도트 캔버스(`.clean-dot-bg`) 및 `PicoLogo` SVG 아이덴티티 적용
- **전용 코드 에디터 (`CodeEditor.tsx`)**: 줄 번호, 아두이노 C++/파이썬 문법 하이라이팅, `Tab`/`Shift+Tab` 들여쓰기, `}` 자동 내어쓰기, `Ln/Col` 상태바, **오류 줄 빨간 배경 + `! 줄번호` 거터 하이라이트** 및 오류 항목 클릭 시 단일 커서 자동 점프 제공. 모든 레이어 줄 높이를 정수 `20px`로 통일하고 `transform: translate3d(...)`로 스크롤을 동기화해 가로 스크롤바 유무와 관계없이 마우스 클릭 오차 `0px` 유지

---

## 7. 멀티미디어 이론 · 엑셀/구글시트 연동 · 강사 스튜디오

### 7.1 이론 미디어 연동 (`src/engine/excelTemplate.ts`, `RightPanel.tsx`)
- **YouTube**: `watch?v=`, `youtu.be/`, `shorts/` URL 자동 감지 → `https://www.youtube.com/embed/<ID>` 16:9 `<iframe>`
- **Google Slides**: `/presentation/d/<ID>/...` → `/embed?start=false&loop=false&delayms=3000` `<iframe>`
- **PDF**: 원격 URL 또는 로컬 `.pdf` 파일(`URL.createObjectURL`) → `<iframe>` 뷰어
- **PPTX**: 공개 URL → Microsoft Office Online Viewer; **로컬 `.pptx` 파일** → `JSZip`으로 `ppt/slides/slide*.xml`의 `<a:t>` 텍스트를 슬라이드별 이론 카드로 자동 추출
- **동영상**: 원격 URL 또는 로컬 `.mp4/.webm/.mov` → HTML5 `<video controls>`

### 7.2 엑셀(CSV) & 구글 시트 일괄 업로드 규격
- **UTF-8 BOM CSV 양식** (`피지컬코딩_수업일괄업로드_양식.csv`) 제공
- **구글 시트 직접 연동**: `docs.google.com/spreadsheets/d/<ID>/edit#gid=<GID>` → `/export?format=csv&gid=<GID>` 자동 변환 후 `fetch` 파싱 (시트 공유 설정: "링크가 있는 모든 사용자 - 뷰어")
- **`구분` 컬럼 규칙**:
  - `이론자료`: `[구분, 종류(구글슬라이드/PDF/PPTX/유튜브/영상), 제목, URL]`
  - `이론카드`: `[구분, 제목, 본문, 팁]`
  - `루브릭`: `[구분, 평가영역, 상, 중, 하]`
  - `퀴즈`: `[구분, 루브릭영역, 질문, 보기1, 보기2, 보기3, 보기4, 정답번호(1~4), 해설]`
  - `회로규칙`: `[구분, 규칙설명, 힌트, 부품1, 핀1, 부품2, 핀2]`

### 7.3 강사 스튜디오 (`src/components/LessonStudioModal.tsx`, `src/engine/docTemplate.ts`)
1. **🔐 강사 로그인 필수 가드 (`src/App.tsx`, `TeacherLoginModal.tsx`)**: `/teacher` 랜딩·워크스페이스 어느 경로로든 `수업 스튜디오` 진입 및 캔버스 회로 편집 시 강사 로그인(`teacherAuth`) 필수 검증. 로그아웃 시 스튜디오 및 캔버스 편집 바 자동 종료. PIN 입력창에서 기본 PIN/환경변수 노출 문구 제거.
2. **🏫 학교·날짜별 수업 편성**: 학교명·학년반·날짜·전용 방 코드 등록, 컨텐츠 라이브러리에서 차시 선택 및 `▲/▼` 순서 조립, **활동 블록 ON/OFF (`enabledModules`: 이론/판별/코드/작물/퀴즈/시리얼)** 조립, `이 수업 바로 시작`으로 즉시 학생 흐름 + 실시간 방송 개시.
3. **📚 강사용 모듈 제작 스튜디오 (컨텐츠 라이브러리)**:
   - **모듈 유형 4종 (`moduleType`)**: `lesson`(기본 실습) / `mission`(미션 과제) / `free-lab`(자유 실습 모드) / `project`(프로젝트)
   - **모듈별 구성 요소 ON/OFF (`enabledBlocks`)**: 이론·회로 캔버스·코드·미션(자동 채점)·퀴즈를 개별 토글 → **ON 한 요소만 스튜디오 상단 편집 탭 및 학생 화면 `RightPanel` 탭에 노출**.
   - **새 모듈 만들기 2가지 경로**:
     1. **기존 모듈에서 가져오기**: 선택한 기존 모듈을 `미션으로 이어 만들기`(정답 회로 → 시작 회로) / `자유 실습 모드로 변환`(자동 채점 해제 + 전체 부품 개방) / `프로젝트로 변환`(주제·조건 카드 활성화) / `그대로 복제`로 즉시 변환.
     2. **빈 템플릿으로 새로 시작**: 기본 실습 / 미션 과제 / 자유 실습 / 프로젝트 / 이론·퀴즈 전용 프리셋 5종.
   - **캔버스 연동 회로 편집 바 & 자동 채점 규칙 추출 (`netlist.ts` `extractConnectionRulesFromCircuit`)**: 스튜디오에서 `[캔버스에서 시작 회로 편집]` / `[캔버스에서 정답 회로 편집 (+자동 채점)]` 클릭 시 상단 편집 바가 노출되며, 정답 배선 저장 시 브레드보드·직렬 220Ω 저항 경유까지 자동 추적해 `ConnectionRule[]`을 생성하고 스튜디오 `회로·미션` 탭으로 자동 복귀.
   - **회로·코드 불러오기 & `.ino` 업로드**: 다른 모듈에서 시작/정답 회로·코드 복사, 아두이노 `.ino` 파일 업로드/다운로드, 현재 워크스페이스 에디터 코드 가져오기 지원.
   - **탭별 Word(`.docx`)·텍스트(`.txt`/`.md`) 문서 템플릿 & 온라인 원클릭 템플릿 (`src/engine/docTemplate.ts`)**: `JSZip` 기반으로 이론 / 미션 / 퀴즈 탭별 `.docx` 양식 다운로드 및 `.docx`/`.txt`/`.md` 자동 파싱 업로드 지원 + 온라인 원클릭 카드/미션/O·X·4지선다 추가.
4. **🌱 나만의 작물 조사 기록 & 개인 프로젝트 (`src/data/crops.ts`, `RightPanel.tsx`)**: 모듈 07 이론 탭에서 **농사로(`nongsaro.go.kr`)** 또는 **인공지능(AI, 출처 요청 필수)**으로 작물 물 요구·과습 조건을 조사하고, **「내 작물 조사 기록」**(작물 이름·출처·적정 수분 `최소 % ~ 최대 %`)을 입력하면 **코드 최상단 주석에만 자동 기록**됨(원클릭 자동 적용 제거). 학생은 주석을 보고 `LIMIT` 수정과 과습 시 노란 LED(`D11`) 조건문을 스스로 작성하며, 코드 탭 상단의 **`💡 힌트`** 토글에서 과습 변수(`OVER_LIMIT`) 및 `if / else if / else` 구조 뼈대만 참고 가능.

### 7.5 향후 확장 로드맵 — ESP32 MicroPython & AIoT 스마트홈
1. **1단계 (ESP32 MicroPython 실물 연결 & 원클릭 펌웨어 설치)**:
   - `Lesson`에 `boardType?: 'arduino-uno' | 'esp32'`, `codeLanguage?: 'arduino' | 'micropython'` 추가 (MicroPython 모듈은 `.py` 업로드/다운로드 지원).
   - `src/engine/micropythonBridge.ts`: Web Serial(115200 baud) 기반 자동 MicroPython REPL 감지(`Ctrl+C` → `>>>` / Raw REPL), 즉시 실행, `main.py` 영구 저장, 중지, 실시간 시리얼 출력.
   - `src/engine/esp32Flasher.ts` (`esptool-js`): MicroPython 펌웨어 미설치 보드(아두이노/AT/초기 보드) 자동 감지 시 브라우저 내 원클릭 `.bin` 플래싱(내장 기본 펌웨어 + 사용자 `.bin` 선택 모두 지원, 진행률 표시 및 `BOOT` 버튼 안내).
2. **2단계 (AIoT 스마트홈 커리큘럼 M01~M10 프리셋)**:
   - 프레임·기구 조립 가이드(이론·퀴즈) → RGB LED(`D25/26/27`) → 4ch 터치센서(`D17/5/18/19`) → 조도센서(`VP/D36`) → 서보모터(`D13`) → DHT11(`D14`) → 피에조 부저(`D23`) → I2C LCD(`D21/22`) → 자유 실습 → 종합 프로젝트.
3. **3단계 (ESP32 가상 시뮬레이터 부품 5종 확장)**:
   - `ESP32 + 확장 쉴드`, `RGB LED 모듈`, `4ch 터치센서`, `조도센서(CdS)`, `서보모터(SG90)` 추가 및 가상 배선·실행 연동.

### 7.4 3차시 9개 모듈 스마트팜 커리큘럼 & 단방향 누적 진행 (`src/data/lessons.ts`, `src/engine/codeComposer.ts`, `src/App.tsx`)
- **표준 핀맵**: 빨간 LED `D13` / 초록 LED `D12` / 노란 LED `D11` / 능동형 부저 `D7` / 토양 수분 센서 `A0` / L9110S 모터드라이버 `D5(A-IA)·D6(A-IB)`
- **9개 모듈 구성** *(모듈 01 이론은 강사 슬라이드로 진행, 피코 클래스는 모듈 02부터 시작)*:
  1. `mod02-arduino-start`: **모듈 02. 아두이노 시작하기** (`5V`/`GND` 전원 줄 유연 판별 — 합선 없이 서로 다른 가로 전원 줄이면 100% 통과)
  2. `mod03-1-red-led`: **모듈 03-1. 빨간 LED 켜기 (기본)** (`D13` + `220Ω` 직접 연결·점등 테스트)
  3. `mod03-2-green-led`: **모듈 03-2. 미션 1: 초록 LED 추가 (`D12`)** (`const int GREEN =   ;`, `digitalWrite(   ,   );` 빈칸 채우기)
  4. `mod03-3-yellow-led`: **모듈 03-3. 미션 2: 노란 LED 직접 추가 (`D11`)** (코드 4곳 직접 작성)
  5. `mod04-soil-sensor`: **모듈 04. 수분 센서 읽기 & 보정** (`A0`, `DRY`/`WET` 측정, `map()`·`constrain()` `%` 변환)
  6. `mod05-1-buzzer-sound`: **모듈 05-1. 피에조 부저 소리내기** (`D7` 단독 소리 테스트)
  7. `mod05-2-dry-alert`: **모듈 05-2. 흙이 마르면 알리기 (기준치 미션)** (`DRY`/`WET`/`LIMIT` `if`문 적용 + 초록 LED `D12` 도전 미션)
  8. `mod06-water-pump`: **모듈 06. 펌프로 물 주기** (L9110S `D5·D6` + 워터펌프, `pumpOn()` 2초 급수 + `WAIT_TIME` 5초 대기)
  9. `mod07-my-crop-project`: **모듈 07. [개인 프로젝트] 우리 작물 맞춤 화분** (농사로·AI 조사 기록 주석 반영, `LIMIT` 직접 수정 및 과습 시 노란 LED 조건문 도전)
- **수업 진행 규칙**:
  - **기본 빈 배선 유지**: 모든 모듈은 기본 진입 시 전선 미연결 상태이며, 단계 이동 시에도 `initialWires`를 자동 주입하지 않고 앞 단계 배선 상태(비어 있으면 0개 그대로)를 유지.
  - **단방향 누적 진행 & `이론` 탭 자동 선택**: 수업 진행 중 이전 단계 복귀 차단(`disabled` + `(완료 · 잠금)`). 다음 단계로 이동 시 오른쪽 패널은 **항상 `이론` 탭**이 자동 선택됨.
  - **단계별 상태 기록(`stepRecords`) & 작성 코드 보존 누적**: `[다음 단계]` 이동 시 해당 단계의 회로 판별 결과와 코드 완성 여부를 `stepRecords`에 기록해 `판별` 탭에 표시. 필수 모듈 코드는 계속 누적되며, 미션 1·2 등에서 학생이 실제로 작성한 유효 구문(선언·`pinMode`·`digitalWrite`, 부분 작성 포함)은 이후 모든 단계에서 그대로 보존되고 건너뛴 미션 빈칸은 미반영.

---

## 8. 실시간 동기화 & 생기부 세특 DB (`supabase/schema.sql`, `supabaseClassroom.ts`)

### 8.1 Supabase Realtime Broadcast (Zero-dependency WebSocket + 동일 브라우저 탭 `BroadcastChannel` 폴백)
- 접속: `wss://<project>.supabase.co/realtime/v1/websocket?apikey=<anonKey>&vsn=1.0.0` (Supabase 미설정 시 같은 브라우저 탭 간 `BroadcastChannel` 자동 폴백)
- 채널 토픽: `realtime:smartfarm-<roomCode>`
- **수업 방 연결 vs 시연 방송(`isDemoLive`) 분리**:
  - `teacher_state` (`lessonId`, `isDemoLive`, `reason`): 강사가 방송 `ON`(시연 중)일 때 다음 모듈로 이동하면 학생의 회로·코드를 **그대로 유지**한 채 강제 단계 이동(미션에서 변경한 코드·상수는 `composeCumulativeCode()`로 보존). 방송 `OFF`(실습/미션 시간)로 전환해도 WebSocket 연결은 유지되어 학생 현황 대시보드가 계속 갱신됨.
  - **늦게 입장 · 재입장 자동 동기화**: 학생이 `join`을 전송하면 강사가 즉시 `sync_reply`를 회신해 `isDemoLive`와 무관하게 현재 진행 중인 모듈로 이동. 학생의 작업 상태는 `sessionStorage`(`pico_student_state_v1:<room>:<studentId>`)에 자동 백업되어 재입장 시 회로·코드가 복원됨.
  - `student_status`: 학생별 현재 모듈, 회로 완성도(`%`), 합선 여부, 코드 수정 줄 수, 시뮬레이션 실행 상태, 접속 상태를 강사 실시간 현황 대시보드로 전송.
  - `collect_now`: 강사가 **`[기록 일괄 수집]`** 클릭 시 접속 중인 미션·프로젝트 단계 학생들의 상태를 자동 저장.
- **학생 모드 UI 잠금**: 학생 화면에서는 `ClassroomModal` 팝업, 모드 전환 토글, 일반 `과제 제출` 버튼이 모두 비노출되며, 상단 배너에 강사 상태(`선생님 시연 중` / `학생 실습 · 미션 시간`)만 표시. 마지막 모듈(`mod07-my-crop-project`)에서만 학생용 **`[프로젝트 완료 저장]`** 버튼을 제공.

### 8.2 미션·프로젝트 자동 저장 & 생기부 세특 DB (`supabase/schema.sql`)
- **자동 저장 대상 (`SAVE_TARGET_IDS`)**: 미션 1(`mod03-2-green-led`), 미션 2(`mod03-3-yellow-led`), 기준치 미션(`mod05-2-dry-alert`), 개인 프로젝트(`mod07-my-crop-project`)만 DB 저장 (일반 모듈은 회로 연결 연습용으로 실시간 현황에만 표시).
- **저장 시점**: 본인 `[다음 단계]`(`본인이동`), 강사 강제 이동(`강사전환`), 강사 `[기록 일괄 수집]`(`일괄수집`), `mod07` 학생 **`[프로젝트 완료 저장]`**(`본인완료`).
- **저장 내용**: 판별 점수(`score`, `passed_rules/total_rules`, `has_short_circuit`), 코드 원문(`code`), 시작 코드 대비 변경된 줄 diff 요약(`summarizeCodeDiff()` → `reflection` 필드에 전환 구분과 함께 기록, 별도 DB 스키마 변경 불필요), 회로(`parts_json`, `wires_json`).
- **강사 대시보드 (`ClassroomModal.tsx`)**: `[실시간 학생 현황]`(접속 수, 모듈 일치 수, 평균 완성도, 합선 경고 KPI, 모듈별 분포, 실시간 학생 표) · `[미션·프로젝트 저장 기록]`(모듈 필터, 회로 열기, CSV 다운로드) 2탭으로 구성. (Supabase URL/키 설정 UI 제거, 환경변수로만 관리)
- **종합 루브릭 수준 산출**: 회로 완성도와 퀴즈 점수의 평균이 85점 이상(합선 없음) → `상`, 50점 이상 → `중`, 미만 → `하`
- **세특 참고 초안(`rubric_summary`) 자동 생성**: 전환 구분, 완료 차시, 회로 완성도, 코드 변경 줄 수, 퀴즈 정답률, 시뮬레이션 검증 횟수, 성취 수준을 조합해 **UTF-8 BOM 엑셀(CSV)**로 내보내기

---

## 9. 로컬 실행 및 Vercel + Supabase 배포 절차

### 9.1 로컬 개발
```bash
npm install
cp .env.example .env.local   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력 (선택)
npm run dev                  # http://localhost:5173 (학생용), /teacher (강사용)
npm run build                # TypeScript 검사 + dist/ 프로덕션 빌드
```

### 9.2 클라우드 배포 (Vercel + Supabase)
1. **Supabase**: 새 프로젝트 생성 → SQL Editor에서 `supabase/schema.sql` 실행 → `Project Settings → API`에서 URL과 anon key 확인
2. **Vercel**: GitHub 저장소 연결 → Framework Preset `Vite` → Environment Variables에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 추가 → Deploy (`vercel.json`이 `/teacher` SPA 라우팅 자동 처리)
