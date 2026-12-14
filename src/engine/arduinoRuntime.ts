/**
 * Lightweight browser-native Arduino C++ Sketch Runtime
 * Supports real async delay(ms) so LED blink, buzzer beeps, and timed watering
 * execute authentically inside setup() and loop().
 */

export interface ArduinoRuntimeAPI {
  pinMode: (pin: number | string, mode: string) => void;
  digitalWrite: (pin: number | string, value: number | boolean) => void;
  analogWrite: (pin: number | string, value: number) => void;
  digitalRead: (pin: number | string) => number;
  analogRead: (pin: number | string) => number;
  delay: (ms: number) => Promise<void>;
  serialPrint: (text: string, newline: boolean) => void;
  lcdClear: () => void;
  lcdSetCursor: (col: number, row: number) => void;
  lcdPrint: (text: string) => void;
}

export interface CompiledSketch {
  runSetup: () => Promise<void>;
  runLoop: () => Promise<void>;
}

/**
 * Transpiles an Arduino C++ sketch into async executable JS functions (`setup` & `loop`).
 */
export function compileArduinoSketch(code: string, api: ArduinoRuntimeAPI): CompiledSketch {
  let src = code;

  // Strip #include lines
  src = src.replace(/^\s*#include\s+[<"][^>"]+[>"].*$/gm, '');

  // Convert #define NAME VALUE -> const NAME = VALUE;
  src = src.replace(/^\s*#define\s+([A-Za-z_]\w*)\s+([^\r\n]+)/gm, 'const $1 = $2;');

  // Remove LiquidCrystal_I2C lcd(...); declarations (we inject `lcd`)
  src = src.replace(/^\s*LiquidCrystal_I2C\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*;/gm, '');

  // Convert function definitions to async functions so delay() can be awaited anywhere
  src = src.replace(
    /\b(?:void|int|long|float|double|bool|boolean|String)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g,
    (_, fnName, params) => {
      const cleanParams = params
        .split(',')
        .map((p: string) => p.trim())
        .filter(Boolean)
        .map((p: string) => p.split(/\s+/).pop())
        .join(', ');
      return `async function ${fnName}(${cleanParams}) {`;
    }
  );

  // Convert const typed variable declarations: const int x = 7; -> const x = 7;
  src = src.replace(
    /\bconst\s+(?:unsigned\s+)?(?:int|long|float|double|bool|boolean|byte|char|String)\s+/g,
    'const '
  );

  // Convert mutable typed variable declarations: int x = 0; -> let x = 0;
  src = src.replace(
    /\b(?:unsigned\s+)?(?:int|long|float|double|bool|boolean|byte|char|String)\s+/g,
    'let '
  );

  // Inject `await` before delay(...) calls
  src = src.replace(/\bdelay\s*\(/g, 'await delay(');

  const HIGH = 1;
  const LOW = 0;
  const INPUT = 'INPUT';
  const OUTPUT = 'OUTPUT';
  const INPUT_PULLUP = 'INPUT_PULLUP';
  const A0 = 'A0';
  const A1 = 'A1';
  const A2 = 'A2';
  const A3 = 'A3';
  const A4 = 'A4';
  const A5 = 'A5';

  const Serial = {
    begin: (_baud: number) => {},
    print: (val: unknown) => api.serialPrint(String(val), false),
    println: (val: unknown = '') => api.serialPrint(String(val), true),
  };

  const lcd = {
    init: () => api.lcdClear(),
    begin: (_cols?: number, _rows?: number) => api.lcdClear(),
    backlight: () => {},
    noBacklight: () => {},
    clear: () => api.lcdClear(),
    setCursor: (col: number, row: number) => api.lcdSetCursor(col, row),
    print: (val: unknown) => api.lcdPrint(String(val)),
  };

  const map = (x: number, inMin: number, inMax: number, outMin: number, outMax: number) =>
    Math.round(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);

  const constrain = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

  const wrapperCode = `
    "use strict";
    ${src}
    return {
      setup: typeof setup === 'function' ? setup : async function() {},
      loop: typeof loop === 'function' ? loop : async function() {}
    };
  `;

  try {
    const factory = new Function(
      'HIGH',
      'LOW',
      'INPUT',
      'OUTPUT',
      'INPUT_PULLUP',
      'A0',
      'A1',
      'A2',
      'A3',
      'A4',
      'A5',
      'pinMode',
      'digitalWrite',
      'analogWrite',
      'digitalRead',
      'analogRead',
      'delay',
      'map',
      'constrain',
      'Serial',
      'lcd',
      wrapperCode
    );

    const sketch = factory(
      HIGH,
      LOW,
      INPUT,
      OUTPUT,
      INPUT_PULLUP,
      A0,
      A1,
      A2,
      A3,
      A4,
      A5,
      api.pinMode,
      api.digitalWrite,
      api.analogWrite,
      api.digitalRead,
      api.analogRead,
      api.delay,
      map,
      constrain,
      Serial,
      lcd
    );

    return {
      runSetup: () => Promise.resolve(sketch.setup()),
      runLoop: () => Promise.resolve(sketch.loop()),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`아두이노 코드 문법 오류: ${msg}`);
  }
}

export function normalizeArduinoPin(pin: number | string): string {
  if (typeof pin === 'string') {
    const upper = pin.trim().toUpperCase();
    if (upper.startsWith('A') || upper.startsWith('D')) return upper;
    return `D${upper}`;
  }
  return `D${pin}`;
}
