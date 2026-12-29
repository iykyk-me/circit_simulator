import { Lesson, PlacedPart } from '../types/circuit';
import { getPartDefinition } from '../parts/catalog';
import { getTransformedPinPos } from '../engine/geometry';

/**
 * Aligns a component's anchor pin precisely onto a target breadboard hole (0px error).
 */
function placeOnBreadboard(
  bb: PlacedPart,
  partBase: Omit<PlacedPart, 'x' | 'y'>,
  anchorPinId: string,
  holePinId: string
): PlacedPart {
  const bbDef = getPartDefinition(bb.type);
  const partDef = getPartDefinition(partBase.type);
  const holePin = bbDef?.pins.find((p) => p.id === holePinId);
  const anchorPin = partDef?.pins.find((p) => p.id === anchorPinId);
  if (!bbDef || !partDef || !holePin || !anchorPin) {
    return { ...partBase, x: bb.x, y: bb.y };
  }
  const holePos = getTransformedPinPos(bb, bbDef, holePin.x, holePin.y);
  const originPart: PlacedPart = { ...partBase, x: 0, y: 0 };
  const pinOffset = getTransformedPinPos(originPart, partDef, anchorPin.x, anchorPin.y);
  return {
    ...partBase,
    x: Math.round((holePos.x - pinOffset.x) * 10) / 10,
    y: Math.round((holePos.y - pinOffset.y) * 10) / 10,
  };
}

