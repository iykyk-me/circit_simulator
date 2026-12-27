import { PartDefinition, PartPin } from '../types/circuit';

/**
 * Exact coordinate mapper from official Fritzing halfBreadboard.svg
 * viewBox="0 0 245.037 151.2" -> rendered at 342 x 211 px (scale ~1.3956)
 */
function buildFritzingBreadboard400Pins(): PartPin[] {
  const pins: PartPin[] = [];
  const sx = 342 / 245.037;
  const sy = 211 / 151.2;
  const r = (v: number) => Math.round(v * 10) / 10;

  // Power rails: 5 groups of 5 holes (25 holes per rail x 4 = 100 holes)
  // Exact SVG cx: 25.32 + g*43.2 + k*7.2
  let idx = 0;
  for (let g = 0; g < 5; g++) {
    for (let k = 0; k < 5; k++) {
      const svgX = 25.32 + g * 43.2 + k * 7.2;
      const x = r(svgX * sx);
      // Top rails: cy=7.2 (- blue), cy=14.4 (+ red)
      pins.push({
        id: `T_NEG_${idx}`,
        label: `상단 - 레일 (${idx + 1})`,
        x,
        y: r(7.2 * sy),
        role: 'breadboard',
        busId: 'rail_top_neg',
      });
      pins.push({
        id: `T_POS_${idx}`,
        label: `상단 + 레일 (${idx + 1})`,
        x,
        y: r(14.4 * sy),
        role: 'breadboard',
        busId: 'rail_top_pos',
      });
      // Bottom rails: cy=136.8 (- blue), cy=144 (+ red)
      pins.push({
        id: `B_NEG_${idx}`,
        label: `하단 - 레일 (${idx + 1})`,
        x,
        y: r(136.8 * sy),
        role: 'breadboard',
        busId: 'rail_bot_neg',
      });
      pins.push({
        id: `B_POS_${idx}`,
        label: `하단 + 레일 (${idx + 1})`,
        x,
        y: r(144.0 * sy),
        role: 'breadboard',
        busId: 'rail_bot_pos',
      });
      idx++;
    }
  }

  // Main matrix: 32 columns (cx=10.92..234.12 in breadboard-400.svg) x 5 upper rows + 5 lower rows
  const upperSvgY = [36, 43.2, 50.4, 57.6, 64.8];
  const upperNames = ['a', 'b', 'c', 'd', 'e'];
  const lowerSvgY = [86.4, 93.6, 100.8, 108, 115.2];
  const lowerNames = ['f', 'g', 'h', 'i', 'j'];

  for (let c = 0; c < 32; c++) {
    const svgX = 10.92 + c * 7.2;
    const x = r(svgX * sx);
    const colLabel = c >= 2 ? String(c - 1) : `L${c + 1}`;
    upperSvgY.forEach((svgY, rIdx) => {
      pins.push({
        id: `U_${c}_${upperNames[rIdx]}`,
        label: `브레드보드 ${colLabel}${upperNames[rIdx]}`,
        x,
        y: r(svgY * sy),
        role: 'breadboard',
        busId: `strip_u_${c}`,
      });
    });
    lowerSvgY.forEach((svgY, rIdx) => {
      pins.push({
        id: `L_${c}_${lowerNames[rIdx]}`,
        label: `브레드보드 ${colLabel}${lowerNames[rIdx]}`,
        x,
        y: r(svgY * sy),
        role: 'breadboard',
        busId: `strip_l_${c}`,
      });
    });
  }

  return pins;
}

/** Helper to map official Fritzing SVG coordinates to rendered px */
function mapPin(
  svgX: number,
  svgY: number,
  vbW: number,
  vbH: number,
  w: number,
  h: number
): { x: number; y: number } {
  return {
    x: Math.round(((svgX / vbW) * w) * 10) / 10,
    y: Math.round(((svgY / vbH) * h) * 10) / 10,
  };
}

// Universal physical breadboard 0.1-inch pin pitch (342 / 245.037 * 7.2 = 10.0488 px)
const BB_PITCH = (342 / 245.037) * 7.2;

