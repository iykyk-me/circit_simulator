import { CircuitCourse, CircuitModule, PlacedPart, Wire } from '../types/circuit';
import { getPartDefinition } from '../parts/catalog';
import { getTransformedPinPos } from '../engine/geometry';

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

const UNO: PlacedPart = { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 30, y: 55 };
const BB: PlacedPart = { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 20, y: 310 };

const BUZZER = placeOnBreadboard(
  BB,
  { id: 'buz-1', type: 'buzzer', label: '피에조 부저', rotation: 0 },
  'POS',
  'L_4_h'
);
const BLUE_LED = placeOnBreadboard(
  BB,
  { id: 'led-blue-1', type: 'led-blue', label: '5mm LED (파랑)', rotation: 0 },
  'CATHODE',
  'L_14_f'
);
const RES_BLUE = placeOnBreadboard(
  BB,
  { id: 'res-blue-1', type: 'resistor-220', label: '막대저항 220Ω (파랑)', rotation: 90 },
  'P1',
  'L_14_g'
);
const YELLOW_LED = placeOnBreadboard(
  BB,
  { id: 'led-yellow-1', type: 'led-yellow', label: '5mm LED (노랑)', rotation: 0 },
  'CATHODE',
  'L_20_f'
);
const RES_YELLOW = placeOnBreadboard(
  BB,
  { id: 'res-yellow-1', type: 'resistor-220', label: '막대저항 220Ω (노랑)', rotation: 90 },
  'P1',
  'L_20_g'
);
const RED_LED = placeOnBreadboard(
  BB,
  { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', rotation: 0 },
  'CATHODE',
  'L_26_f'
);
const RES_RED = placeOnBreadboard(
  BB,
  { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω (빨강)', rotation: 90 },
  'P1',
  'L_26_g'
);
const SOIL: PlacedPart = { id: 'soil-1', type: 'soil-moisture', label: '토양 수분 센서', x: 380, y: 45 };
const DRV: PlacedPart = { id: 'drv-1', type: 'l9110s-driver', label: 'L9110S 드라이버', x: 400, y: 295 };
const PUMP: PlacedPart = { id: 'pump-1', type: 'water-pump', label: '워터펌프', x: 525, y: 315 };

const POWER_WIRES: Wire[] = [
  { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_0', color: '#EF4444' },
  { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_0', color: '#1E293B' },
  { id: 'w-gnd-rail', fromPartId: 'bb-1', fromPinId: 'T_NEG_1', toPartId: 'bb-1', toPinId: 'B_NEG_1', color: '#1E293B' },
];

const LED_WIRES: Wire[] = [
  { id: 'w-d11', fromPartId: 'uno-1', fromPinId: 'D11', toPartId: 'bb-1', toPinId: 'L_28_j', color: '#EF4444' },
  { id: 'w-d10', fromPartId: 'uno-1', fromPinId: 'D10', toPartId: 'bb-1', toPinId: 'L_22_j', color: '#EAB308' },
  { id: 'w-d9', fromPartId: 'uno-1', fromPinId: 'D9', toPartId: 'bb-1', toPinId: 'L_16_j', color: '#3B82F6' },
];

const SOIL_WIRES: Wire[] = [
  { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
  { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
  { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A5', color: '#10B981' },
];

const BUZZER_WIRES: Wire[] = [
  { id: 'w-buz-pos', fromPartId: 'uno-1', fromPinId: 'D12', toPartId: 'bb-1', toPinId: 'L_4_j', color: '#A855F7' },
  { id: 'w-buz-neg', fromPartId: 'bb-1', fromPinId: 'L_8_j', toPartId: 'bb-1', toPinId: 'B_NEG_5', color: '#1E293B' },
];

const PUMP_WIRES: Wire[] = [
  { id: 'w-drv-vcc', fromPartId: 'drv-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_12', color: '#EF4444' },
  { id: 'w-drv-gnd', fromPartId: 'drv-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_12', color: '#1E293B' },
  { id: 'w-drv-aia', fromPartId: 'drv-1', fromPinId: 'A_IA', toPartId: 'uno-1', toPinId: 'D5', color: '#F97316' },
  { id: 'w-drv-aib', fromPartId: 'drv-1', fromPinId: 'A_IB', toPartId: 'uno-1', toPinId: 'D6', color: '#0EA5E9' },
  { id: 'w-pump-pos', fromPartId: 'drv-1', fromPinId: 'MA_1', toPartId: 'pump-1', toPinId: 'POS', color: '#14B8A6' },
  { id: 'w-pump-neg', fromPartId: 'drv-1', fromPinId: 'MA_2', toPartId: 'pump-1', toPinId: 'NEG', color: '#1E293B' },
];

const SMARTFARM_PDF = '/guides/smartfarm_assembly_guide.pdf';

const POWER_GUIDES = (isNew: boolean) => [
  {
    id: 'g-5v',
    fromLabel: '아두이노 5V',
    toLabel: '브레드보드 빨강(+)',
    note: '전원 (+) 공급선 — 위쪽 빨강 줄에 연결',
    color: '#EF4444',
    isNew,
    wireIds: ['w-5v'],
    highlightPins: [
      { partId: 'uno-1', pinId: '5V', tag: '5V', color: '#DC2626' },
      { partId: 'bb-1', pinId: 'T_POS_0', tag: '+ 줄', color: '#DC2626' },
    ],
    rule: {
      id: 'r-5v',
      description: '아두이노 5V → 브레드보드 상단 (+) 줄',
      hint: '아두이노 5V 핀과 브레드보드 위쪽 빨강(+) 줄을 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['5V'] },
        { partType: 'breadboard-half', pinIds: ['T_POS_0', 'T_POS_1', 'T_POS_6', 'T_POS_12'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-gnd',
    fromLabel: '아두이노 GND',
    toLabel: '브레드보드 파랑(−)',
    note: '기준 (−) 선 — 위쪽 파랑 줄에 연결',
    color: '#1E293B',
    isNew,
    wireIds: ['w-gnd'],
    highlightPins: [
      { partId: 'uno-1', pinId: 'GND1', tag: 'GND', color: '#0F172A' },
      { partId: 'bb-1', pinId: 'T_NEG_0', tag: '− 줄', color: '#0F172A' },
    ],
    rule: {
      id: 'r-gnd',
      description: '아두이노 GND → 브레드보드 상단 (−) 줄',
      hint: '아두이노 GND 핀과 브레드보드 위쪽 파랑(−) 줄을 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        { partType: 'breadboard-half', pinIds: ['T_NEG_0', 'T_NEG_1', 'T_NEG_6', 'T_NEG_12'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-gnd-rail',
    fromLabel: '위쪽 파랑(−) 줄',
    toLabel: '아래쪽 파랑(−) 줄',
    note: 'LED·부저가 쓰는 아래쪽 (−) 줄로 연결',
    color: '#334155',
    isNew,
    wireIds: ['w-gnd-rail'],
    highlightPins: [
      { partId: 'bb-1', pinId: 'T_NEG_1', tag: '위 −', color: '#334155' },
      { partId: 'bb-1', pinId: 'B_NEG_1', tag: '아래 −', color: '#334155' },
    ],
    rule: {
      id: 'r-gnd-rail',
      description: '위쪽 (−) 줄 → 아래쪽 (−) 줄 연결',
      hint: '위쪽 파랑(−) 줄과 아래쪽 파랑(−) 줄을 점퍼선으로 이어 주세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        { partType: 'breadboard-half', pinIds: ['B_NEG_0', 'B_NEG_1', 'B_NEG_5'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
];

const LED_GUIDES = (isNew: boolean) => [
  {
    id: 'g-d11',
    fromLabel: '아두이노 D11',
    toLabel: '빨간 LED (+) 긴 다리',
    note: '28번줄 · 짧은 다리(−)는 220Ω 저항 → 아래 (−) 줄',
    color: '#EF4444',
    isNew,
    wireIds: ['w-d11'],
    highlightPins: [
      { partId: 'uno-1', pinId: 'D11', tag: 'D11', color: '#DC2626' },
      { partId: 'led-1', pinId: 'ANODE', tag: '빨강(+)', color: '#DC2626' },
    ],
    rule: {
      id: 'r-led-red',
      description: '아두이노 D11 → 빨간 LED (+)',
      hint: 'D11을 빨간 LED(+) 긴 다리에 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['D11'] },
        { partType: 'led-red', pinIds: ['ANODE'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-d10',
    fromLabel: '아두이노 D10',
    toLabel: '노란 LED (+) 긴 다리',
    note: '22번줄 · 짧은 다리(−)는 220Ω 저항 → 아래 (−) 줄',
    color: '#EAB308',
    isNew,
    wireIds: ['w-d10'],
    highlightPins: [
      { partId: 'uno-1', pinId: 'D10', tag: 'D10', color: '#CA8A04' },
      { partId: 'led-yellow-1', pinId: 'ANODE', tag: '노랑(+)', color: '#CA8A04' },
    ],
    rule: {
      id: 'r-led-yellow',
      description: '아두이노 D10 → 노란 LED (+)',
      hint: 'D10을 노란 LED(+) 긴 다리에 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['D10'] },
        { partType: 'led-yellow', pinIds: ['ANODE'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-d9',
    fromLabel: '아두이노 D9',
    toLabel: '파란 LED (+) 긴 다리',
    note: '16번줄 · 짧은 다리(−)는 220Ω 저항 → 아래 (−) 줄',
    color: '#3B82F6',
    isNew,
    wireIds: ['w-d9'],
    highlightPins: [
      { partId: 'uno-1', pinId: 'D9', tag: 'D9', color: '#2563EB' },
      { partId: 'led-blue-1', pinId: 'ANODE', tag: '파랑(+)', color: '#2563EB' },
    ],
    rule: {
      id: 'r-led-blue',
      description: '아두이노 D9 → 파란 LED (+)',
      hint: 'D9를 파란 LED(+) 긴 다리에 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['D9'] },
        { partType: 'led-blue', pinIds: ['ANODE'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
];

const SOIL_GUIDES = (isNew: boolean) => [
  {
    id: 'g-soil-ao',
    fromLabel: '토양센서 A0',
    toLabel: '아두이노 A5',
    note: '수분 값을 읽는 아날로그 신호선',
    color: '#10B981',
    isNew,
    wireIds: ['w-soil-ao'],
    highlightPins: [
      { partId: 'soil-1', pinId: 'AO', tag: 'A0', color: '#059669' },
      { partId: 'uno-1', pinId: 'A5', tag: 'A5', color: '#059669' },
    ],
    rule: {
      id: 'r-soil-ao',
      description: '토양센서 A0 → 아두이노 A5',
      hint: '토양 수분 센서 A0 핀을 아두이노 A5에 연결하세요.',
      endpoints: [
        { partType: 'soil-moisture', pinIds: ['AO'] },
        { partType: 'arduino-uno', pinIds: ['A5'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-soil-vcc',
    fromLabel: '토양센서 VCC',
    toLabel: '브레드보드 빨강(+)',
    note: '센서 5V 전원 연결',
    color: '#EF4444',
    isNew,
    wireIds: ['w-soil-vcc'],
    highlightPins: [
      { partId: 'soil-1', pinId: 'VCC', tag: 'VCC', color: '#DC2626' },
      { partId: 'bb-1', pinId: 'T_POS_6', tag: '+ 줄', color: '#DC2626' },
    ],
    rule: {
      id: 'r-soil-vcc',
      description: '토양센서 VCC → 5V (+)',
      hint: '토양 수분 센서 VCC 핀을 브레드보드 + 줄에 연결하세요.',
      endpoints: [
        { partType: 'soil-moisture', pinIds: ['VCC'] },
        { partType: 'arduino-uno', pinIds: ['5V'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-soil-gnd',
    fromLabel: '토양센서 GND',
    toLabel: '브레드보드 파랑(−)',
    note: '센서 GND 연결',
    color: '#1E293B',
    isNew,
    wireIds: ['w-soil-gnd'],
    highlightPins: [
      { partId: 'soil-1', pinId: 'GND', tag: 'GND', color: '#0F172A' },
      { partId: 'bb-1', pinId: 'T_NEG_6', tag: '− 줄', color: '#0F172A' },
    ],
    rule: {
      id: 'r-soil-gnd',
      description: '토양센서 GND → GND (−)',
      hint: '토양 수분 센서 GND 핀을 브레드보드 − 줄에 연결하세요.',
      endpoints: [
        { partType: 'soil-moisture', pinIds: ['GND'] },
        { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
];

const BUZZER_GUIDES = (isNew: boolean) => [
  {
    id: 'g-buz-pos',
    fromLabel: '아두이노 D12',
    toLabel: '피에조 부저 (+)',
    note: '4번줄에 부저(+) 다리 연결',
    color: '#A855F7',
    isNew,
    wireIds: ['w-buz-pos'],
    highlightPins: [
      { partId: 'uno-1', pinId: 'D12', tag: 'D12', color: '#7E22CE' },
      { partId: 'buz-1', pinId: 'POS', tag: '부저(+)', color: '#7E22CE' },
    ],
    rule: {
      id: 'r-buz-pos',
      description: '아두이노 D12 → 부저 (+)',
      hint: 'D12와 부저(+) 다리를 연결하세요.',
      endpoints: [
        { partType: 'arduino-uno', pinIds: ['D12'] },
        { partType: 'buzzer', pinIds: ['POS'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-buz-neg',
    fromLabel: '피에조 부저 (−)',
    toLabel: '브레드보드 파랑(−)',
    note: '8번줄에서 아래쪽 GND 레일로 연결',
    color: '#1E293B',
    isNew,
    wireIds: ['w-buz-neg'],
    highlightPins: [
      { partId: 'buz-1', pinId: 'NEG', tag: '부저(−)', color: '#0F172A' },
      { partId: 'bb-1', pinId: 'B_NEG_5', tag: '− 줄', color: '#0F172A' },
    ],
    rule: {
      id: 'r-buz-neg',
      description: '부저 (−) → GND',
      hint: '부저(−) 다리를 아래쪽 파랑(−) 줄에 연결하세요.',
      endpoints: [
        { partType: 'buzzer', pinIds: ['NEG'] },
        { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
];

const PUMP_GUIDES = (isNew: boolean) => [
  {
    id: 'g-drv-aia',
    fromLabel: '드라이버 A-1A',
    toLabel: '아두이노 D5',
    note: '워터펌프 정방향 제어 신호',
    color: '#F97316',
    isNew,
    wireIds: ['w-drv-aia'],
    highlightPins: [
      { partId: 'drv-1', pinId: 'A_IA', tag: 'A-1A', color: '#EA580C' },
      { partId: 'uno-1', pinId: 'D5', tag: 'D5', color: '#EA580C' },
    ],
    rule: {
      id: 'r-drv-aia',
      description: 'L9110S A-1A → 아두이노 D5',
      hint: '모터 드라이버 A-1A 핀을 아두이노 D5에 연결하세요.',
      endpoints: [
        { partType: 'l9110s-driver', pinIds: ['A_IA'] },
        { partType: 'arduino-uno', pinIds: ['D5'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-drv-aib',
    fromLabel: '드라이버 A-1B',
    toLabel: '아두이노 D6',
    note: '워터펌프 보조 제어 신호',
    color: '#0EA5E9',
    isNew,
    wireIds: ['w-drv-aib'],
    highlightPins: [
      { partId: 'drv-1', pinId: 'A_IB', tag: 'A-1B', color: '#0284C7' },
      { partId: 'uno-1', pinId: 'D6', tag: 'D6', color: '#0284C7' },
    ],
    rule: {
      id: 'r-drv-aib',
      description: 'L9110S A-1B → 아두이노 D6',
      hint: '모터 드라이버 A-1B 핀을 아두이노 D6에 연결하세요.',
      endpoints: [
        { partType: 'l9110s-driver', pinIds: ['A_IB'] },
        { partType: 'arduino-uno', pinIds: ['D6'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-drv-vcc',
    fromLabel: '드라이버 VCC',
    toLabel: '브레드보드 빨강(+)',
    note: '5V 전원 연결',
    color: '#EF4444',
    isNew,
    wireIds: ['w-drv-vcc'],
    highlightPins: [
      { partId: 'drv-1', pinId: 'VCC', tag: 'VCC', color: '#DC2626' },
      { partId: 'bb-1', pinId: 'T_POS_12', tag: '+ 줄', color: '#DC2626' },
    ],
    rule: {
      id: 'r-drv-vcc',
      description: 'L9110S VCC → 5V (+)',
      hint: '모터 드라이버 VCC 핀을 브레드보드 + 줄에 연결하세요.',
      endpoints: [
        { partType: 'l9110s-driver', pinIds: ['VCC'] },
        { partType: 'arduino-uno', pinIds: ['5V'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-drv-gnd',
    fromLabel: '드라이버 GND',
    toLabel: '브레드보드 파랑(−)',
    note: 'GND 연결',
    color: '#1E293B',
    isNew,
    wireIds: ['w-drv-gnd'],
    highlightPins: [
      { partId: 'drv-1', pinId: 'GND', tag: 'GND', color: '#0F172A' },
      { partId: 'bb-1', pinId: 'T_NEG_12', tag: '− 줄', color: '#0F172A' },
    ],
    rule: {
      id: 'r-drv-gnd',
      description: 'L9110S GND → GND (−)',
      hint: '모터 드라이버 GND 핀을 브레드보드 − 줄에 연결하세요.',
      endpoints: [
        { partType: 'l9110s-driver', pinIds: ['GND'] },
        { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
  {
    id: 'g-pump-m',
    fromLabel: '드라이버 MOTOR A',
    toLabel: '워터펌프 (+ / −)',
    note: '상단 MOTOR A 단자에 펌프 선 2개 연결',
    color: '#14B8A6',
    isNew,
    wireIds: ['w-pump-pos', 'w-pump-neg'],
    highlightPins: [
      { partId: 'drv-1', pinId: 'MA_1', tag: 'MOTOR A+', color: '#0D9488' },
      { partId: 'drv-1', pinId: 'MA_2', tag: 'MOTOR A−', color: '#0F172A' },
      { partId: 'pump-1', pinId: 'POS', tag: '펌프(+)', color: '#0D9488' },
      { partId: 'pump-1', pinId: 'NEG', tag: '펌프(−)', color: '#0F172A' },
    ],
    rule: {
      id: 'r-pump-pos',
      description: '워터펌프 (+) → 드라이버 MOTOR A',
      hint: '워터펌프 두 선을 L9110S 상단 MOTOR A 단자에 연결하세요.',
      endpoints: [
        { partType: 'water-pump', pinIds: ['POS', 'NEG'] },
        { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
      ] as [{ partType: string; pinIds: string[] }, { partType: string; pinIds: string[] }],
    },
  },
];

const BASE_LED_PARTS: PlacedPart[] = [
  UNO,
  BB,
  RES_BLUE,
  BLUE_LED,
  RES_YELLOW,
  YELLOW_LED,
  RES_RED,
  RED_LED,
];

const POWER_CODE = `void setup() {
  Serial.begin(9600);
  Serial.println("1단계 전원(5V/GND) 연결 확인 완료!");
}

void loop() {
  // 전원 연결을 확인했습니다.
}`;

const LED_CODE = `void setup() {
  pinMode(11, OUTPUT); // 빨간 LED
  pinMode(10, OUTPUT); // 노란 LED
  pinMode(9,  OUTPUT); // 파란 LED
}

void loop() {
  digitalWrite(11, HIGH); delay(400); digitalWrite(11, LOW);
  digitalWrite(10, HIGH); delay(400); digitalWrite(10, LOW);
  digitalWrite(9,  HIGH); delay(400); digitalWrite(9,  LOW);
}`;

const SOIL_CODE = `void setup() {
  Serial.begin(9600);
}

void loop() {
  int val = analogRead(A5);
  Serial.print("토양 수분 센서값: ");
  Serial.println(val);
  delay(600);
}`;

const BUZZER_CODE = `void setup() {
  pinMode(12, OUTPUT); // 피에조 부저
}

void loop() {
  digitalWrite(12, HIGH); delay(300);
  digitalWrite(12, LOW);  delay(700);
}`;

const PUMP_CODE = `void setup() {
  pinMode(5, OUTPUT); // A-1A
  pinMode(6, OUTPUT); // A-1B
}

void loop() {
  digitalWrite(5, HIGH); digitalWrite(6, LOW);
  delay(2000); // 2초 물 주기
  digitalWrite(5, LOW);  digitalWrite(6, LOW);
  delay(3000); // 3초 대기
}`;

export function buildDefaultCatalog(): {
  courses: CircuitCourse[];
  modules: CircuitModule[];
} {
  const now = new Date().toISOString();

  const smartfarmModules: CircuitModule[] = [
    {
      id: 'sf-mod-1-power',
      courseId: 'smartfarm',
      isTemplate: false,
      title: '1. 전원 연결 (5V · GND)',
      subtitle: '아두이노 5V·GND를 브레드보드 전원 줄에 연결합니다.',
      parts: [UNO, BB],
      wires: [...POWER_WIRES],
      pinGuides: POWER_GUIDES(true),
      testCode: POWER_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
    {
      id: 'sf-mod-2-leds',
      courseId: 'smartfarm',
      isTemplate: false,
      title: '2. 3색 LED 연결 (D11 · D10 · D9)',
      subtitle: '빨강(D11), 노랑(D10), 파랑(D9) LED와 220Ω 저항을 연결합니다.',
      parts: [...BASE_LED_PARTS],
      wires: [...POWER_WIRES, ...LED_WIRES],
      pinGuides: [...LED_GUIDES(true), ...POWER_GUIDES(false)],
      testCode: LED_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
    {
      id: 'sf-mod-3-soil',
      courseId: 'smartfarm',
      isTemplate: false,
      title: '3. 토양 수분 센서 (A5)',
      subtitle: '토양 수분 센서(VCC·GND·A0)를 아두이노 A5에 연결합니다.',
      parts: [...BASE_LED_PARTS, SOIL],
      wires: [...POWER_WIRES, ...LED_WIRES, ...SOIL_WIRES],
      pinGuides: [...SOIL_GUIDES(true), ...LED_GUIDES(false), ...POWER_GUIDES(false)],
      testCode: SOIL_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
    {
      id: 'sf-mod-4-buzzer',
      courseId: 'smartfarm',
      isTemplate: false,
      title: '4. 피에조 부저 (D12)',
      subtitle: '부저 (+)를 D12, (−)를 아래쪽 GND 줄에 연결합니다.',
      parts: [...BASE_LED_PARTS, SOIL, BUZZER],
      wires: [...POWER_WIRES, ...LED_WIRES, ...SOIL_WIRES, ...BUZZER_WIRES],
      pinGuides: [...BUZZER_GUIDES(true), ...SOIL_GUIDES(false), ...LED_GUIDES(false)],
      testCode: BUZZER_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
    {
      id: 'sf-mod-5-pump',
      courseId: 'smartfarm',
      isTemplate: false,
      title: '5. 워터펌프 & 드라이버 (D5 · D6)',
      subtitle: 'L9110S 드라이버(D5·D6)와 워터펌프를 연결합니다.',
      parts: [...BASE_LED_PARTS, SOIL, BUZZER, DRV, PUMP],
      wires: [...POWER_WIRES, ...LED_WIRES, ...SOIL_WIRES, ...BUZZER_WIRES, ...PUMP_WIRES],
      pinGuides: [...PUMP_GUIDES(true), ...BUZZER_GUIDES(false), ...SOIL_GUIDES(false)],
      testCode: PUMP_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
  ];

  // 공용 모듈 보관함 템플릿 5개 (수업에 불러올 때 자동 복제됨)
  const templates: CircuitModule[] = [
    {
      id: 'tpl-power',
      courseId: null,
      isTemplate: true,
      title: '전원 연결',
      subtitle: '5V · GND 전원 레일 분배',
      parts: [UNO, BB],
      wires: [...POWER_WIRES],
      pinGuides: POWER_GUIDES(true),
      testCode: POWER_CODE,
      updatedAt: now,
    },
    {
      id: 'tpl-led3',
      courseId: null,
      isTemplate: true,
      title: '3색 LED 연결',
      subtitle: 'D11 · D10 · D9 기본 배선',
      parts: [...BASE_LED_PARTS],
      wires: [...POWER_WIRES, ...LED_WIRES],
      pinGuides: [...LED_GUIDES(true), ...POWER_GUIDES(false)],
      testCode: LED_CODE,
      updatedAt: now,
    },
    {
      id: 'tpl-soil',
      courseId: null,
      isTemplate: true,
      title: '토양 수분 센서',
      subtitle: 'A5 · VCC · GND',
      parts: [UNO, BB, SOIL],
      wires: [...POWER_WIRES, ...SOIL_WIRES],
      pinGuides: [...SOIL_GUIDES(true), ...POWER_GUIDES(false)],
      testCode: SOIL_CODE,
      updatedAt: now,
    },
    {
      id: 'tpl-buzzer',
      courseId: null,
      isTemplate: true,
      title: '피에조 부저',
      subtitle: 'D12 · GND',
      parts: [UNO, BB, BUZZER],
      wires: [...POWER_WIRES, ...BUZZER_WIRES],
      pinGuides: [...BUZZER_GUIDES(true), ...POWER_GUIDES(false)],
      testCode: BUZZER_CODE,
      updatedAt: now,
    },
    {
      id: 'tpl-pump',
      courseId: null,
      isTemplate: true,
      title: '워터펌프·드라이버',
      subtitle: 'D5 · D6 · MOTOR A',
      parts: [UNO, BB, DRV, PUMP],
      wires: [...POWER_WIRES, ...PUMP_WIRES],
      pinGuides: [...PUMP_GUIDES(true), ...POWER_GUIDES(false)],
      testCode: PUMP_CODE,
      guidePdfUrl: SMARTFARM_PDF,
      updatedAt: now,
    },
  ];

  const courses: CircuitCourse[] = [
    {
      id: 'smartfarm',
      title: '스마트팜 키트',
      description: '전원 → 3색 LED → 토양 수분 센서 → 피에조 부저 → 워터펌프 5단계 회로 연결 가이드',
      moduleIds: smartfarmModules.map((m) => m.id),
      isPublished: true,
      updatedAt: now,
    },
  ];

  return {
    courses,
    modules: [...smartfarmModules, ...templates],
  };
}

export function createEmptyModule(courseId: string | null, isTemplate: boolean, title: string): CircuitModule {
  return {
    id: `${isTemplate ? 'tpl' : 'mod'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    courseId,
    isTemplate,
    title,
    subtitle: '',
    parts: [UNO, BB],
    wires: [],
    pinGuides: [],
    testCode: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  \n}`,
    updatedAt: new Date().toISOString(),
  };
}