const STD_UNO: PlacedPart = { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 };
const STD_BB: PlacedPart = { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 };
const ANS_BUZZER = placeOnBreadboard(
  STD_BB,
  { id: 'buz-1', type: 'buzzer', label: '피에조 부저 (능동형)', rotation: 0 },
  'POS',
  'L_4_h'
);
const ANS_BLUE_LED = placeOnBreadboard(
  STD_BB,
  { id: 'led-blue-1', type: 'led-blue', label: '5mm LED (파랑)', rotation: 0 },
  'CATHODE',
  'L_14_f'
);
const ANS_RES_BLUE = placeOnBreadboard(
  STD_BB,
  { id: 'res-blue-1', type: 'resistor-220', label: '막대저항 220Ω (파랑)', rotation: 90 },
  'P1',
  'L_14_g'
);
const ANS_YELLOW_LED = placeOnBreadboard(
  STD_BB,
  { id: 'led-yellow-1', type: 'led-yellow', label: '5mm LED (노랑)', rotation: 0 },
  'CATHODE',
  'L_20_f'
);
const ANS_RES_YELLOW = placeOnBreadboard(
  STD_BB,
  { id: 'res-yellow-1', type: 'resistor-220', label: '막대저항 220Ω (노랑)', rotation: 90 },
  'P1',
  'L_20_g'
);
const ANS_RED_LED = placeOnBreadboard(
  STD_BB,
  { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', rotation: 0 },
  'CATHODE',
  'L_26_f'
);
const ANS_RESISTOR = placeOnBreadboard(
  STD_BB,
  { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω (빨강)', rotation: 90 },
  'P1',
  'L_26_g'
);
const ANS_SOIL: PlacedPart = { id: 'soil-1', type: 'soil-moisture', label: '토양 수분 센서', x: 360, y: 45 };
const ANS_DRV: PlacedPart = { id: 'drv-1', type: 'l9110s-driver', label: 'L9110S 드라이버', x: 390, y: 295 };
const ANS_PUMP: PlacedPart = { id: 'pump-1', type: 'water-pump', label: '워터펌프 (점퍼선형)', x: 505, y: 315 };

const ALL_LED_ANSWER_WIRES = [
  { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_0', color: '#EF4444' },
  { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_0', color: '#1E293B' },
  { id: 'w-gnd-rail', fromPartId: 'bb-1', fromPinId: 'T_NEG_1', toPartId: 'bb-1', toPinId: 'B_NEG_1', color: '#1E293B' },
  { id: 'w-d9', fromPartId: 'uno-1', fromPinId: 'D9', toPartId: 'bb-1', toPinId: 'L_16_j', color: '#3B82F6' },
  { id: 'w-d10', fromPartId: 'uno-1', fromPinId: 'D10', toPartId: 'bb-1', toPinId: 'L_22_j', color: '#EAB308' },
  { id: 'w-d11', fromPartId: 'uno-1', fromPinId: 'D11', toPartId: 'bb-1', toPinId: 'L_28_j', color: '#EF4444' },
];

const BUZZER_ANSWER_WIRES = [
  { id: 'w-buz-pos', fromPartId: 'uno-1', fromPinId: 'D12', toPartId: 'bb-1', toPinId: 'L_4_j', color: '#A855F7' },
  { id: 'w-buz-neg', fromPartId: 'bb-1', fromPinId: 'L_8_j', toPartId: 'bb-1', toPinId: 'B_NEG_5', color: '#1E293B' },
];

const ALL_LED_RULES = [
  {
    id: 'led-blue-anode',
    description: '아두이노 D9 → 파란 LED (+) (220Ω 저항 직렬)',
    hint: 'D9와 파란 LED(+)를 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
    endpoints: [
      { partType: 'arduino-uno', pinIds: ['D9'] },
      { partType: 'led-blue', pinIds: ['ANODE'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    minSeriesResistanceOhms: 100,
  },
  {
    id: 'led-blue-cathode',
    description: '파란 LED (-) → (220Ω 저항) → GND',
    hint: '파란 LED(-)를 GND에 연결하세요.',
    endpoints: [
      { partType: 'led-blue', pinIds: ['CATHODE'] },
      { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
  },
  {
    id: 'led-yellow-anode',
    description: '아두이노 D10 → 노란 LED (+) (220Ω 저항 직렬)',
    hint: 'D10과 노란 LED(+)를 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
    endpoints: [
      { partType: 'arduino-uno', pinIds: ['D10'] },
      { partType: 'led-yellow', pinIds: ['ANODE'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    minSeriesResistanceOhms: 100,
  },
  {
    id: 'led-yellow-cathode',
    description: '노란 LED (-) → (220Ω 저항) → GND',
    hint: '노란 LED(-)를 GND에 연결하세요.',
    endpoints: [
      { partType: 'led-yellow', pinIds: ['CATHODE'] },
      { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
  },
  {
    id: 'led-red-anode',
    description: '아두이노 D11 → 빨간 LED (+) (220Ω 저항 직렬)',
    hint: 'D11과 빨간 LED(+)를 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
    endpoints: [
      { partType: 'arduino-uno', pinIds: ['D11'] },
      { partType: 'led-red', pinIds: ['ANODE'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    minSeriesResistanceOhms: 100,
  },
  {
    id: 'led-red-cathode',
    description: '빨간 LED (-) → (220Ω 저항) → GND',
    hint: '빨간 LED(-)를 GND에 연결하세요.',
    endpoints: [
      { partType: 'led-red', pinIds: ['CATHODE'] },
      { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
    ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
  },
];

const INITIAL_3LED_PARTS: PlacedPart[] = [
  { id: 'res-blue-1', type: 'resistor-220', label: '막대저항 220Ω (파랑)', x: 520, y: 155 },
  { id: 'led-blue-1', type: 'led-blue', label: '5mm LED (파랑)', x: 605, y: 95 },
  { id: 'res-yellow-1', type: 'resistor-220', label: '막대저항 220Ω (노랑)', x: 520, y: 205 },
  { id: 'led-yellow-1', type: 'led-yellow', label: '5mm LED (노랑)', x: 605, y: 145 },
  { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω (빨강)', x: 520, y: 255 },
  { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 605, y: 195 },
];

const KIT_PART_TYPES = [
  'arduino-uno',
  'breadboard-half',
  'resistor-220',
  'led-red',
  'led-green',
  'led-yellow',
  'led-blue',
  'led-white',
  'soil-moisture',
  'buzzer',
  'l9110s-driver',
  'water-pump',
  'battery-9v',
];

export const DEFAULT_LESSONS: Lesson[] = [
  // =========================================================================
  // 모듈 02: 아두이노 시작하기 (1차시 · 16분)
  // =========================================================================
  {
    id: 'mod02-arduino-start',
    courseName: '스마트팜 3차시 · 1차시',
    title: '모듈 02. 아두이노 시작하기',
    subtitle: 'UNO 입출력 핀 · 브레드보드 연결 구조 · 전원 분배 연습',
    description:
      '아두이노 UNO의 입력 핀(A5)과 출력 핀(D5~D12), 브레드보드 내부 연결 구조를 익힙니다. 아두이노 5V와 GND를 브레드보드 상단 전원 레일(+ / -)에 연결하고 [코드 실행]으로 시리얼 모니터를 확인해 보세요.',
    answerVersion: 4,
    theory: [
      {
        id: 't02-1',
        title: '1. 아두이노 UNO의 입력 핀과 출력 핀',
        body: '• 입력(아날로그 A0~A5): 토양 수분 센서(A5)처럼 연속적인 센서 값을 읽습니다.\n• 출력(디지털 D5~D12): LED(D9·D10·D11), 부저(D12), 모터드라이버(D5·D6)를 켜고 끕니다.\n• 전원(5V · GND): 부품에 전기를 공급하는 (+)/(−) 단자입니다.',
      },
      {
        id: 't02-2',
        title: '2. 브레드보드의 연결 구조',
        body: '• 중앙 구멍(a~e / f~j): 세로 5칸이 한 묶음으로 연결되어 있습니다.\n• 가운데 홈: 위쪽(a~e)과 아래쪽(f~j)은 서로 끊어져 있습니다.\n• 위·아래 전원 줄(+ 빨강 / − 파랑): 가로로 길게 연결되어 전원 분배에 사용합니다.',
        tip: '캔버스에서 브레드보드 구멍에 마우스를 올리면 내부 연결 줄이 하이라이트됩니다.',
      },
      {
        id: 't02-3',
        title: '3. 실물 업로드 준비 4단계 & CH340 드라이버',
        body: '1) USB 케이블로 PC와 보드 연결 → 2) 보드: Arduino Uno 선택 → 3) 포트: COM 번호 선택 → 4) 업로드 버튼 클릭.\n포트가 보이지 않으면 장치 관리자(COM & LPT)에서 USB-SERIAL CH340 여부를 확인하고 CH341SER.EXE 드라이버를 설치합니다.',
        links: [
          {
            label: '아두이노 IDE 다운로드',
            url: 'https://www.arduino.cc/en/software/',
          },
          {
            label: '아두이노 윈도우 드라이버 (CH340)',
            url: 'https://www.wch-ic.com/downloads/CH341SER_EXE.html',
          },
        ],
        tip: '상단 [실물 연결] 버튼에서 브라우저로 바로 보드를 연결하거나 .hex 파일을 업로드할 수 있습니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r02-1',
        domain: '회로 설계',
        high: '브레드보드 전원 레일(+/-) 구조를 이해하고 아두이노 5V·GND를 합선 없이 정확히 연결함',
        mid: '안내를 참고해 5V와 GND 전원 분배를 완성함',
        low: '전원 레일 연결 방향이나 위치를 혼동해 추가 안내가 필요함',
      },
    ],
    quiz: [
      {
        id: 'q02-1',
        rubricDomain: '개념 이해',
        question: '브레드보드 중앙 영역(a~e, f~j)의 내부 연결 구조로 옳은 것은?',
        options: [
          '세로 5칸씩 한 묶음으로 연결되어 있고, 가운데 홈 위아래는 끊어져 있다',
          '가로 30칸 전체가 한 줄로 모두 연결되어 있다',
          '가운데 홈을 가로질러 위아래 10칸이 하나로 연결되어 있다',
          '구멍끼리는 내부에서 전혀 연결되어 있지 않다',
        ],
        answerIndex: 0,
        explanation: '브레드보드 중앙은 세로 5칸씩 연결되며, 가운데 홈을 기준으로 위아래는 분리되어 있습니다.',
      },
      {
        id: 'q02-2',
        rubricDomain: '개념 이해',
        question: '아두이노 UNO에서 토양 수분 센서 값을 읽을 때 주로 사용하는 입력 핀은?',
        options: ['D11 디지털 핀', 'A5 아날로그 핀', 'GND 핀', '5V 전원 핀'],
        answerIndex: 1,
        explanation: '아날로그 A5 핀은 센서의 연속적인 전압 변화를 0~1023 숫자로 읽어올 수 있습니다.',
      },
    ],
    availablePartTypes: ['arduino-uno', 'breadboard-half'],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 },
    ],
    answerWires: [
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
    ],
    rules: [
      {
        id: 'bb-5v',
        description: '[전원] 아두이노 5V → 브레드보드 전원 줄',
        hint: '아두이노 하단 5V 핀에서 브레드보드 가로 전원 줄(+ / − 중 한 줄)로 점퍼선을 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['5V'] },
          { partType: 'breadboard-half', pinIds: ['T_POS_1', 'T_NEG_1', 'B_POS_1', 'B_NEG_1'] },
        ],
      },
      {
        id: 'bb-gnd',
        description: '[전원] 아두이노 GND → 브레드보드 전원 줄',
        hint: '아두이노 GND 핀에서 5V와 다른 브레드보드 가로 전원 줄로 점퍼선을 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
          { partType: 'breadboard-half', pinIds: ['T_NEG_1', 'T_POS_1', 'B_NEG_1', 'B_POS_1'] },
        ],
      },
    ],
    exampleCode: `// [모듈 02] 아두이노 시작하기 - 연결 & 시리얼 모니터 테스트
void setup() {
  Serial.begin(9600);
  Serial.println("아두이노 준비 완료! 브레드보드 전원 연결을 확인해 보세요.");
}

void loop() {
  Serial.println("UNO 정상 작동 중...");
  delay(1000);
}`,
  },

  // =========================================================================
  // 모듈 03-1: 빨간 LED 켜기 (1차시 · 기본 연결 & 테스트 확인)
  // =========================================================================
  {
    id: 'mod03-1-red-led',
    courseName: '스마트팜 3차시 · 1차시',
    title: '모듈 03-1. 빨간 LED 켜기 (기본)',
    subtitle: '빨간 LED(D11) + 220Ω 저항 직접 배선 · HIGH/LOW 점등 테스트',
    description:
      '빨간 LED의 긴 다리(+) → 아두이노 D11, 짧은 다리(-) → 220Ω 저항 → GND로 직접 연결해 보세요. (저항은 + 쪽이나 - 쪽 어느 쪽에 직렬 연결해도 됩니다.) 배선 판별 100%를 확인한 뒤 [코드 실행]으로 빨간 LED가 0.5초마다 깜빡이는지 테스트합니다.',
    theory: [
      {
        id: 't03-1',
        title: '1. 빨간 LED 배선과 극성',
        body: '• 긴 다리(+) → D11\n• 짧은 다리(−) → 220Ω 저항 → GND\n(220Ω 저항은 긴 다리(+) 쪽이나 짧은 다리(−) 쪽 어느 쪽에 직렬 연결해도 똑같이 보호됩니다.)\n다리 방향이 바뀌면 전류가 흐르지 않아 불이 켜지지 않습니다.',
        tip: 'LED를 클릭한 뒤 [F] 키(좌우 반전)로 다리 방향을 바꿀 수 있습니다.',
      },
      {
        id: 't03-2',
        title: '2. HIGH · LOW · delay(ms)',
        body: '• HIGH: 전기 켜기 (5V 출력)\n• LOW: 전기 끄기 (0V 출력)\n• delay(500): 500ms(0.5초) 동안 기다리기',
      },
    ],
    rubricCriteria: [
      {
        id: 'r03-1',
        domain: '회로 설계',
        high: '빨간 LED 극성과 220Ω 저항을 올바르게 구분해 D11·GND 회로를 직접 완성하고 점등을 확인함',
        mid: '피드백을 참고해 LED 방향 또는 저항 연결을 수정해 완성함',
        low: '기본 LED 배선 완성에 추가 지도가 필요함',
      },
    ],
    quiz: [
      {
        id: 'q03-1',
        rubricDomain: '개념 이해',
        question: 'LED 회로에 220Ω 저항을 직렬로 연결하는 가장 큰 이유는 무엇인가요?',
        options: [
          'LED의 빛 색깔을 바꾸기 위해서',
          '과전류가 흘러 LED가 손상되는 것을 막기 위해서',
          '아두이노 USB 전원을 끄기 위해서',
          '점멸 속도를 빠르게 만들기 위해서',
        ],
        answerIndex: 1,
        explanation: '5V 전압이 LED에 바로 걸리면 과전류로 손상될 수 있으므로 220Ω 저항으로 전류를 제한합니다.',
      },
      {
        id: 'q03-2',
        rubricDomain: '회로 설계',
        question: '5mm LED의 짧은 다리(−)는 어디에 연결해야 하나요?',
        options: ['아두이노 5V', '아두이노 A5', 'GND(또는 브레드보드 − 줄)', '아두이노 D11'],
        answerIndex: 2,
        explanation: 'LED의 짧은 다리(−, 캐소드)는 항상 GND 쪽으로 연결합니다.',
      },
    ],
    availablePartTypes: ['arduino-uno', 'breadboard-half', 'resistor-220', 'led-red'],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 520, y: 195 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 605, y: 135 },
    ],
    answerVersion: 3,
    answerParts: [STD_UNO, STD_BB, ANS_RESISTOR, ANS_RED_LED],
    answerWires: [
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_0', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_0', color: '#1E293B' },
      { id: 'w-gnd-rail', fromPartId: 'bb-1', fromPinId: 'T_NEG_1', toPartId: 'bb-1', toPinId: 'B_NEG_1', color: '#1E293B' },
      { id: 'w-d11', fromPartId: 'uno-1', fromPinId: 'D11', toPartId: 'bb-1', toPinId: 'L_28_j', color: '#EF4444' },
    ],
    rules: [
      {
        id: 'led-red-anode',
        description: '아두이노 D11 → 빨간 LED (+) (220Ω 저항 직렬)',
        hint: 'D11과 빨간 LED 긴 다리(+)를 연결하세요. 220Ω 저항은 (+) 또는 (-) 다리 어느 쪽이든 직렬로 연결하면 됩니다.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D11'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-red-cathode',
        description: '빨간 LED (-) → (220Ω 저항) → GND',
        hint: '빨간 LED의 짧은 다리(-)를 220Ω 저항을 거쳐 브레드보드 - 줄(GND)에 연결하세요. (저항을 + 쪽에 두었다면 바로 GND 연결)',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [코드 01] HIGH 와 LOW 로 빨간 LED 켜고 끄기
const int LED = 11;

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH); // 켜기
  Serial.println("빨간 LED ON");
  delay(500);
  digitalWrite(LED, LOW);  // 끄기
  Serial.println("빨간 LED OFF");
  delay(500);
}`,
  },

  // =========================================================================
  // 모듈 03-2: 미션 1 — 초록 LED 추가 (D12)
  // =========================================================================
  {
    id: 'mod03-2-green-led',
    courseName: '스마트팜 3차시 · 1차시',
    title: '모듈 03-2. 미션 1: 파란 LED 추가 (D9)',
    subtitle: '파란 LED(D9) + 220Ω 저항 추가 · 코드 빈칸 채우기',
    description:
      '기존 D11 빨간 LED는 그대로 두고, 좌측 부품함에서 파란 LED와 220Ω 저항을 꺼내 D9와 GND에 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬 연결!) 코드의 ①~③ 주석을 채워 빨강·파랑 LED가 함께 깜빡이는지 확인합니다.',
    theory: [
      {
        id: 't03m1-1',
        title: '미션 1: 파란 LED 회로 추가 (D9)',
        body: '• 파란 LED 긴 다리(+) → D9\n• 파란 LED 짧은 다리(−) → 220Ω 저항 → GND (브레드보드 − 줄 활용)\n(220Ω 저항은 + 쪽이나 − 쪽 어느 쪽에 직렬 연결해도 통과됩니다.)\n코드에서 ① 핀 번호(BLUE = 9), ② 파랑 켜기(HIGH), ③ 파랑 끄기(LOW)를 완성하세요.',
        tip: 'GND 구멍이 모자라면 브레드보드 파란색(−) 가로 줄에 함께 꽂으면 모두 연결됩니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r03m1-1',
        domain: '회로 설계',
        high: '기존 빨간 LED(D11)를 유지한 채 파란 LED(D9)와 220Ω 저항을 극성 오류 없이 추가함',
        mid: '피드백을 보고 파란 LED 극성 또는 저항 연결을 수정함',
        low: '파란 LED 추가 배선에 도움이 필요함',
      },
    ],
    quiz: [
      {
        id: 'q03m1-1',
        rubricDomain: '코드 응용',
        question: 'D9 핀에 연결한 파란 LED(BLUE)를 켜기 위해 setup()과 loop()에 필요한 함수 조합은?',
        options: [
          'pinMode(BLUE, OUTPUT) / digitalWrite(BLUE, HIGH)',
          'pinMode(BLUE, INPUT) / analogRead(BLUE)',
          'Serial.begin(9) / delay(9)',
          'pinMode(BLUE, OUTPUT) / digitalWrite(BLUE, LOW)',
        ],
        answerIndex: 0,
        explanation: 'pinMode(..., OUTPUT)으로 출력 모드를 설정하고 digitalWrite(..., HIGH)로 불을 켭니다.',
      },
    ],
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-red',
      'led-blue',
    ],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 520, y: 195 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 605, y: 135 },
    ],
    answerVersion: 3,
    answerParts: [STD_UNO, STD_BB, ANS_RESISTOR, ANS_RED_LED],
    answerWires: [
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_0', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_0', color: '#1E293B' },
      { id: 'w-gnd-rail', fromPartId: 'bb-1', fromPinId: 'T_NEG_1', toPartId: 'bb-1', toPinId: 'B_NEG_1', color: '#1E293B' },
      { id: 'w-d11', fromPartId: 'uno-1', fromPinId: 'D11', toPartId: 'bb-1', toPinId: 'L_28_j', color: '#EF4444' },
    ],
    rules: [
      {
        id: 'led-red-anode',
        description: '[기본] 아두이노 D11 → 빨간 LED (+) (220Ω 저항 직렬)',
        hint: '아두이노 D11과 빨간 LED 긴 다리(+)를 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D11'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-red-cathode',
        description: '[기본] 빨간 LED (-) → (220Ω 저항) → GND',
        hint: '빨간 LED의 짧은 다리(-)를 GND(또는 브레드보드 전원 줄)에 연결하세요.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'led-blue-anode',
        description: '[미션 1] 아두이노 D9 → 파란 LED (+) (220Ω 저항 직렬)',
        hint: '좌측 부품함에서 파란 LED와 220Ω 저항을 꺼내 D9 핀과 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D9'] },
          { partType: 'led-blue', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-blue-cathode',
        description: '[미션 1] 파란 LED (-) → (220Ω 저항) → GND',
        hint: '파란 LED의 짧은 다리(-)를 브레드보드 - 줄(GND)에 연결하세요.',
        endpoints: [
          { partType: 'led-blue', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [미션 1] 파란 LED(D9) 빈칸 채우기
const int LED = 11;    // 기본 빨간 LED
const int BLUE =   ;   // ① 파란 LED 핀 번호 (9)를 빈칸에 채워 보세요!

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);
  pinMode(BLUE, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  // ② 빈칸에 파란 LED 핀 이름과 켜기(HIGH)를 채워 보세요!
  digitalWrite(     ,     );
  delay(500);

  digitalWrite(LED, LOW);
  // ③ 빈칸에 파란 LED 핀 이름과 끄기(LOW)를 채워 보세요!
  digitalWrite(     ,     );
  delay(500);
}`,
  },

  // =========================================================================
  // 모듈 03-3: 미션 2 — 노란 LED 직접 추가 (D11)
  // =========================================================================
  {
    id: 'mod03-3-yellow-led',
    courseName: '스마트팜 3차시 · 1차시',
    title: '모듈 03-3. 미션 2: 노란 LED 직접 추가 (D10)',
    subtitle: '노란 LED(D10) + 220Ω 저항 추가 · 코드 4곳(핀 정의·pinMode·켜기·끄기) 직접 작성',
    description:
      '빨강(D11)·파랑(D9) LED에 이어 좌측 부품함에서 노란 LED와 220Ω 저항을 꺼내 D10과 GND에 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬 연결!) 미션 1 코드를 참고해 코드 4곳(핀 정의, pinMode, 켜기, 끄기)을 직접 작성해 3색 LED를 모두 켜 보세요!',
    theory: [
      {
        id: 't03m2-1',
        title: '미션 2: 노란 LED 직접 추가 (D10)',
        body: '• 노란 LED 긴 다리(+) → D10\n• 노란 LED 짧은 다리(−) → 220Ω 저항 → GND (저항 위치는 +/− 어느 쪽이든 직렬)\n코드 4곳을 직접 작성해 보세요:\n1) 핀 정의 (const int YELLOW = 10;)\n2) pinMode(YELLOW, OUTPUT);\n3) 켜기 (digitalWrite(YELLOW, HIGH);)\n4) 끄기 (digitalWrite(YELLOW, LOW);)',
      },
    ],
    rubricCriteria: [
      {
        id: 'r03m2-1',
        domain: '코드 응용',
        high: '핀 정의·pinMode·HIGH/LOW 4단계를 스스로 작성하고 3색 LED 회로를 모두 완성함',
        mid: '미션 1 코드를 참고해 노란 LED 회로와 코드를 완성함',
        low: '디지털 출력 코드 4단계 구조 이해를 보충함',
      },
    ],
    quiz: [
      {
        id: 'q03m2-1',
        rubricDomain: '코드 응용',
        question: '새 LED(D10)를 코드에 추가할 때 반드시 작성해야 하는 4가지 요소가 아닌 것은?',
        options: [
          '핀 번호 정의 (const int YELLOW = 10;)',
          '출력 모드 설정 (pinMode(YELLOW, OUTPUT);)',
          '켜기·끄기 명령 (digitalWrite HIGH / LOW)',
          '아날로그 읽기 명령 (analogRead(YELLOW);)',
        ],
        answerIndex: 3,
        explanation: 'LED는 디지털 출력 부품이므로 analogRead가 아닌 pinMode(OUTPUT)과 digitalWrite를 사용합니다.',
      },
    ],
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-red',
      'led-blue',
      'led-yellow',
    ],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 520, y: 195 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 605, y: 135 },
    ],
    answerVersion: 3,
    answerParts: [STD_UNO, STD_BB, ANS_RESISTOR, ANS_RED_LED],
    answerWires: [
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_0', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_0', color: '#1E293B' },
      { id: 'w-gnd-rail', fromPartId: 'bb-1', fromPinId: 'T_NEG_1', toPartId: 'bb-1', toPinId: 'B_NEG_1', color: '#1E293B' },
      { id: 'w-d11', fromPartId: 'uno-1', fromPinId: 'D11', toPartId: 'bb-1', toPinId: 'L_28_j', color: '#EF4444' },
    ],
    rules: [
      {
        id: 'led-red-anode',
        description: '[기본] 아두이노 D11 → 빨간 LED (+) (220Ω 저항 직렬)',
        hint: '아두이노 D11과 빨간 LED(+)를 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D11'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-red-cathode',
        description: '[기본] 빨간 LED (-) → (220Ω 저항) → GND',
        hint: '빨간 LED(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'led-blue-anode',
        description: '[미션 1] 아두이노 D9 → 파란 LED (+) (220Ω 저항 직렬)',
        hint: '파란 LED(+)가 D9에 연결되어 있는지 확인하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D9'] },
          { partType: 'led-blue', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-blue-cathode',
        description: '[미션 1] 파란 LED (-) → (220Ω 저항) → GND',
        hint: '파란 LED(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'led-blue', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'led-yellow-anode',
        description: '[미션 2] 아두이노 D10 → 노란 LED (+) (220Ω 저항 직렬)',
        hint: '좌측 부품함에서 노란 LED와 220Ω 저항을 꺼내 D10 핀과 연결하세요. (저항은 + 또는 - 어느 쪽이든 직렬)',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D10'] },
          { partType: 'led-yellow', pinIds: ['ANODE'] },
        ],
        minSeriesResistanceOhms: 100,
      },
      {
        id: 'led-yellow-cathode',
        description: '[미션 2] 노란 LED (-) → (220Ω 저항) → GND',
        hint: '노란 LED의 짧은 다리(-)를 브레드보드 - 줄(GND)에 연결하세요.',
        endpoints: [
          { partType: 'led-yellow', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [미션 2] 노란 LED(D10) 코드 4곳 직접 작성하기
const int LED = 11;    // 빨간 LED
const int BLUE = 9;    // 파란 LED
// 1) 여기에 노란 LED 핀 번호(10)를 직접 정의하세요!

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);
  pinMode(BLUE, OUTPUT);
  // 2) 여기에 노란 LED pinMode를 직접 작성하세요!
}

void loop() {
  digitalWrite(LED, HIGH);
  digitalWrite(BLUE, HIGH);
  // 3) 여기에 노란 LED 켜기 코드를 직접 작성하세요!
  delay(500);

  digitalWrite(LED, LOW);
  digitalWrite(BLUE, LOW);
  // 4) 여기에 노란 LED 끄기 코드를 직접 작성하세요!
  delay(500);
}`,
  },

  // =========================================================================
  // 모듈 04: 수분 센서 읽기 & 보정 (2차시 · 20분)
  // =========================================================================
  {
    id: 'mod04-soil-sensor',
    courseName: '스마트팜 3차시 · 2차시',
    title: '모듈 04. 수분 센서 읽기 & 보정',
    subtitle: '3색 LED(파랑 D9·노랑 D10·빨강 D11) + 토양 수분 센서(A5) · map()으로 % 변환',
    description:
      '파랑(D9)·노랑(D10)·빨강(D11) LED 3개와 토양 수분 센서 모듈(VCC→5V, GND→GND, AO→A5)을 연결한 뒤 시리얼 모니터로 원시값을 확인하고, 수분(%)에 따라 3색 LED가 켜지는지 확인해 보세요.',
    theoryMedia: [
      {
        id: 'tm04-assembly',
        title: '실물 조립 가이드: 토양수분습도센서 연결 (1쪽)',
        kind: 'pdf',
        url: '/guides/smartfarm_assembly_guide.pdf#page=1&view=FitH',
      },
    ],
    theory: [
      {
        id: 't04-1',
        title: '1. 토양 수분 센서의 원리와 배선',
        body: '• 센서 모듈 VCC → 5V\n• 센서 모듈 GND → GND\n• 센서 모듈 AO → A5\n두 막대 사이를 흐르는 전기의 양을 0~1023 숫자로 변환해 아두이노로 보냅니다.',
        tip: '실물 실습 시 막대 부분만 물티슈나 흙에 대고, 위쪽 모듈 보드는 젖지 않게 주의하세요!',
      },
      {
        id: 't04-2',
        title: '2. 보정(DRY · WET)과 map() % 변환',
        body: '1) 공기 중(완전히 마름) 원시값 = DRY\n2) 물티슈/물속(완전히 젖음) 원시값 = WET\n3) int moisture = map(raw, DRY, WET, 0, 100);\n4) moisture = constrain(moisture, 0, 100);',
        tip: '시뮬레이터 우측 상단 수분 슬라이더를 0%(공기 중)와 100%(젖은 상태)로 옮겨 raw 값(950 / 250)을 직접 확인해 보세요.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r04-1',
        domain: '회로 설계',
        high: '토양 수분 센서의 VCC·GND·AO 핀을 정확히 연결하고 시리얼 모니터로 원시값을 확인함',
        mid: '피드백을 참고해 센서 배선을 완료함',
        low: '센서 전원/신호 연결을 완성하지 못함',
      },
      {
        id: 'r04-2',
        domain: '개념 이해',
        high: 'DRY·WET 측정값을 기반으로 map()과 constrain()을 사용해 0~100%로 변환하는 원리를 이해함',
        mid: '예제 코드를 실행해 원시값과 % 값의 변화를 관찰함',
        low: '아날로그 값과 % 변환의 관계를 추가로 확인함',
      },
    ],
    quiz: [
      {
        id: 'q04-1',
        rubricDomain: '개념 이해',
        question: '아두이노 UNO의 analogRead(A5)가 반환하는 값의 범위는?',
        options: ['0 ~ 1', '0 ~ 100', '0 ~ 1023', '0 ~ 9600'],
        answerIndex: 2,
        explanation: '아두이노 UNO는 10비트 아날로그 입력을 사용하므로 0~1023 사이의 숫자를 반환합니다.',
      },
      {
        id: 'q04-2',
        rubricDomain: '코드 응용',
        question: 'map(raw, DRY, WET, 0, 100) 뒤에 constrain(moisture, 0, 100)을 쓰는 이유는?',
        options: [
          '시리얼 통신 속도를 9600으로 맞추기 위해',
          '측정값이 DRY·WET 범위를 벗어나더라도 결과가 0~100% 안으로 유지되게 하기 위해',
          '센서 전원을 끄기 위해',
          'LED 밝기를 높이기 위해',
        ],
        answerIndex: 1,
        explanation: 'constrain()은 값이 0 미만이 되거나 100을 초과할 때 0~100 사이로 안전하게 고정해 줍니다.',
      },
    ],
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-blue',
      'led-yellow',
      'led-red',
      'soil-moisture',
    ],
    initialParts: [STD_UNO, STD_BB, ANS_SOIL, ...INITIAL_3LED_PARTS],
    answerVersion: 3,
    answerParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      ANS_RES_BLUE,
      ANS_BLUE_LED,
      ANS_RES_YELLOW,
      ANS_YELLOW_LED,
      ANS_RESISTOR,
      ANS_RED_LED,
    ],
    answerWires: [
      ...ALL_LED_ANSWER_WIRES,
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A5', color: '#F59E0B' },
    ],
    rules: [
      ...ALL_LED_RULES,
      {
        id: 'soil-vcc',
        description: '토양 수분 센서 VCC → 5V',
        hint: '센서 모듈의 VCC 핀을 브레드보드 + 줄(5V)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '토양 수분 센서 GND → GND',
        hint: '센서 모듈의 GND 핀을 브레드보드 - 줄(GND)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '토양 수분 센서 AO → 아두이노 A5',
        hint: '센서 모듈의 AO 핀을 아두이노 A5 핀에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A5'] },
        ],
      },
    ],
    exampleCode: `// [코드 02] 3색 LED(파랑 D9 · 노랑 D10 · 빨강 D11) + 토양 수분 센서(A5) % 변환
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조
const int SOIL = A5;
const int DRY = 950;        // 공기 중 (완전히 마름) 측정값
const int WET = 250;        // 물티슈 / 물속 (완전히 젖음) 측정값
const int LIMIT = 30;
const int OVER_LIMIT = 70;

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
}

void loop() {
  int raw = analogRead(SOIL); // 0~1023 원시값
  int moisture = map(raw, DRY, WET, 0, 100);
  moisture = constrain(moisture, 0, 100);

  Serial.print("원시값(raw): ");
  Serial.print(raw);
  Serial.print("  |  수분(%): ");
  Serial.print(moisture);
  Serial.println("%");

  if (moisture > OVER_LIMIT) { // 과습(충분)
    digitalWrite(LED_BLUE, HIGH);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_RED, LOW);
  } else if (moisture >= LIMIT) { // 적정
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_RED, LOW);
  } else { // 건조
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_RED, HIGH);
  }
  delay(500);
}`,
  },

  // =========================================================================
  // 모듈 05-1: 피에조 부저 소리내기 (2차시 · 단독 연결 & 소리 테스트)
  // =========================================================================
  {
    id: 'mod05-1-buzzer-sound',
    courseName: '스마트팜 3차시 · 2차시',
    title: '모듈 05-1. 피에조 부저 소리내기',
    subtitle: '능동형 피에조 부저(D12) 직접 배선 · HIGH/LOW 알림음 테스트',
    description:
      '능동형 피에조 부저의 + 다리(긴 다리, + 표시 쪽)를 아두이노 D12에, - 다리를 GND에 연결하세요. 배선 완료 후 [코드 실행]을 눌러 부저가 짧게 삑 소리를 내는지 테스트합니다.',
    theory: [
      {
        id: 't05-1',
        title: '1. 능동형 부저 배선 (+ → D12, − → GND)',
        body: '• 부저 +(긴 다리, 윗면 + 표시 쪽) → 아두이노 D12\n• 부저 − → GND\n능동형 부저는 내부에 발진 회로가 있어 전기(HIGH)만 주면 바로 소리가 납니다.',
        tip: '실물 수업에서 소리가 너무 크면 부저 구멍을 테이프로 반쯤 막아 소리 크기를 줄일 수 있어요.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r05-1',
        domain: '회로 설계',
        high: '능동형 부저의 +/− 극성을 정확히 구분해 D12·GND에 연결하고 알림음 동작을 확인함',
        mid: '안내를 보고 부저 핀 연결을 수정해 완성함',
        low: '부저 배선을 완성하지 못함',
      },
    ],
    quiz: [
      {
        id: 'q05-1',
        rubricDomain: '개념 이해',
        question: '능동형 피에조 부저에서 소리를 나게 하는 가장 간단한 아두이노 명령은?',
        options: [
          'analogRead(BUZZER)',
          'digitalWrite(BUZZER, HIGH)',
          'Serial.println(BUZZER)',
          'constrain(BUZZER, 0, 100)',
        ],
        answerIndex: 1,
        explanation: '능동형 부저는 digitalWrite(핀, HIGH)로 전기를 공급하기만 하면 즉시 소리가 납니다.',
      },
    ],
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-blue',
      'led-yellow',
      'led-red',
      'buzzer',
    ],
    initialParts: [
      STD_UNO,
      STD_BB,
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저 (능동형)', x: 520, y: 40 },
      ...INITIAL_3LED_PARTS,
    ],
    answerVersion: 3,
    answerParts: [
      STD_UNO,
      STD_BB,
      ANS_BUZZER,
      ANS_RES_BLUE,
      ANS_BLUE_LED,
      ANS_RES_YELLOW,
      ANS_YELLOW_LED,
      ANS_RESISTOR,
      ANS_RED_LED,
    ],
    answerWires: [...ALL_LED_ANSWER_WIRES, ...BUZZER_ANSWER_WIRES],
    rules: [
      ...ALL_LED_RULES,
      {
        id: 'buz-pos',
        description: '능동형 피에조 부저 (+) → 아두이노 D12',
        hint: '부저의 (+) 핀을 아두이노 D12 핀에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D12'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '능동형 피에조 부저 (-) → GND',
        hint: '부저의 (-) 핀을 브레드보드 - 줄(GND)에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [모듈 05-1] 3색 LED(D9·D10·D11) + 능동형 피에조 부저(D12) 테스트
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조
const int BUZZER = 12;

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);
}

void loop() {
  digitalWrite(LED_RED, HIGH);
  digitalWrite(LED_YELLOW, HIGH);
  digitalWrite(LED_BLUE, HIGH);
  digitalWrite(BUZZER, HIGH); // 소리 켜기
  Serial.println("삑! (부저 + 3색 LED ON)");
  delay(150);

  digitalWrite(BUZZER, LOW);  // 소리 끄기
  digitalWrite(LED_RED, LOW);
  digitalWrite(LED_YELLOW, LOW);
  digitalWrite(LED_BLUE, LOW);
  delay(850);
}`,
  },

  // =========================================================================
  // 모듈 05-2: 흙이 마르면 알리기 (물티슈 기준치 if문 적용 미션)
  // =========================================================================
  {
    id: 'mod05-2-dry-alert',
    courseName: '스마트팜 3차시 · 2차시',
    title: '모듈 05-2. 흙이 마르면 알리기 (기준치 미션)',
    subtitle: '3색 LED(D9·D10·D11) + 부저(D12) + 수분 기준치(LIMIT/OVER_LIMIT) if문 적용',
    description:
      '파랑(D9)·노랑(D10)·빨강(D11) 3색 LED와 수분 센서(A5), 부저(D12)를 연결한 뒤, 공기 중(마름)과 물티슈(젖음) 상태의 센서값을 확인해 건조 기준치(LIMIT)·과습 기준치(OVER_LIMIT)를 if / else if / else 조건문에 적용해 보세요.',
    theory: [
      {
        id: 't05m-1',
        title: '1. 물티슈로 기준치 측정 후 if문에 적용하기',
        body: '1) 먼저 [코드 실행] 후 시리얼 모니터에서 공기 중(DRY)과 물티슈(WET) 원시값을 읽습니다.\n2) 코드 상단의 DRY, WET에 내 측정값을 입력합니다.\n3) 건조 기준치 LIMIT(예: 30%)를 정해 if (moisture < LIMIT) 조건문에서 LED와 부저가 울리도록 테스트합니다.',
      },
      {
        id: 't05m-2',
        title: '2. 경보 테스트 확인 포인트',
        body: '• 공기 중(수분 < LIMIT): 빨간 LED 켜짐 · 부저 짧게 삑(100ms)\n• 물티슈/물속(수분 ≥ LIMIT): 빨간 LED 꺼짐 · 부저 조용',
      },
      {
        id: 't05m-3',
        title: '3. [도전 미션] 파란 LED(D9)로 수분 충분 표시하기',
        body: '앞 단계에서 파란 LED(D9)를 연결해 둔 친구라면 도전해 보세요!\n• 흙이 마를 때(moisture < LIMIT): 빨간 LED ON · 파란 LED OFF · 부저 삑\n• 수분이 충분할 때(else): 빨간 LED OFF · 파란 LED ON',
        tip: '코드 안의 [도전 미션] 주석을 참고해 BLUE(9) 핀 정의, pinMode, HIGH/LOW를 추가해 보세요.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r05m-1',
        domain: '코드 응용',
        high: '직접 측정한 DRY·WET 값과 LIMIT 기준치를 코드에 정확히 반영해 건조/습윤 조건 분기를 완성함',
        mid: '기본 소스의 LIMIT 값을 수정해 경보 동작 변화를 확인함',
        low: 'if 조건문과 기준치의 관계 파악에 추가 안내가 필요함',
      },
    ],
    quiz: [
      {
        id: 'q05m-1',
        rubricDomain: '코드 응용',
        question: 'LIMIT = 30일 때, if (moisture < LIMIT) 조건이 참(True)이 되어 경보가 울리는 상황은?',
        options: [
          '수분 %가 30보다 작아 흙이 마른 상태 (예: 15%)',
          '수분 %가 30보다 커서 촉촉한 상태 (예: 80%)',
          '수분 %가 정확히 100%인 상태',
          '아두이노 전원이 꺼진 상태',
        ],
        answerIndex: 0,
        explanation: 'moisture < 30은 현재 수분이 30% 미만으로 건조할 때 참이 되어 LED와 부저 경보를 울립니다.',
      },
    ],
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-blue',
      'led-yellow',
      'led-red',
      'soil-moisture',
      'buzzer',
    ],
    initialParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저 (능동형)', x: 520, y: 40 },
      ...INITIAL_3LED_PARTS,
    ],
    answerVersion: 3,
    answerParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      ANS_BUZZER,
      ANS_RES_BLUE,
      ANS_BLUE_LED,
      ANS_RES_YELLOW,
      ANS_YELLOW_LED,
      ANS_RESISTOR,
      ANS_RED_LED,
    ],
    answerWires: [
      ...ALL_LED_ANSWER_WIRES,
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A5', color: '#F59E0B' },
      ...BUZZER_ANSWER_WIRES,
    ],
    rules: [
      ...ALL_LED_RULES,
      {
        id: 'soil-vcc',
        description: '토양 수분 센서 VCC → 5V',
        hint: '센서 VCC를 5V에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '토양 수분 센서 GND → GND',
        hint: '센서 GND를 GND에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '토양 수분 센서 AO → 아두이노 A5',
        hint: '센서 AO를 아두이노 A5에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A5'] },
        ],
      },
      {
        id: 'buz-pos',
        description: '피에조 부저 (+) → 아두이노 D12',
        hint: '피에조 부저(+)를 아두이노 D12에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D12'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '피에조 부저 (-) → GND',
        hint: '피에조 부저(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [코드 03 · 미션] 3색 LED(D9·D10·D11) + 부저(D12) + 수분 기준치(LIMIT/OVER_LIMIT)
const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조
const int BUZZER = 12;

// ① 내가 측정한 공기 중(DRY) / 물티슈(WET) 값을 넣어 보세요!
const int DRY = 950;
const int WET = 250;

// ② 건조(LIMIT) / 과습(OVER_LIMIT) 기준치(%)를 정해 보세요!
const int LIMIT = 30;
const int OVER_LIMIT = 70;

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);
}

void loop() {
  int raw = analogRead(SOIL);
  int moisture = map(raw, DRY, WET, 0, 100);
  moisture = constrain(moisture, 0, 100);

  Serial.print("raw: ");
  Serial.print(raw);
  Serial.print(" | 수분: ");
  Serial.print(moisture);
  Serial.println("%");

  if (moisture < LIMIT) { // 건조
    digitalWrite(LED_RED, HIGH);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, HIGH);
    delay(100); // 짧게 삑
    digitalWrite(BUZZER, LOW);
  } else if (moisture > OVER_LIMIT) { // 과습(충분)
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, HIGH);
    digitalWrite(BUZZER, LOW);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, LOW);
  }
  delay(600);
}`,
  },

  // =========================================================================
  // 모듈 06: 펌프로 물 주기 (2차시 · 15분)
  // =========================================================================
  {
    id: 'mod06-water-pump',
    courseName: '스마트팜 3차시 · 2차시',
    title: '모듈 06. 펌프로 물 주기',
    subtitle: '3색 LED(D9·D10·D11) + 부저(D12) + L9110S(D5·D6)·워터펌프 · 2초 급수 & 5초 대기',
    description:
      '파랑(D9)·노랑(D10)·빨강(D11) 3색 LED, 수분 센서(A5), 부저(D12) 회로에 L9110S 모터드라이버(VCC→5V, GND→GND, A-IA→D5, A-IB→D6)와 워터펌프(A 단자)를 연결하세요. 건조할 때 빨간 LED·부저와 함께 2초 급수 후 5초 대기하며, 적정 시 노랑 LED, 과습 시 파랑 LED가 켜집니다.',
    theoryMedia: [
      {
        id: 'tm06-assembly',
        title: '실물 조립 가이드: 모터드라이버 · 워터펌프 · 호스 연결 (2~4쪽)',
        kind: 'pdf',
        url: '/guides/smartfarm_assembly_guide.pdf#page=2&view=FitH',
      },
    ],
    theory: [
      {
        id: 't06-1',
        title: '1. 물과 전기 안전 수칙 4가지',
        body: '• 보드와 건전지는 물컵에서 멀리 두기\n• 선을 교체하기 전 USB·건전지 먼저 분리하기\n• 워터펌프는 반드시 물속에서만 작동시키기\n• 물을 쏟으면 즉시 손 들고 정지하기',
      },
      {
        id: 't06-2',
        title: '2. 왜 2초 주고 5초 기다리나요?',
        body: '물이 흙에 스며들어 센서가 수분 변화를 감지할 시간이 필요합니다. 기다리지 않고 바로 또 물을 주면 화분 물이 넘칠 수 있습니다.',
        tip: '실물에서 물이 안 나올 때 점검 4가지: ① 펌프가 물에 잠겼나 ② 호스가 꺾이거나 빠졌나 ③ % 값이 LIMIT보다 낮은가 ④ 펌프 두 선을 바꿔 꽂아 보기',
      },
    ],
    rubricCriteria: [
      {
        id: 'r06-1',
        domain: '회로 설계',
        high: 'L9110S 모터드라이버(D5·D6)와 워터펌프를 합선 없이 연결해 자동 물 주기 시스템을 완성함',
        mid: '피드백을 보고 모터드라이버 제어 핀 또는 펌프 단자 연결을 수정함',
        low: '모터드라이버 배선을 완성하지 못함',
      },
      {
        id: 'r06-2',
        domain: '문제 해결',
        high: '스며들기 대기 시간(WAIT_TIME)과 물·전기 안전 수칙의 이유를 정확히 이해함',
        mid: '시뮬레이션 동작은 확인했으나 원리 문항 일부를 보완함',
        low: '시스템 동작 원리 보충이 필요함',
      },
    ],
    quiz: [
      {
        id: 'q06-1',
        rubricDomain: '개념 이해',
        question: '워터펌프를 2초 작동시킨 뒤 바로 다시 켜지 않고 5초(WAIT_TIME) 기다리는 가장 큰 이유는?',
        options: [
          '물이 흙에 스며들 시간을 확보해 물 넘침을 막기 위해서',
          '부저 소리를 더 크게 만들기 위해서',
          'LED 색깔을 바꾸기 위해서',
          'USB 케이블을 분리하기 위해서',
        ],
        answerIndex: 0,
        explanation: '물이 흙 속 센서까지 스며드는 시간이 필요하므로, 대기 시간 없이 반복 급수하면 물이 넘칩니다.',
      },
      {
        id: 'q06-2',
        rubricDomain: '문제 해결',
        question: '실물 워터펌프를 사용할 때 반드시 지켜야 할 안전 수칙은?',
        options: [
          '보드와 건전지를 물컵 바로 옆에 둔다',
          '선 교체 전 USB와 건전지를 분리하고, 펌프는 물속에서만 작동시킨다',
          '펌프를 공기 중에서 오래 작동시켜 본다',
          '전원이 켜진 상태에서 점퍼선을 뽑아 테스트한다',
        ],
        answerIndex: 1,
        explanation: '회로 수정 전에는 반드시 전원을 분리하고, 수중 펌프는 공회전 고장을 막기 위해 물속에서만 작동합니다.',
      },
    ],
    availablePartTypes: KIT_PART_TYPES,
    initialParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저', x: 520, y: 40 },
      ...INITIAL_3LED_PARTS,
      ANS_DRV,
      ANS_PUMP,
    ],
    answerVersion: 3,
    answerParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      { ...ANS_BUZZER, label: '피에조 부저' },
      ANS_RES_BLUE,
      ANS_BLUE_LED,
      ANS_RES_YELLOW,
      ANS_YELLOW_LED,
      ANS_RESISTOR,
      ANS_RED_LED,
      ANS_DRV,
      ANS_PUMP,
    ],
    answerWires: [
      ...ALL_LED_ANSWER_WIRES,
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A5', color: '#F59E0B' },
      ...BUZZER_ANSWER_WIRES,
      { id: 'w-drv-vcc', fromPartId: 'drv-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_12', color: '#EF4444' },
      { id: 'w-drv-gnd', fromPartId: 'drv-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_12', color: '#1E293B' },
      { id: 'w-drv-aia', fromPartId: 'drv-1', fromPinId: 'A_IA', toPartId: 'uno-1', toPinId: 'D5', color: '#22C55E' },
      { id: 'w-drv-aib', fromPartId: 'drv-1', fromPinId: 'A_IB', toPartId: 'uno-1', toPinId: 'D6', color: '#3B82F6' },
      { id: 'w-pump-pos', fromPartId: 'drv-1', fromPinId: 'MA_1', toPartId: 'pump-1', toPinId: 'POS', color: '#EF4444' },
      { id: 'w-pump-neg', fromPartId: 'drv-1', fromPinId: 'MA_2', toPartId: 'pump-1', toPinId: 'NEG', color: '#1E293B' },
    ],
    rules: [
      ...ALL_LED_RULES,
      {
        id: 'soil-vcc',
        description: '[기존] 토양 수분 센서 VCC → 5V',
        hint: '센서 VCC를 5V에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '[기존] 토양 수분 센서 GND → GND',
        hint: '센서 GND를 GND에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '[기존] 토양 수분 센서 AO → 아두이노 A5',
        hint: '센서 AO를 아두이노 A5에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A5'] },
        ],
      },
      {
        id: 'buz-pos',
        description: '[기존] 피에조 부저 (+) → 아두이노 D12',
        hint: '부저(+)를 D12에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D12'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '[기존] 피에조 부저 (-) → GND',
        hint: '부저(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-vcc',
        description: '[추가] L9110S 드라이버 VCC → 5V',
        hint: '모터드라이버 VCC를 브레드보드 + 줄(5V)에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'drv-gnd',
        description: '[추가] L9110S 드라이버 GND → GND',
        hint: '모터드라이버 GND를 브레드보드 - 줄(GND)에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-aia',
        description: '[추가] L9110S 드라이버 A-IA → 아두이노 D5',
        hint: '모터드라이버 A-IA 핀을 아두이노 D5에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IA'] },
          { partType: 'arduino-uno', pinIds: ['D5'] },
        ],
      },
      {
        id: 'drv-aib',
        description: '[추가] L9110S 드라이버 A-IB → 아두이노 D6',
        hint: '모터드라이버 A-IB 핀을 아두이노 D6에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IB'] },
          { partType: 'arduino-uno', pinIds: ['D6'] },
        ],
      },
      {
        id: 'pump-pos',
        description: '[추가] 워터펌프 (+) → L9110S A 단자',
        hint: '워터펌프 빨간선을 L9110S 상단 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['POS'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
      {
        id: 'pump-neg',
        description: '[추가] 워터펌프 (-) → L9110S A 단자',
        hint: '워터펌프 검정선을 L9110S 상단 나머지 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['NEG'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
    ],
    exampleCode: `// [코드 04] 3색 LED(D9·D10·D11) + 부저(D12) + 펌프(D5·D6) 2초 급수 & 5초 대기
