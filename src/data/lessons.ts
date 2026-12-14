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
    courseName: '아두이노 공통 기초',
    title: '1단계. LED 확장 미션 (노랑·초록 LED 추가)',
    subtitle: '빨강 LED(D13) 기본 연결 제공 · 노랑(D12)·초록(D11) LED 추가 & 코드 수정',
    description:
      '빨간색 LED(D13)와 브레드보드 전원은 이미 연결되어 있습니다! 좌측 부품함에서 노랑 LED(D12), 초록 LED(D11)와 220Ω 막대저항을 추가 연결하고, 예제 코드를 수정해 3색 LED가 모두 켜지는지 시뮬레이션해 보세요.',
    theory: [
      {
        id: 't1-1',
        title: '1. LED 극성 (+ 애노드 / - 캐소드)',
        body: 'LED는 전류가 한 방향으로만 흐르는 발광 다이오드입니다. 긴 다리(+)는 아두이노 신호 핀(D11~D13) 쪽으로, 짧은 다리(-)는 GND 쪽으로 연결해야 불이 켜집니다.',
        tip: '캔버스에서 LED를 선택한 뒤 [F] 키(좌우 반전)를 누르면 +/- 다리 방향을 쉽게 바꿀 수 있어요.',
      },
      {
        id: 't1-2',
        title: '2. 220Ω 막대저항을 꼭 연결하는 이유',
        body: '아두이노 디지털 핀의 5V 전압이 LED에 직접 걸리면 과전류가 흘러 LED가 탈 수 있습니다. 220Ω(빨-빨-갈-금) 저항을 직렬로 연결해 전류를 안전하게 제한합니다.',
      },
      {
        id: 't1-3',
        title: '3. 브레드보드 내부 연결 구조',
        body: '상·하단 빨강(+)/파랑(-) 레일은 가로로 길게 연결되어 전원 분배에 쓰고, 중앙 a~e / f~j 구멍은 세로 5칸씩 연결되어 부품을 꽂아 서로 연결합니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r1-1',
        domain: '회로 설계',
        high: '3색 LED와 220Ω 저항을 극성 오류·합선 없이 브레드보드에 정확히 구성함',
        mid: 'LED 1~2개를 추가 연결했으나 일부 극성·저항 연결에 수정이 필요함',
        low: '기본 제공 회로 외 추가 배선을 완성하지 못함',
      },
      {
        id: 'r1-2',
        domain: '개념 이해',
        high: 'LED 극성과 220Ω 전류 제한 저항의 역할을 정확히 설명하고 퀴즈를 모두 해결함',
        mid: '저항의 필요성은 이해하나 브레드보드 내부 연결 일부를 혼동함',
        low: '기본 회로 개념 확인이 추가로 필요함',
      },
    ],
    quiz: [
      {
        id: 'q1-1',
        rubricDomain: '개념 이해',
        question: 'LED 회로에 220Ω 막대저항을 직렬로 연결하는 가장 큰 이유는 무엇인가요?',
        options: [
          'LED의 빛 색깔을 바꾸기 위해서',
          '과전류가 흘러 LED가 손상되는 것을 막기 위해서',
          '아두이노의 USB 전원을 끄기 위해서',
          '전선 길이를 늘리기 위해서',
        ],
        answerIndex: 1,
        explanation: '5V 전압이 LED에 바로 인가되면 과전류로 LED가 파손되므로, 220Ω 저항으로 전류를 안전하게 제한합니다.',
      },
      {
        id: 'q1-2',
        rubricDomain: '회로 설계',
        question: '5mm LED를 올바르게 연결할 때 짧은 다리(-, 캐소드)는 어디에 연결해야 하나요?',
        options: ['아두이노 5V 핀', '아두이노 A0 핀', '아두이노 GND(또는 브레드보드 - 레일)', '아두이노 VIN 핀'],
        answerIndex: 2,
        explanation: 'LED의 짧은 다리(-)는 전류가 빠져나가는 GND(접지)에 연결해야 합니다.',
      },
      {
        id: 'q1-3',
        rubricDomain: '코드 응용',
        question: '아두이노 D12 핀에 연결된 노랑 LED를 켜기 위해 setup()과 loop()에 필요한 함수 조합은?',
        options: [
          'pinMode(12, OUTPUT) / digitalWrite(12, HIGH)',
          'pinMode(12, INPUT) / analogRead(12)',
          'Serial.begin(12) / delay(12)',
          'pinMode(12, OUTPUT) / digitalWrite(12, LOW)',
        ],
        answerIndex: 0,
        explanation: '출력 핀으로 쓰려면 pinMode(12, OUTPUT)으로 설정한 뒤 digitalWrite(12, HIGH)로 5V를 출력합니다.',
      },
    ],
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
    courseName: '아두이노 스마트팜',
    title: '2단계. 토양 수분 센서 추가하기',
    subtitle: '1단계 회로 + 토양 수분 센서(A0)로 건조 감지 LED 켜기',
    description:
      '1단계에서 연결한 LED + 220Ω 저항 회로에 토양 수분 센서를 추가합니다. 센서 VCC→5V, GND→GND, 신호(A0)→아두이노 A0에 연결한 뒤 수분 슬라이더를 움직여 LED가 반응하는지 확인하세요!',
    theory: [
      {
        id: 't2-1',
        title: '1. 토양 수분 센서(FC-28/YL-69)의 측정 원리',
        body: '흙 속에 수분이 많으면 전기가 잘 통해 저항이 낮아지고(아날로그 값이 낮아짐), 흙이 건조하면 전기가 잘 안 통해 저항이 높아집니다(아날로그 값이 높아짐).',
        tip: '시뮬레이터에서는 건조할수록 ~950, 촉촉할수록 ~250 범위의 값을 반환합니다.',
      },
      {
        id: 't2-2',
        title: '2. 아날로그 입력(A0)과 조건문(if)',
        body: 'analogRead(A0) 함수는 센서의 연속적인 전압 변화를 0~1023 사이의 정수로 읽어옵니다. 이 값을 기준값(dryThreshold)과 if문으로 비교해 물 부족 여부를 판단합니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r2-1',
        domain: '회로 설계',
        high: 'FC-28 센서의 VCC·GND·A0 핀을 정확히 연결하고 기존 LED 회로와 안정적으로 연동함',
        mid: '센서를 연결했으나 전원 또는 신호 핀 연결 오류를 피드백을 보고 수정함',
        low: '센서 전원/신호 배선을 완성하지 못함',
      },
      {
        id: 'r2-2',
        domain: '코드 응용',
        high: 'analogRead 값의 변화 방향(건조=높음)을 이해하고 기준값(dryThreshold)을 목적에 맞게 조정함',
        mid: '예제 코드를 실행해 센서값 변화를 관찰함',
        low: '아날로그 입력과 조건문의 관계를 파악하지 못함',
      },
    ],
    quiz: [
      {
        id: 'q2-1',
        rubricDomain: '개념 이해',
        question: '아두이노 Uno의 analogRead(A0) 함수가 반환할 수 있는 정수 값의 범위는?',
        options: ['0 ~ 1', '0 ~ 255', '0 ~ 1023', '0 ~ 5000'],
        answerIndex: 2,
        explanation: '아두이노 Uno는 10비트 ADC를 사용하므로 아날로그 전압(0~5V)을 0~1023(1024단계)의 숫자로 변환합니다.',
      },
      {
        id: 'q2-2',
        rubricDomain: '문제 해결',
        question: '화분 흙이 아주 건조할 때 FC-28 토양 수분 센서의 A0 값은 어떻게 변하나요?',
        options: [
          '수분이 없어 저항이 커지므로 값이 높아진다 (예: 800~950)',
          '항상 0으로 고정된다',
          '음수(-) 값이 출력된다',
          '수분과 무관하게 일정하다',
        ],
        answerIndex: 0,
        explanation: '건조한 흙은 전기 저항이 높아지므로 센서 출력 전압이 올라가 A0 값이 커집니다.',
      },
    ],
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
    courseName: '아두이노 스마트팜',
    title: '3단계. 피에조 부저 추가하기',
    subtitle: '2단계 회로 + 능동형 피에조 부저(D8) 물 부족 경고음',
    description:
      '2단계 회로에 능동형 피에조 부저를 추가합니다. 부저(+)를 아두이노 D8, 부저(-)를 GND에 연결해 흙이 건조할 때 LED와 함께 경고음이 울리도록 완성해 보세요!',
    theory: [
      {
        id: 't3-1',
        title: '1. 능동형 vs 수동형 피에조 부저',
        body: '키트에 포함된 능동형(Active) 부저는 내부에 발진 회로가 들어 있어 digitalWrite(pin, HIGH)로 전원만 주면 바로 일정한 알림음이 울립니다.',
        tip: '윗면에 (+) 표시가 있는 쪽이 신호 핀(D8), 반대쪽이 GND입니다.',
      },
      {
        id: 't3-2',
        title: '2. 멀티모달(시각 + 청각) 알림 설계',
        body: 'LED(시각)와 부저(청각)를 함께 제어하면 사용자가 화분에서 떨어져 있어도 물 부족 상태를 즉시 인지할 수 있습니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r3-1',
        domain: '회로 설계',
        high: '능동형 부저의 극성을 정확히 구분해 D8·GND에 연결하고 기존 센서·LED와 함께 동작시킴',
        mid: '부저를 연결했으나 극성 또는 핀 번호를 한 번 수정함',
        low: '부저 배선을 완성하지 못함',
      },
    ],
    quiz: [
      {
        id: 'q3-1',
        rubricDomain: '개념 이해',
        question: '능동형(Active) 피에조 부저에서 소리를 울리게 하는 가장 간단한 아두이노 명령은?',
        options: [
          'analogRead(buzzerPin)',
          'digitalWrite(buzzerPin, HIGH)',
          'Serial.println(buzzerPin)',
          'digitalRead(buzzerPin)',
        ],
        answerIndex: 1,
        explanation: '능동형 부저는 내부 발진 회로 덕분에 HIGH 신호만 인가해도 즉시 소리가 납니다.',
      },
    ],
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
    courseName: '아두이노 스마트팜',
    title: '4단계. 워터펌프 추가해 스마트팜 완성하기',
    subtitle: '3단계 회로 + L9110S 모터 드라이버 + 워터펌프 자동 물주기 최종 완성',
    description:
      '최종 단계! 3단계 회로에 L9110S 모터 드라이버(D5, D6)와 점퍼선형 워터펌프를 연결해 흙이 건조할 때 LED·부저 알림과 함께 자동으로 물을 공급하는 스마트팜을 완성해 보세요!',
    theory: [
      {
        id: 't4-1',
        title: '1. 워터펌프를 아두이노 핀에 직접 꽂으면 안 되는 이유',
        body: '아두이노 디지털 핀의 최대 출력 전류는 약 20~40mA로 매우 약합니다. 워터펌프처럼 큰 전류가 필요한 모터를 직접 연결하면 보드가 손상되므로 반드시 L9110S 모터 드라이버를 거쳐 구동합니다.',
      },
      {
        id: 't4-2',
        title: '2. L9110S 제어 원리와 자동 피드백 제어',
        body: 'A-1A = HIGH, A-1B = LOW 신호를 주면 MOTOR A 단자에 전류가 흘러 워터펌프가 작동합니다. 물이 공급되어 토양 수분이 기준치 이상이 되면 자동으로 펌프를 멈추는 폐루프(Closed-loop) 자동화 시스템입니다.',
      },
    ],
    rubricCriteria: [
      {
        id: 'r4-1',
        domain: '회로 설계',
        high: '센서·LED·부저·L9110S·워터펌프 전체 시스템을 합선 없이 완성하고 자동 급수를 구현함',
        mid: '대부분의 배선을 완료했으나 모터 드라이버 제어 핀 일부를 수정해 완성함',
        low: '모터 드라이버와 워터펌프 연동을 완성하지 못함',
      },
      {
        id: 'r4-2',
        domain: '문제 해결',
        high: '모터 드라이버의 필요성과 피드백 제어 원리를 설명하고 퀴즈·시뮬레이션을 모두 통과함',
        mid: '시뮬레이션 동작은 확인했으나 원리 이해 문항 일부를 보완함',
        low: '전체 시스템 동작 원리 보충 학습이 필요함',
      },
    ],
    quiz: [
      {
        id: 'q4-1',
        rubricDomain: '개념 이해',
        question: '워터펌프를 아두이노 디지털 핀에 직접 연결하지 않고 L9110S 모터 드라이버를 사용하는 이유는?',
        options: [
          '워터펌프가 필요로 하는 큰 구동 전류를 아두이노 핀이 직접 감당할 수 없기 때문에',
          '전선 색깔을 예쁘게 맞추기 위해서',
          '토양 수분 센서를 대신하기 위해서',
          'LED를 더 밝게 켜기 위해서',
        ],
        answerIndex: 0,
        explanation: '모터류는 아두이노 핀의 허용 전류(약 40mA)보다 훨씬 큰 전류를 소모하므로 모터 드라이버를 통해 안전하게 구동해야 합니다.',
      },
      {
        id: 'q4-2',
        rubricDomain: '코드 응용',
        question: 'L9110S 채널 A에 연결된 워터펌프를 정지시키려면 A-1A와 A-1B에 어떤 신호를 주어야 하나요?',
        options: [
          'A-1A = HIGH, A-1B = LOW',
          'A-1A = LOW, A-1B = HIGH',
          'A-1A = LOW, A-1B = LOW',
          '둘 다 analogRead 호출',
        ],
        answerIndex: 2,
        explanation: '두 입력을 모두 LOW로 만들면 모터 양단에 전위차가 없어져 워터펌프가 안전하게 정지합니다.',
      },
    ],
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
