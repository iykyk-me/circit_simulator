import { Lesson } from '../types/circuit';

const KIT_PART_TYPES = [
  'arduino-uno',
  'breadboard-half',
  'resistor-220',
  'led-red',
  'led-yellow',
  'led-green',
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
  // 1단계: 기본 연결된 빨강 LED에 노랑·초록 LED 추가 미션
  // =========================================================================
  {
    id: 'step1-led-resistor',
    title: '1단계. LED 확장 미션 (노랑·초록 LED 추가)',
    subtitle: '빨강 LED(D13) 기본 연결 제공 · 노랑(D12)·초록(D11) LED 추가 & 코드 수정',
    description:
      '빨간색 LED(D13)와 브레드보드 전원은 이미 연결되어 있습니다! 좌측 부품함에서 노랑 LED(D12), 초록 LED(D11)와 220Ω 막대저항을 추가 연결하고, 예제 코드를 수정해 3색 LED가 모두 켜지는지 시뮬레이션해 보세요.',
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-red',
      'led-yellow',
      'led-green',
      'led-blue',
      'led-white',
    ],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 70 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 320 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 470, y: 200 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 600, y: 170 },
    ],
    // 선생님 기본 제공 배선 (빨강 LED + 220Ω 저항 + 브레드보드 5V/GND 완료 상태!)
    initialWires: [
      { id: 'init-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'init-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
      { id: 'init-d13', fromPartId: 'uno-1', fromPinId: 'D13', toPartId: 'res-1', toPinId: 'P1', color: '#EF4444' },
      { id: 'init-res-led', fromPartId: 'res-1', fromPinId: 'P2', toPartId: 'led-1', toPinId: 'ANODE', color: '#F97316' },
      { id: 'init-led-gnd', fromPartId: 'led-1', fromPinId: 'CATHODE', toPartId: 'bb-1', toPinId: 'T_NEG_8', color: '#1E293B' },
    ],
    answerWires: [
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
      { id: 'w-d13', fromPartId: 'uno-1', fromPinId: 'D13', toPartId: 'res-1', toPinId: 'P1', color: '#EF4444' },
      { id: 'w-res-led', fromPartId: 'res-1', fromPinId: 'P2', toPartId: 'led-1', toPinId: 'ANODE', color: '#F97316' },
      { id: 'w-led-gnd', fromPartId: 'led-1', fromPinId: 'CATHODE', toPartId: 'bb-1', toPinId: 'T_NEG_8', color: '#1E293B' },
    ],
    rules: [
      {
        id: 'led-red-anode',
        description: '[기본] 아두이노 D13 → 220Ω 저항 → 빨강 LED (+)',
        hint: '이미 연결되어 있는 기본 회로입니다.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D13'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-red-cathode',
        description: '[기본] 빨강 LED (-) → GND',
        hint: '이미 연결되어 있는 기본 회로입니다.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'led-yellow-anode',
        description: '[미션 1] 아두이노 D12 → 220Ω 저항 → 노랑 LED (+)',
        hint: '좌측 부품함에서 노랑 LED와 220Ω 저항을 추가해 D12 핀과 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D12'] },
          { partType: 'led-yellow', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-yellow-cathode',
        description: '[미션 1] 노랑 LED (-) → GND',
        hint: '노랑 LED의 (-) 다리를 브레드보드 GND(- 레일)에 연결하세요.',
        endpoints: [
          { partType: 'led-yellow', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'led-green-anode',
        description: '[미션 2] 아두이노 D11 → 220Ω 저항 → 초록 LED (+)',
        hint: '좌측 부품함에서 초록 LED와 220Ω 저항을 추가해 D11 핀과 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D11'] },
          { partType: 'led-green', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-green-cathode',
        description: '[미션 2] 초록 LED (-) → GND',
        hint: '초록 LED의 (-) 다리를 브레드보드 GND(- 레일)에 연결하세요.',
        endpoints: [
          { partType: 'led-green', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [1단계] 기본 빨강 LED(D13) + 노랑(D12)·초록(D11) LED 확장 미션!
const int redPin = 13;    // 기본 연결됨 (빨강)
const int yellowPin = 12; // 미션 1: 노랑 LED 연결 후 주석 해제!
const int greenPin = 11;  // 미션 2: 초록 LED 연결 후 주석 해제!

void setup() {
  Serial.begin(9600);
  pinMode(redPin, OUTPUT);
  pinMode(yellowPin, OUTPUT);
  pinMode(greenPin, OUTPUT);
  Serial.println("1단계 시작: 3색 LED 시뮬레이션!");
}

void loop() {
  // 빨강 LED 켜기
  digitalWrite(redPin, HIGH);
  Serial.println("🔴 빨강 LED ON");
  delay(600);
  digitalWrite(redPin, LOW);

  // 아래 코드를 수정해서 노랑·초록 LED도 켜보세요!
  digitalWrite(yellowPin, HIGH);
  Serial.println("🟡 노랑 LED ON");
  delay(600);
  digitalWrite(yellowPin, LOW);

  digitalWrite(greenPin, HIGH);
  Serial.println("🟢 초록 LED ON");
  delay(600);
  digitalWrite(greenPin, LOW);
}`,
  },

  // =========================================================================
  // 2단계: 1단계 + 토양 수분 센서 추가하기
  // =========================================================================
  {
    id: 'step2-soil-sensor',
    title: '2단계. 토양 수분 센서 추가하기',
    subtitle: '1단계 회로 + 토양 수분 센서(A0)로 건조 감지 LED 켜기',
    description:
      '1단계에서 연결한 LED + 220Ω 저항 회로에 토양 수분 센서를 추가합니다. 센서 VCC→5V, GND→GND, 신호(A0)→아두이노 A0에 연결한 뒤 수분 슬라이더를 움직여 LED가 반응하는지 확인하세요!',
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-red',
      'led-yellow',
      'led-green',
      'led-blue',
      'led-white',
      'soil-moisture',
    ],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 70 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 320 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 470, y: 330 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 590, y: 295 },
      { id: 'soil-1', type: 'soil-moisture', label: '토양 수분 센서', x: 480, y: 60 },
    ],
    answerWires: [
      // 전원 분배
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
      // 1단계 LED + 220Ω 저항
      { id: 'w-d13', fromPartId: 'uno-1', fromPinId: 'D13', toPartId: 'res-1', toPinId: 'P1', color: '#EF4444' },
      { id: 'w-res-led', fromPartId: 'res-1', fromPinId: 'P2', toPartId: 'led-1', toPinId: 'ANODE', color: '#F97316' },
      { id: 'w-led-gnd', fromPartId: 'led-1', fromPinId: 'CATHODE', toPartId: 'bb-1', toPinId: 'T_NEG_14', color: '#1E293B' },
      // 2단계 토양 수분 센서
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_8', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_8', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A0', color: '#F59E0B' },
    ],
    rules: [
      {
        id: 'led-anode',
        description: '[1단계] 아두이노 D13 → 220Ω 저항 → LED (+)',
        hint: '아두이노 D13에서 220Ω 저항을 거쳐 LED(+)에 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D13'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-cathode',
        description: '[1단계] LED (-) → GND',
        hint: 'LED(-)를 아두이노 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-vcc',
        description: '[2단계] 토양 수분 센서 VCC → 5V',
        hint: '토양 수분 센서의 VCC 핀을 5V(또는 브레드보드 + 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '[2단계] 토양 수분 센서 GND → GND',
        hint: '토양 수분 센서의 GND 핀을 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '[2단계] 토양 수분 센서 SIG(A0) → 아두이노 A0',
        hint: '예제 코드에서 analogRead(A0)을 사용합니다. 센서 신호 핀을 아두이노 A0에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A0'] },
        ],
      },
    ],
    exampleCode: `// [2단계] LED + 토양 수분 센서 연동 예제
const int soilPin = A0;       // 토양 수분 센서 (A0)
const int ledPin = 13;        // 경고 LED (D13)
const int dryThreshold = 600; // 600 초과면 건조 상태

void setup() {
  Serial.begin(9600);
  pinMode(ledPin, OUTPUT);
  Serial.println("2단계 시작: 토양 수분 감지 테스트!");
}

void loop() {
  int soilValue = analogRead(soilPin);
  Serial.print("토양 수분값: ");
  Serial.println(soilValue);

  if (soilValue > dryThreshold) {
    digitalWrite(ledPin, HIGH);
    Serial.println("🚨 흙이 건조합니다! (경고 LED ON)");
  } else {
    digitalWrite(ledPin, LOW);
    Serial.println("🌿 수분이 충분합니다. (LED OFF)");
  }
  delay(800);
}`,
  },

  // =========================================================================
  // 3단계: 2단계 + 피에조 부저(능동형) 추가하기
  // =========================================================================
  {
    id: 'step3-piezo-buzzer',
    title: '3단계. 피에조 부저 추가하기',
    subtitle: '2단계 회로 + 능동형 피에조 부저(D8) 물 부족 경고음',
    description:
      '2단계 회로에 능동형 피에조 부저를 추가합니다. 부저(+)를 아두이노 D8, 부저(-)를 GND에 연결해 흙이 건조할 때 LED와 함께 경고음이 울리도록 완성해 보세요!',
    availablePartTypes: [
      'arduino-uno',
      'breadboard-half',
      'resistor-220',
      'led-red',
      'led-yellow',
      'led-green',
      'led-blue',
      'led-white',
      'soil-moisture',
      'buzzer',
    ],
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 70 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 320 },
      { id: 'soil-1', type: 'soil-moisture', label: '토양 수분 센서', x: 470, y: 55 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 470, y: 330 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 590, y: 295 },
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저 (능동형)', x: 600, y: 120 },
    ],
    answerWires: [
      // 전원 분배
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
      // 1단계 LED + 220Ω 저항
      { id: 'w-d13', fromPartId: 'uno-1', fromPinId: 'D13', toPartId: 'res-1', toPinId: 'P1', color: '#EF4444' },
      { id: 'w-res-led', fromPartId: 'res-1', fromPinId: 'P2', toPartId: 'led-1', toPinId: 'ANODE', color: '#F97316' },
      { id: 'w-led-gnd', fromPartId: 'led-1', fromPinId: 'CATHODE', toPartId: 'bb-1', toPinId: 'T_NEG_14', color: '#1E293B' },
      // 2단계 토양 수분 센서
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_8', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_8', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A0', color: '#F59E0B' },
      // 3단계 피에조 부저
      { id: 'w-buz-pos', fromPartId: 'uno-1', fromPinId: 'D8', toPartId: 'buz-1', toPinId: 'POS', color: '#A855F7' },
      { id: 'w-buz-neg', fromPartId: 'buz-1', fromPinId: 'NEG', toPartId: 'bb-1', toPinId: 'T_NEG_18', color: '#1E293B' },
    ],
    rules: [
      {
        id: 'led-anode',
        description: '[1단계] 아두이노 D13 → 220Ω 저항 → LED (+)',
        hint: '아두이노 D13에서 220Ω 저항을 거쳐 LED(+)에 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D13'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-cathode',
        description: '[1단계] LED (-) → GND',
        hint: 'LED(-)를 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-vcc',
        description: '[2단계] 토양 수분 센서 VCC → 5V',
        hint: '센서 VCC를 5V(또는 브레드보드 + 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '[2단계] 토양 수분 센서 GND → GND',
        hint: '센서 GND를 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '[2단계] 토양 수분 센서 SIG(A0) → 아두이노 A0',
        hint: '센서 신호 핀을 아두이노 A0에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A0'] },
        ],
      },
      {
        id: 'buz-pos',
        description: '[3단계] 피에조 부저 (+) → 아두이노 D8',
        hint: '능동형 피에조 부저의 (+) 핀을 아두이노 D8에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D8'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '[3단계] 피에조 부저 (-) → GND',
        hint: '피에조 부저의 (-) 핀을 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
    ],
    exampleCode: `// [3단계] LED + 토양 수분 센서 + 피에조 부저 알림 예제
const int soilPin = A0;       // 토양 수분 센서 (A0)
const int ledPin = 13;        // 경고 LED (D13)
const int buzzerPin = 8;      // 능동형 피에조 부저 (D8)
const int dryThreshold = 600; // 건조 기준값

void setup() {
  Serial.begin(9600);
  pinMode(ledPin, OUTPUT);
  pinMode(buzzerPin, OUTPUT);
  Serial.println("3단계 시작: 수분 부족 LED + 부저 경고!");
}

void loop() {
  int soilValue = analogRead(soilPin);
  Serial.print("토양 수분값: ");
  Serial.println(soilValue);

  if (soilValue > dryThreshold) {
    digitalWrite(ledPin, HIGH);
    digitalWrite(buzzerPin, HIGH);
    Serial.println("🚨 물이 필요해요! (LED + 부저 ON)");
    delay(400);
    digitalWrite(buzzerPin, LOW); // 삐- 삐- 간헐 경고음
    delay(400);
  } else {
    digitalWrite(ledPin, LOW);
    digitalWrite(buzzerPin, LOW);
    Serial.println("🌿 수분 충분 (정상)");
    delay(800);
  }
}`,
  },

  // =========================================================================
  // 4단계: 3단계 + L9110S + 워터펌프 추가해서 스마트팜 완성하기
  // =========================================================================
  {
    id: 'step4-smartfarm-complete',
    title: '4단계. 워터펌프 추가해 스마트팜 완성하기',
    subtitle: '3단계 회로 + L9110S 모터 드라이버 + 워터펌프 자동 물주기 최종 완성',
    description:
      '최종 단계! 3단계 회로에 L9110S 모터 드라이버(D5, D6)와 점퍼선형 워터펌프를 연결해 흙이 건조할 때 LED·부저 알림과 함께 자동으로 물을 공급하는 스마트팜을 완성해 보세요!',
    availablePartTypes: KIT_PART_TYPES,
    initialParts: [
      { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 65 },
      { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 315 },
      { id: 'soil-1', type: 'soil-moisture', label: '토양 수분 센서', x: 465, y: 45 },
      { id: 'buz-1', type: 'buzzer', label: '피에조 부저', x: 575, y: 70 },
      { id: 'res-1', type: 'resistor-220', label: '막대저항 220Ω', x: 665, y: 85 },
      { id: 'led-1', type: 'led-red', label: '5mm LED (빨강)', x: 785, y: 55 },
      { id: 'drv-1', type: 'l9110s-driver', label: 'L9110S 드라이버', x: 475, y: 295 },
      { id: 'pump-1', type: 'water-pump', label: '워터펌프 (점퍼선형)', x: 645, y: 315 },
      { id: 'bat-1', type: 'battery-9v', label: '9V 건전지', x: 830, y: 265 },
    ],
    answerWires: [
      // 전원 분배
      { id: 'w-5v', fromPartId: 'uno-1', fromPinId: '5V', toPartId: 'bb-1', toPinId: 'T_POS_1', color: '#EF4444' },
      { id: 'w-gnd', fromPartId: 'uno-1', fromPinId: 'GND1', toPartId: 'bb-1', toPinId: 'T_NEG_1', color: '#1E293B' },
      // 1단계 LED + 220Ω 저항
      { id: 'w-d13', fromPartId: 'uno-1', fromPinId: 'D13', toPartId: 'res-1', toPinId: 'P1', color: '#EF4444' },
      { id: 'w-res-led', fromPartId: 'res-1', fromPinId: 'P2', toPartId: 'led-1', toPinId: 'ANODE', color: '#F97316' },
      { id: 'w-led-gnd', fromPartId: 'led-1', fromPinId: 'CATHODE', toPartId: 'bb-1', toPinId: 'T_NEG_22', color: '#1E293B' },
      // 2단계 토양 수분 센서
      { id: 'w-soil-vcc', fromPartId: 'soil-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_6', color: '#EF4444' },
      { id: 'w-soil-gnd', fromPartId: 'soil-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_6', color: '#1E293B' },
      { id: 'w-soil-ao', fromPartId: 'soil-1', fromPinId: 'AO', toPartId: 'uno-1', toPinId: 'A0', color: '#F59E0B' },
      // 3단계 피에조 부저
      { id: 'w-buz-pos', fromPartId: 'uno-1', fromPinId: 'D8', toPartId: 'buz-1', toPinId: 'POS', color: '#A855F7' },
      { id: 'w-buz-neg', fromPartId: 'buz-1', fromPinId: 'NEG', toPartId: 'bb-1', toPinId: 'T_NEG_16', color: '#1E293B' },
      // 4단계 L9110S + 워터펌프
      { id: 'w-drv-vcc', fromPartId: 'drv-1', fromPinId: 'VCC', toPartId: 'bb-1', toPinId: 'T_POS_12', color: '#EF4444' },
      { id: 'w-drv-gnd', fromPartId: 'drv-1', fromPinId: 'GND', toPartId: 'bb-1', toPinId: 'T_NEG_12', color: '#1E293B' },
      { id: 'w-drv-aia', fromPartId: 'drv-1', fromPinId: 'A_IA', toPartId: 'uno-1', toPinId: 'D5', color: '#22C55E' },
      { id: 'w-drv-aib', fromPartId: 'drv-1', fromPinId: 'A_IB', toPartId: 'uno-1', toPinId: 'D6', color: '#3B82F6' },
      { id: 'w-pump-pos', fromPartId: 'drv-1', fromPinId: 'MA_1', toPartId: 'pump-1', toPinId: 'POS', color: '#EF4444' },
      { id: 'w-pump-neg', fromPartId: 'drv-1', fromPinId: 'MA_2', toPartId: 'pump-1', toPinId: 'NEG', color: '#1E293B' },
    ],
    rules: [
      {
        id: 'led-anode',
        description: '[1단계] 아두이노 D13 → 220Ω 저항 → LED (+)',
        hint: '아두이노 D13에서 220Ω 저항을 거쳐 LED(+)에 연결하세요.',
        endpoints: [
          { partType: 'arduino-uno', pinIds: ['D13'] },
          { partType: 'led-red', pinIds: ['ANODE'] },
        ],
      },
      {
        id: 'led-cathode',
        description: '[1단계] LED (-) → GND',
        hint: 'LED(-)를 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'led-red', pinIds: ['CATHODE'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-vcc',
        description: '[2단계] 토양 수분 센서 VCC → 5V',
        hint: '센서 VCC를 5V(또는 브레드보드 + 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'soil-gnd',
        description: '[2단계] 토양 수분 센서 GND → GND',
        hint: '센서 GND를 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'soil-ao',
        description: '[2단계] 토양 수분 센서 SIG(A0) → 아두이노 A0',
        hint: '센서 신호 핀을 아두이노 A0에 연결하세요.',
        endpoints: [
          { partType: 'soil-moisture', pinIds: ['AO'] },
          { partType: 'arduino-uno', pinIds: ['A0'] },
        ],
      },
      {
        id: 'buz-pos',
        description: '[3단계] 피에조 부저 (+) → 아두이노 D8',
        hint: '피에조 부저(+)를 아두이노 D8에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['POS'] },
          { partType: 'arduino-uno', pinIds: ['D8'] },
        ],
      },
      {
        id: 'buz-neg',
        description: '[3단계] 피에조 부저 (-) → GND',
        hint: '피에조 부저(-)를 GND에 연결하세요.',
        endpoints: [
          { partType: 'buzzer', pinIds: ['NEG'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-vcc',
        description: '[4단계] L9110S VCC → 5V 전원',
        hint: 'L9110S 드라이버의 VCC 핀을 5V(또는 브레드보드 + 레일)에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['VCC'] },
          { partType: 'arduino-uno', pinIds: ['5V'] },
        ],
      },
      {
        id: 'drv-gnd',
        description: '[4단계] L9110S GND → GND',
        hint: 'L9110S 드라이버의 GND 핀을 GND(또는 브레드보드 - 레일)에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['GND'] },
          { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
        ],
      },
      {
        id: 'drv-aia',
        description: '[4단계] L9110S A-1A → 아두이노 D5',
        hint: 'L9110S의 A-1A 핀을 아두이노 D5에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IA'] },
          { partType: 'arduino-uno', pinIds: ['D5'] },
        ],
      },
      {
        id: 'drv-aib',
        description: '[4단계] L9110S A-1B → 아두이노 D6',
        hint: 'L9110S의 A-1B 핀을 아두이노 D6에 연결하세요.',
        endpoints: [
          { partType: 'l9110s-driver', pinIds: ['A_IB'] },
          { partType: 'arduino-uno', pinIds: ['D6'] },
        ],
      },
      {
        id: 'pump-pos',
        description: '[4단계] 워터펌프 (+) → L9110S MOTOR A',
        hint: '워터펌프의 (+) 빨간선을 L9110S 상단 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['POS'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
      {
        id: 'pump-neg',
        description: '[4단계] 워터펌프 (-) → L9110S MOTOR A',
        hint: '워터펌프의 (-) 검정선을 L9110S 상단 나머지 MOTOR A 단자에 연결하세요.',
        endpoints: [
          { partType: 'water-pump', pinIds: ['NEG'] },
          { partType: 'l9110s-driver', pinIds: ['MA_1', 'MA_2'] },
        ],
      },
    ],
    exampleCode: `// [4단계 최종] 아두이노 스마트팜 자동 물주기 완성 예제
const int soilPin = A0;       // 토양 수분 센서 (A0)
const int ledPin = 13;        // 상태 LED (D13)
const int buzzerPin = 8;      // 알림 부저 (D8)
const int A_IA = 5;           // L9110S A-1A (D5)
const int A_IB = 6;           // L9110S A-1B (D6)
const int dryThreshold = 600; // 건조 기준값

void setup() {
  Serial.begin(9600);
  pinMode(ledPin, OUTPUT);
  pinMode(buzzerPin, OUTPUT);
  pinMode(A_IA, OUTPUT);
  pinMode(A_IB, OUTPUT);
  digitalWrite(A_IA, LOW);
  digitalWrite(A_IB, LOW);
  Serial.println("🌱 4단계 스마트팜 자동 물주기 시스템 가동!");
}

void loop() {
  int soilValue = analogRead(soilPin);
  Serial.print("토양 수분값: ");
  Serial.println(soilValue);

  if (soilValue > dryThreshold) {
    digitalWrite(ledPin, HIGH);
    digitalWrite(buzzerPin, HIGH);
    digitalWrite(A_IA, HIGH);  // 워터펌프 ON!
    digitalWrite(A_IB, LOW);
    Serial.println("💧 건조 감지! LED+부저+워터펌프 작동 중...");
    delay(400);
    digitalWrite(buzzerPin, LOW);
    delay(500);
  } else {
    digitalWrite(ledPin, LOW);
    digitalWrite(buzzerPin, LOW);
    digitalWrite(A_IA, LOW);   // 워터펌프 OFF
    digitalWrite(A_IB, LOW);
    Serial.println("🌿 수분 충분! 물주기 정지");
    delay(900);
  }
}`,
  },
];