const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조
const int BUZZER = 12;
const int A_IA = 5;
const int A_IB = 6;

const int DRY = 950;
const int WET = 250;
const int LIMIT = 30;
const int OVER_LIMIT = 70;
const int WATER_TIME = 2000; // 2초 물 주기
const int WAIT_TIME = 5000;  // 5초 스며들기 대기

void pumpOn() {
  digitalWrite(A_IA, HIGH);
  digitalWrite(A_IB, LOW);
}

void pumpOff() {
  digitalWrite(A_IA, LOW);
  digitalWrite(A_IB, LOW);
}

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(A_IA, OUTPUT);
  pinMode(A_IB, OUTPUT);
  digitalWrite(BUZZER, LOW);
  pumpOff();
}

void loop() {
  int raw = analogRead(SOIL);
  int moisture = map(raw, DRY, WET, 0, 100);
  moisture = constrain(moisture, 0, 100);

  Serial.print("수분: ");
  Serial.print(moisture);
  Serial.println("%");

  if (moisture < LIMIT) { // 건조 -> 급수
    digitalWrite(LED_RED, HIGH);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, HIGH);
    delay(200);
    digitalWrite(BUZZER, LOW);

    Serial.println("💧 건조 감지! 2초간 물 주기 시작");
    pumpOn();          // A-IA HIGH
    delay(WATER_TIME); // 2초 물 주기
    pumpOff();
    Serial.println("⏳ 5초 스며들기 대기...");
    delay(WAIT_TIME);  // 5초 스며들기
  } else if (moisture > OVER_LIMIT) { // 과습(충분)
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, HIGH);
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  }
}`,
  },

  // =========================================================================
  // 모듈 07: [개인 프로젝트] 우리 작물 맞춤 화분 (3차시 · 20분)
  // =========================================================================
  {
    id: 'mod07-my-crop-project',
    courseName: '스마트팜 3차시 · 3차시',
    title: '모듈 07. [개인 프로젝트] 우리 작물 맞춤 화분',
    subtitle: '작물 물 요구·과습 조건 조사(농사로·AI) · 3색 LED(D9·D10·D11) + 부저 + 워터펌프 완성',
    description:
      '나만의 스마트팜 작물을 정하고 농사로(nongsaro.go.kr)나 인공지능(AI, 출처 요청 필수)으로 물 요구와 과습 조건을 조사해 보세요. 조사한 작물·출처·적정 수분(%)을 기록한 뒤, 3색 LED(파랑 D9 과습 · 노랑 D10 적정 · 빨강 D11 건조) + 부저(D12) + 수분 센서(A5) + 워터펌프(D5·D6) 전체 회로를 완성하고 LIMIT/OVER_LIMIT 값을 맞춤 설정해 보세요.',
    theoryMedia: [
      {
        id: 'tm07-assembly',
        title: '실물 조립 가이드 전체 (센서 · 모터드라이버 · 워터펌프 · 호스)',
        kind: 'pdf',
        url: '/guides/smartfarm_assembly_guide.pdf#page=1&view=FitH',
      },
    ],
    theory: [
      {
        id: 't07-1',
        title: '1. 작물의 물 요구 & 과습 조건 조사 (농사로 · AI 활용)',
        body: '조사할 4가지 질문:\n• 질문 1) 물은 언제 주나? (건조 기준 %)\n• 질문 2) 과습에 약한가? (과습 기준 %)\n• 질문 3) 건조에 강한가?\n• 질문 4) 조사 근거 출처는 무엇인가?\n※ 농사로(nongsaro.go.kr)뿐만 아니라 인공지능(AI)을 사용해 조사해도 좋습니다. 단, AI에게 물어볼 때는 반드시 "출처도 함께 알려줘"라고 요청해 근거 출처를 꼭 확인하세요!',
      },
      {
        id: 't07-2',
        title: '2. 적정 수분(%) 기준과 3색 LED(파랑 D9·노랑 D10·빨강 D11)',
        body: '• 물 요구 참고 예시: 많음(예 50% 이상) / 보통(예 35% 안팎) / 적음(예 20% 안팎)\n• 아래 [내 작물 조사 기록]에 작물 이름·출처·적정 수분(%)을 입력하면 코드 상단 주석에 자동 기록됩니다.\n• 수분 상태에 따라 건조(< LIMIT)는 빨간 LED(D11)+부저+급수, 적정은 노란 LED(D10), 과습(> OVER_LIMIT)은 파란 LED(D9)가 켜집니다.',
        tip: '조건문 구조가 잘 떠오르지 않으면 코드 탭 상단의 [💡 힌트] 아이콘을 눌러 간단한 구조만 참고할 수 있습니다.',
      },
      {
        id: 't07-3',
        title: '3. 모둠 시연 & 프로젝트 정리 포인트',
        body: '• 내가 고른 작물과 LIMIT 기준치를 정한 이유\n• 건조/습윤 상태에서의 작동 시연\n• 제작 중 어려웠던 점과 해결 방법, 더 넣고 싶은 센서·액추에이터 아이디어',
      },
    ],
    rubricCriteria: [
      {
        id: 'r07-1',
        domain: '문제 해결',
        high: '농사로 조사 근거를 바탕으로 작물 특성에 맞는 LIMIT·급수/대기 시간을 논리적으로 설정하고 시연함',
        mid: '작물을 선정하고 예시값을 참고해 코드 상수를 수정·테스트함',
        low: '작물 특성 조사와 기준치 연결에 추가 안내가 필요함',
      },
      {
        id: 'r07-2',
        domain: '코드 응용',
        high: '작물 맞춤 상수 수정 및 조건 제어를 오류 없이 구현하고 시뮬레이션·실물에서 검증함',
        mid: '기본 완성 코드의 상수를 수정해 동작을 확인함',
        low: '코드 수정 및 테스트를 추가로 보완함',
      },
    ],
    quiz: [
      {
        id: 'q07-1',
        rubricDomain: '문제 해결',
        question: '과습에 매우 약하고 건조에 강한 다육이/선인장 화분의 LIMIT(%) 설정으로 가장 알맞은 방향은?',
        options: [
          '물 요구가 적으므로 낮게 설정 (예: 20%)',
          '물 요구가 많으므로 높게 설정 (예: 70%)',
          '항상 100%로 설정해 계속 물을 준다',
          'LIMIT 값과 물 주는 시기는 관계가 없다',
        ],
        answerIndex: 0,
        explanation: '건조에 강하고 과습에 약한 작물은 흙이 충분히 마른 뒤에만 물을 주도록 LIMIT를 낮게 설정합니다.',
      },
    ],
    availablePartTypes: KIT_PART_TYPES,
    initialParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저', x: 520, y: 40 },
      ...INITIAL_3LED_PARTS,
      ANS_DRV,
      ANS_PUMP,
    ],
    answerVersion: 3,
    answerParts: [
      STD_UNO,
      STD_BB,
      ANS_SOIL,
      { ...ANS_BUZZER, label: '피에조 부저' },
      ANS_RES_BLUE,
      ANS_BLUE_LED,
      ANS_RES_YELLOW,
      ANS_YELLOW_LED,
      ANS_RESISTOR,
      ANS_RED_LED,
      ANS_DRV,
      ANS_PUMP,
    ],
    answerWires: [
      ...ALL_LED_ANSWER_WIRES,
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A5', color: '#F59E0B' },
      ...BUZZER_ANSWER_WIRES,
      { id: 'w-drv-vcc', fromPartId: 'drv-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_12', color: '#EF4444' },
      { id: 'w-drv-gnd', fromPartId: 'drv-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_12', color: '#1E293B' },
      { id: 'w-drv-aia', fromPartId: 'drv-1', fromPinId: 'A_IA', toPartId: 'uno-1', toPinId: 'D5', color: '#22C55E' },
      { id: 'w-drv-aib', fromPartId: 'drv-1', fromPinId: 'A_IB', toPartId: 'uno-1', toPinId: 'D6', color: '#3B82F6' },
      { id: 'w-pump-pos', fromPartId: 'drv-1', fromPinId: 'MA_1', toPartId: 'pump-1', toPinId: 'POS', color: '#EF4444' },
      { id: 'w-pump-neg', fromPartId: 'drv-1', fromPinId: 'MA_2', toPartId: 'pump-1', toPinId: 'NEG', color: '#1E293B' },
    ],
    rules: [
      ...ALL_LED_RULES,
      {
        id: 'soil-vcc',
        description: '토양 수분 센서 VCC → 5V',
        hint: '센서 VCC를 5V에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '토양 수분 센서 GND → GND',
        hint: '센서 GND를 GND에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '토양 수분 센서 AO → 아두이노 A5',
        hint: '센서 AO를 A5에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A5'] },
        ],
      },
      {
        id: 'buz-pos',
        description: '피에조 부저 (+) → 아두이노 D12',
        hint: '부저(+)를 D12에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D12'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '피에조 부저 (-) → GND',
        hint: '부저(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-vcc',
        description: 'L9110S 드라이버 VCC → 5V',
        hint: '모터드라이버 VCC를 5V에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'drv-gnd',
        description: 'L9110S 드라이버 GND → GND',
        hint: '모터드라이버 GND를 GND에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-aia',
        description: 'L9110S 드라이버 A-IA → 아두이노 D5',
        hint: '모터드라이버 A-IA를 D5에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IA'] },
          { partType: 'arduino-uno', pinIds: ['D5'] },
        ],
      },
      {
        id: 'drv-aib',
        description: 'L9110S 드라이버 A-IB → 아두이노 D6',
        hint: '모터드라이버 A-IB를 D6에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IB'] },
          { partType: 'arduino-uno', pinIds: ['D6'] },
        ],
      },
      {
        id: 'pump-pos',
        description: '워터펌프 (+) → L9110S A 단자',
        hint: '워터펌프 (+)를 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['POS'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
      {
        id: 'pump-neg',
        description: '워터펌프 (-) → L9110S A 단자',
        hint: '워터펌프 (-)를 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['NEG'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
    ],
    exampleCode: `// [개인 프로젝트 조사 기록]