function makeLedPart(
  type: string,
  colorKo: string,
  colorEn: string,
  kitQty?: number
): PartDefinition {
  // Official Fritzing LED-5mm-red-leg.svg: viewBox="0 0 21.467 40.565"
  // Pin spacing in SVG = 16.29 - 6.287 = 10.003 -> scale so leg spacing is EXACTLY 2 * BB_PITCH!
  const scale = (2 * BB_PITCH) / (16.29 - 6.287);
  const w = Math.round(21.467 * scale * 10) / 10;
  const h = Math.round(40.565 * scale * 10) / 10;
  const cathode = mapPin(6.287, 40.565, 21.467, 40.565, w, h);
  const anode = mapPin(16.29, 40.565, 21.467, 40.565, w, h);
  return {
    type,
    name: `5mm LED (${colorKo})`,
    englishName: `5mm ${colorEn} LED`,
    category: 'actuator',
    description: `Fritzing 공식 5mm ${colorKo} LED입니다. 다리 간격이 브레드보드 2칸에 정확히 맞습니다.`,
    width: w,
    height: h,
    kitQty,
    pins: [
      { id: 'CATHODE', label: '- (짧은 다리 / 캐소드)', x: cathode.x, y: cathode.y, role: 'gnd' },
      { id: 'ANODE', label: '+ (긴 다리 / 애노드)', x: anode.x, y: anode.y, role: 'signal' },
    ],
  };
}

// Official Fritzing Arduino Uno Rev3: viewBox="0 0 212.372 151.2" -> exact 1:1 physical scale with breadboard!
const UNO_SCALE = BB_PITCH / 7.2;
const UNO_W = Math.round(212.372 * UNO_SCALE * 10) / 10;
const UNO_H = Math.round(151.2 * UNO_SCALE * 10) / 10;
const unoPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 212.372, 151.2, UNO_W, UNO_H);

// Official Fritzing FC-28 Soil Hygrometer Module (Blue LM393 4-pin): viewBox="0 0 39.69 90.71" (pin pitch = 7.2 -> exact 1 * BB_PITCH!)
const SOIL_SCALE = BB_PITCH / 7.2;
const SOIL_W = Math.round(39.69 * SOIL_SCALE * 10) / 10;
const SOIL_H = Math.round(90.71 * SOIL_SCALE * 10) / 10;
const soilPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 39.69, 90.71, SOIL_W, SOIL_H);

// Official Fritzing Driver L9110.fzpz: viewBox="0 0 80.0625 105.4919" (6-pin header pitch = 9.0 -> exact 1 * BB_PITCH!)
const L9110_SCALE = BB_PITCH / 9.0;
const L9110_W = Math.round(80.0625 * L9110_SCALE * 10) / 10;
const L9110_H = Math.round(105.4919 * L9110_SCALE * 10) / 10;
const l9110Pin = (svgX: number, svgY: number) =>
  mapPin(svgX, svgY, 80.0625, 105.4919, L9110_W, L9110_H);

// Official Fritzing dc_motor_leg.svg: viewBox="0 0 120.132 55.721" -> 150 x 70
const PUMP_W = 150;
const PUMP_H = 70;
const pumpPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 120.132, 55.721, PUMP_W, PUMP_H);

// Official Fritzing Battery_block_9V85_leg.svg: viewBox="0 0 95.269 151.872" -> 104 x 166
const BAT_W = 104;
const BAT_H = 166;
const batPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 95.269, 151.872, BAT_W, BAT_H);

// Official Fritzing resistor_220.svg: viewBox="0 0 42.917 9.71"
// Pin spacing in SVG = 41.4 - 1.5 = 39.9 -> scale so leg spacing is EXACTLY 6 * BB_PITCH!
const RES_SCALE = (6 * BB_PITCH) / (41.4 - 1.5);
const RES_W = Math.round(42.917 * RES_SCALE * 10) / 10;
const RES_H = Math.round(9.71 * RES_SCALE * 10) / 10;
const resPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 42.917, 9.71, RES_W, RES_H);