// 작물: (미입력) | 출처: (미입력)
// 적정 수분 기준: (미입력)% ~ (미입력)%
// --------------------------------------------------
// 위 조사 기록을 참고해 아래 기준치(LIMIT, OVER_LIMIT, 급수 시간)를 직접 수정해 보세요!
const int LIMIT = 35;        // 건조 기준 (%)
const int OVER_LIMIT = 70;   // 과습 기준 (%)
const int WATER_TIME = 2000; // 물 주는 시간 (ms)
const int WAIT_TIME = 5000;  // 흙에 스며들기 대기 시간 (ms)

const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조
const int BUZZER = 12;
const int A_IA = 5;
const int A_IB = 6;
const int DRY = 950;
const int WET = 250;

void pumpOn() {
  digitalWrite(A_IA, HIGH);
  digitalWrite(A_IB, LOW);
}

void pumpOff() {
  digitalWrite(A_IA, LOW);
  digitalWrite(A_IB, LOW);
}

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(A_IA, OUTPUT);
  pinMode(A_IB, OUTPUT);
  digitalWrite(BUZZER, LOW);
  pumpOff();
  Serial.println("🌱 나의 맞춤 스마트 화분 가동!");
}

void loop() {
  int raw = analogRead(SOIL);
  int moisture = map(raw, DRY, WET, 0, 100);
  moisture = constrain(moisture, 0, 100);

  Serial.print("현재 수분: ");
  Serial.print(moisture);
  Serial.print("% (건조<");
  Serial.print(LIMIT);
  Serial.print("%, 과습>");
  Serial.print(OVER_LIMIT);
  Serial.println("%)");

  if (moisture < LIMIT) { // 건조 -> 급수
    digitalWrite(LED_RED, HIGH);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, HIGH);
    delay(200);
    digitalWrite(BUZZER, LOW);

    Serial.println("💧 맞춤 급수 시작!");
    pumpOn();
    delay(WATER_TIME);
    pumpOff();
    Serial.println("⏳ 스며들기 대기 중...");
    delay(WAIT_TIME);
  } else if (moisture > OVER_LIMIT) { // 과습(충분)
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, HIGH);
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  }
}`,
  },
];