// Official Fritzing Buzzer.fzpz: viewBox="0 0 29.2448 29.2448"
// Pin spacing in SVG = 23.72 - 5.51 = 18.21 -> scale so pin spacing is EXACTLY 4 * BB_PITCH!
const BUZ_SCALE = (4 * BB_PITCH) / (23.72 - 5.51);
const BUZ_W = Math.round(29.2448 * BUZ_SCALE * 10) / 10;
const BUZ_H = Math.round(29.2448 * BUZ_SCALE * 10) / 10;
const buzPin = (svgX: number, svgY: number) => mapPin(svgX, svgY, 29.2448, 29.2448, BUZ_W, BUZ_H);

export const BUILTIN_PARTS: PartDefinition[] = [
  {
    type: 'arduino-uno',
    name: '아두이노 우노 (Uno R3)',
    englishName: 'Arduino Uno R3',
    category: 'board',
    description: 'Fritzing 공식 Arduino Uno Rev3 보드입니다.',
    width: UNO_W,
    height: UNO_H,
    kitQty: 1,
    pins: [
      // Top digital header (cy=7.2)
      { id: 'GND3', label: 'GND', ...unoPin(92.852, 7.2), role: 'gnd', busId: 'uno_gnd' },
      { id: 'D13', label: 'D13', ...unoPin(100.052, 7.2), role: 'digital' },
      { id: 'D12', label: 'D12', ...unoPin(107.252, 7.2), role: 'digital' },
      { id: 'D11', label: 'D11 (~)', ...unoPin(114.452, 7.2), role: 'digital' },
      { id: 'D10', label: 'D10 (~)', ...unoPin(121.652, 7.2), role: 'digital' },
      { id: 'D9', label: 'D9 (~)', ...unoPin(128.852, 7.2), role: 'digital' },
      { id: 'D8', label: 'D8', ...unoPin(136.051, 7.2), role: 'digital' },
      { id: 'D7', label: 'D7', ...unoPin(147.573, 7.2), role: 'digital' },
      { id: 'D6', label: 'D6 (~)', ...unoPin(154.772, 7.2), role: 'digital' },
      { id: 'D5', label: 'D5 (~)', ...unoPin(161.972, 7.2), role: 'digital' },
      { id: 'D4', label: 'D4', ...unoPin(169.172, 7.2), role: 'digital' },
      { id: 'D3', label: 'D3 (~)', ...unoPin(176.372, 7.2), role: 'digital' },
      { id: 'D2', label: 'D2', ...unoPin(183.573, 7.2), role: 'digital' },
      { id: 'D1', label: 'D1 (TX)', ...unoPin(190.772, 7.2), role: 'digital' },
      { id: 'D0', label: 'D0 (RX)', ...unoPin(197.972, 7.2), role: 'digital' },

      // Bottom power header (cy=144)
      { id: '3V3', label: '3.3V', ...unoPin(118.772, 144), role: 'power' },
      { id: '5V', label: '5V', ...unoPin(125.972, 144), role: 'power' },
      { id: 'GND1', label: 'GND', ...unoPin(133.172, 144), role: 'gnd', busId: 'uno_gnd' },
      { id: 'GND2', label: 'GND', ...unoPin(140.372, 144), role: 'gnd', busId: 'uno_gnd' },
      { id: 'VIN', label: 'VIN', ...unoPin(147.572, 144), role: 'power' },

      // Bottom analog header (cy=144)
      { id: 'A0', label: 'A0', ...unoPin(161.972, 144), role: 'analog' },
      { id: 'A1', label: 'A1', ...unoPin(169.172, 144), role: 'analog' },
      { id: 'A2', label: 'A2', ...unoPin(176.372, 144), role: 'analog' },
      { id: 'A3', label: 'A3', ...unoPin(183.573, 144), role: 'analog' },
      { id: 'A4', label: 'A4 (SDA)', ...unoPin(190.772, 144), role: 'i2c_sda' },
      { id: 'A5', label: 'A5 (SCL)', ...unoPin(197.972, 144), role: 'i2c_scl' },
    ],
  },
  {
    type: 'breadboard-half',
    name: '브레드보드 400홀',
    englishName: '400-Tie Breadboard',
    category: 'basic',
    description: 'Fritzing 공식 400홀 브레드보드(상하 전원 레일 + 30열 × 10행)입니다.',
    width: 342,
    height: 211,
    kitQty: 1,
    pins: buildFritzingBreadboard400Pins(),
  },
  {
    type: 'soil-moisture',
    name: '토양 수분 센서 (FC-28/YL-69)',
    englishName: 'FC-28 Soil Moisture Sensor',
    category: 'sensor',
    description: 'Fritzing FC-28(YL-69) 2단 분리형 토양 수분 센서입니다. 하단 4핀(A0, D0, GND, VCC)이 브레드보드 1칸 간격에 정확히 맞습니다.',
    width: SOIL_W,
    height: SOIL_H,
    kitQty: 1,
    pins: [
      { id: 'AO', label: 'A0 (아날로그 신호)', ...soilPin(9.228, 83.435), role: 'analog' },
      { id: 'DO', label: 'D0 (디지털 신호)', ...soilPin(16.429, 83.435), role: 'signal' },
      { id: 'GND', label: 'GND (-)', ...soilPin(23.629, 83.435), role: 'gnd' },
      { id: 'VCC', label: 'VCC (5V)', ...soilPin(30.829, 83.435), role: 'power' },
    ],
  },
  {
    type: 'l9110s-driver',
    name: 'L9110S 모터 드라이버 모듈',
    englishName: 'L9110S Motor Driver',
    category: 'actuator',
    description: 'Fritzing L9110S 2채널 모터 드라이버 모듈입니다. 상단 MOTOR A/B, 하단 제어핀 6개.',
    width: L9110_W,
    height: L9110_H,
    kitQty: 1,
    pins: [
      // Top screw terminals (y=8.5)
      { id: 'MB_1', label: 'MOTOR B (+)', ...l9110Pin(10.87, 8.5), role: 'motor' },
      { id: 'MB_2', label: 'MOTOR B (-)', ...l9110Pin(30.17, 8.5), role: 'motor' },
      { id: 'MA_1', label: 'MOTOR A (+)', ...l9110Pin(50.69, 8.5), role: 'motor' },
      { id: 'MA_2', label: 'MOTOR A (-)', ...l9110Pin(69.98, 8.5), role: 'motor' },
      // Bottom 6-pin header (y=97.26): B-IA, B-IB, GND, VCC, A-IA, A-IB
      { id: 'B_IA', label: 'B-1A (모터B 제어1)', ...l9110Pin(18.74, 97.26), role: 'signal' },
      { id: 'B_IB', label: 'B-1B (모터B 제어2)', ...l9110Pin(27.74, 97.26), role: 'signal' },
      { id: 'GND', label: 'GND', ...l9110Pin(36.74, 97.26), role: 'gnd' },
      { id: 'VCC', label: 'VCC (5V)', ...l9110Pin(45.74, 97.26), role: 'power' },
      { id: 'A_IA', label: 'A-1A (모터A 제어1)', ...l9110Pin(54.74, 97.26), role: 'signal' },
      { id: 'A_IB', label: 'A-1B (모터A 제어2)', ...l9110Pin(63.74, 97.26), role: 'signal' },
    ],
  },
  {
    type: 'water-pump',
    name: '워터펌프 (점퍼선형)',
    englishName: 'Water Pump (DC Motor)',
    category: 'actuator',
    description: 'Fritzing 공식 DC 모터/워터펌프 부품입니다. L9110S MOTOR A 단자에 연결합니다.',
    width: PUMP_W,
    height: PUMP_H,
    kitQty: 1,
    pins: [
      { id: 'POS', label: '+ (빨간 점퍼선)', ...pumpPin(0, 25.573), role: 'motor' },
      { id: 'NEG', label: '- (검정 점퍼선)', ...pumpPin(0, 33.057), role: 'gnd' },
    ],
  },
  {
    type: 'buzzer',
    name: '피에조 부저 (능동형)',
    englishName: 'Active Piezo Buzzer',
    category: 'actuator',
    description: 'Fritzing 능동형 피에조 부저입니다. HIGH 신호를 주면 경고음이 울립니다.',
    width: BUZ_W,
    height: BUZ_H,
    kitQty: 1,
    pins: [
      { id: 'POS', label: '+ (신호)', ...buzPin(5.51, 14.51), role: 'signal' },
      { id: 'NEG', label: '- (GND)', ...buzPin(23.72, 14.63), role: 'gnd' },
    ],
  },
  {
    type: 'battery-9v',
    name: '9V 건전지 (스냅 포함)',
    englishName: '9V Battery',
    category: 'power',
    description: 'Fritzing 공식 9V 건전지 블록입니다.',
    width: BAT_W,
    height: BAT_H,
    kitQty: 1,
    pins: [
      { id: 'POS', label: '+ (9V 빨간선)', ...batPin(95.269, 10.47), role: 'power' },
      { id: 'NEG', label: '- (GND 검정선)', ...batPin(95.269, 17.65), role: 'gnd' },
    ],
  },
  {
    type: 'resistor-220',
    name: '저항 (Ω / kΩ)',
    englishName: 'Resistor',
    category: 'basic',
    description: 'Fritzing 공식 220Ω(빨-빨-갈-금) 막대저항입니다.',
    width: RES_W,
    height: RES_H,
    kitQty: 5,
    pins: [
      { id: 'P1', label: '저항 다리 1', ...resPin(1.455, 5.045), role: 'generic' },
      { id: 'P2', label: '저항 다리 2', ...resPin(41.462, 5.045), role: 'generic' },
    ],
  },
  makeLedPart('led-red', '빨강', 'Red', 5),
  makeLedPart('led-yellow', '노랑', 'Yellow'),
  makeLedPart('led-green', '초록', 'Green'),
  makeLedPart('led-blue', '파랑', 'Blue'),
  makeLedPart('led-white', '하양', 'White'),
  // Optional expansion parts
  {
    type: 'relay-1ch',
    name: '1채널 릴레이 모듈',
    englishName: '1-Channel Relay Module',
    category: 'actuator',
    description: '확장용 1채널 릴레이 모듈입니다.',
    width: 136,
    height: 110,
    kitQty: 1,
    pins: [
      { id: 'VCC', label: 'VCC (5V)', x: 12, y: 34, role: 'power' },
      { id: 'GND', label: 'GND', x: 12, y: 55, role: 'gnd' },
      { id: 'IN', label: 'IN (제어 신호)', x: 12, y: 76, role: 'signal' },
      { id: 'NO', label: 'NO (평상시 열림)', x: 124, y: 30, role: 'relay_no' },
      { id: 'COM', label: 'COM (공통 단자)', x: 124, y: 55, role: 'relay_com' },
      { id: 'NC', label: 'NC (평상시 닫힘)', x: 124, y: 80, role: 'relay_nc' },
    ],
  },
  {
    type: 'i2c-lcd',
    name: 'I2C 1602 LCD 디스플레이',
    englishName: 'I2C LCD 1602',
    category: 'actuator',
    description: '토양 수분값과 펌프 상태를 화면에 글자로 표시하는 확장용 16x2 LCD입니다.',
    width: 210,
    height: 102,
    kitQty: 1,
    pins: [
      { id: 'GND', label: 'GND', x: 12, y: 24, role: 'gnd' },
      { id: 'VCC', label: 'VCC (5V)', x: 12, y: 42, role: 'power' },
      { id: 'SDA', label: 'SDA (A4)', x: 12, y: 60, role: 'i2c_sda' },
      { id: 'SCL', label: 'SCL (A5)', x: 12, y: 78, role: 'i2c_scl' },
    ],
  },
  {
    type: 'dht11',
    name: 'DHT11 온습도 센서',
    englishName: 'DHT11 Temp & Humidity',
    category: 'sensor',
    description: '주변 공기의 온도와 습도를 측정하는 확장용 디지털 센서입니다.',
    width: 78,
    height: 98,
    kitQty: 1,
    pins: [
      { id: 'VCC', label: 'VCC (+)', x: 22, y: 88, role: 'power' },
      { id: 'DATA', label: 'DATA (신호)', x: 39, y: 88, role: 'signal' },
      { id: 'GND', label: 'GND (-)', x: 56, y: 88, role: 'gnd' },
    ],
  },
];

export const LED_PART_TYPES = [
  'led-red',
  'led-yellow',
  'led-green',
  'led-blue',
  'led-white',
];

export function getPartDefinition(
  type: string,
  customParts: PartDefinition[] = []
): PartDefinition | undefined {
  return (
    BUILTIN_PARTS.find((p) => p.type === type) ||
    customParts.find((p) => p.type === type)
  );
}
