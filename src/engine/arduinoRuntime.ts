/**
 * Lightweight browser-native Arduino C++ Sketch Runtime
 * Supports real async delay(ms) so LED blink, buzzer beeps, and timed watering
 * execute authentically inside setup() and loop().
 */
import { CodeDiagnosticError } from '../types/circuit';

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

export class ArduinoSketchError extends Error {
  diagnostics: CodeDiagnosticError[];
  constructor(message: string, diagnostics: CodeDiagnosticError[]) {
    super(message);
    this.name = 'ArduinoSketchError';
    this.diagnostics = diagnostics;
  }
}

const COMMON_TYPOS: Array<{ pattern: RegExp; correct: string }> = [
  { pattern: /\bpinmode\b/i, correct: 'pinMode' },
  { pattern: /\bdigitalwrite\b/i, correct: 'digitalWrite' },
  { pattern: /\bdigitalread\b/i, correct: 'digitalRead' },
  { pattern: /\banalogread\b/i, correct: 'analogRead' },
  { pattern: /\banalogwrite\b/i, correct: 'analogWrite' },
  { pattern: /\bdelay\b/i, correct: 'delay' },
  { pattern: /\bserial\b(?=\s*\.)/i, correct: 'Serial' },
  { pattern: /\boutput\b/i, correct: 'OUTPUT' },
  { pattern: /\binput\b/i, correct: 'INPUT' },
  { pattern: /\bhigh\b/i, correct: 'HIGH' },
  { pattern: /\blow\b/i, correct: 'LOW' },
];

/** Remove inline comments and string literals on a single line for structural analysis */
function stripLineCommentsAndStrings(line: string): {
  codeOnly: string;
  hasUnclosedDoubleQuote: boolean;
} {
  let out = '';
  let inDouble = false;
  let inSingle = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];

    if (!inDouble && !inSingle && ch === '/' && next === '/') {
      break;
    }
    if (!inSingle && ch === '"' && line[i - 1] !== '\\') {
      inDouble = !inDouble;
      out += ' ';
      continue;
    }
    if (!inDouble && ch === "'" && line[i - 1] !== '\\') {
      inSingle = !inSingle;
      out += ' ';
      continue;
    }
    if (!inDouble && !inSingle) {
      out += ch;
    } else {
      out += ' ';
    }
  }

  return { codeOnly: out, hasUnclosedDoubleQuote: inDouble };
}

/**
 * Static pre-check for common Arduino C++ beginner coding mistakes.
 * Returns line-numbered diagnostics (1-based line numbers) so the editor can highlight them.
 */
export function lintArduinoSketch(code: string): CodeDiagnosticError[] {
  const errors: CodeDiagnosticError[] = [];
  const lines = code.split('\n');
  const parenStack: number[] = [];
  const braceStack: number[] = [];
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    let rawLine = lines[i];

    // Handle multi-line /* ... */ block comments
    if (inBlockComment) {
      const endIdx = rawLine.indexOf('*/');
      if (endIdx === -1) continue;
      rawLine = rawLine.slice(endIdx + 2);
      inBlockComment = false;
    }
    while (rawLine.includes('/*')) {
      const startIdx = rawLine.indexOf('/*');
      const endIdx = rawLine.indexOf('*/', startIdx + 2);
      if (endIdx === -1) {
        rawLine = rawLine.slice(0, startIdx);
        inBlockComment = true;
        break;
      } else {
        rawLine = rawLine.slice(0, startIdx) + ' ' + rawLine.slice(endIdx + 2);
      }
    }

    const { codeOnly, hasUnclosedDoubleQuote } = stripLineCommentsAndStrings(rawLine);
    const trimmed = codeOnly.trim();
    if (!trimmed) continue;

    // 1. Unclosed string quote
    if (hasUnclosedDoubleQuote) {
      errors.push({
        line: lineNum,
        message: '문자열 따옴표(")가 닫히지 않았습니다.',
      });
    }

    // 2. Skip preprocessor directives for semicolon/brace rules
    if (trimmed.startsWith('#')) continue;

    // 3. Track parentheses & braces
    for (const ch of codeOnly) {
      if (ch === '(') parenStack.push(lineNum);
      else if (ch === ')') {
        if (parenStack.length === 0) {
          errors.push({
            line: lineNum,
            message: "닫는 소괄호 ')'가 여분으로 있습니다.",
          });
        } else {
          parenStack.pop();
        }
      } else if (ch === '{') braceStack.push(lineNum);
      else if (ch === '}') {
        if (braceStack.length === 0) {
          errors.push({
            line: lineNum,
            message: "닫는 중괄호 '}'가 여분으로 있습니다.",
          });
        } else {
          braceStack.pop();
        }
      }
    }

    // 4. Case/spelling typos for common Arduino built-ins
    for (const typo of COMMON_TYPOS) {
      const match = codeOnly.match(typo.pattern);
      if (match && match[0] !== typo.correct) {
        errors.push({
          line: lineNum,
          message: `대소문자/철자 오류: '${match[0]}' → '${typo.correct}'로 수정해 주세요.`,
        });
      }
    }

    // 4b. Unfilled blank placeholders (e.g. `const int GREEN =   ;` or `digitalWrite(   ,   );`)
    if (/=\s*;/.test(codeOnly)) {
      errors.push({
        line: lineNum,
        message: '등호(=) 뒤 빈칸에 값(예: 핀 번호 12)을 채워 주세요.',
      });
    }
    if (/\(\s*,|,\s*\)|,\s*,/.test(codeOnly)) {
      errors.push({
        line: lineNum,
        message: '함수 괄호 안의 빈칸을 채워 주세요. (예: GREEN, HIGH)',
      });
    }

    // 5. Missing semicolon check on complete statements
    const endsWithBlockOrSemi = /[;{},:]$/.test(trimmed);
    const isControlHeader = /^(?:if|else\s+if|else|for|while|switch|case|default)\b/.test(trimmed);
    const isFuncHeader = /^(?:void|int|long|float|double|bool|boolean|String)\s+[A-Za-z_]\w*\s*\([^)]*\)$/.test(
      trimmed
    );
    if (!endsWithBlockOrSemi && !isControlHeader && !isFuncHeader) {
      // Check if next non-empty line starts with '{' or binary continuation
      let nextTrimmed = '';
      for (let j = i + 1; j < lines.length; j++) {
        const nt = stripLineCommentsAndStrings(lines[j]).codeOnly.trim();
        if (nt) {
          nextTrimmed = nt;
          break;
        }
      }
      const continuesNextLine =
        nextTrimmed.startsWith('{') ||
        /^[+\-*/&|?.]/.test(nextTrimmed) ||
        /[+\-*/=&|(,]$/.test(trimmed);

      if (!continuesNextLine) {
        errors.push({
          line: lineNum,
          message: '문장 끝에 세미콜론(;)이 빠졌습니다.',
        });
      }
    }
  }

  // Unclosed parentheses/braces remaining at EOF
  if (parenStack.length > 0) {
    errors.push({
      line: parenStack[parenStack.length - 1],
      message: "열린 소괄호 '('가 닫히지 않았습니다.",
    });
  }
  if (braceStack.length > 0) {
    errors.push({
      line: braceStack[braceStack.length - 1],
      message: "열린 중괄호 '{'가 닫히지 않았습니다.",
    });
  }

  // Deduplicate by (line, message)
  const seen = new Set<string>();
  return errors.filter((e) => {
    const key = `${e.line}:${e.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Find the first 1-based line number where an identifier appears in active (non-comment) code */
export function findIdentifierLine(code: string, identifier: string): number {
  const lines = code.split('\n');
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`);
  for (let i = 0; i < lines.length; i++) {
    const { codeOnly } = stripLineCommentsAndStrings(lines[i]);
    if (re.test(codeOnly)) return i + 1;
  }
  return 1;
}

/** Convert a runtime JS error (e.g. ReferenceError: YELLOW is not defined) into a line-numbered diagnostic */
export function diagnoseRuntimeError(code: string, err: unknown): CodeDiagnosticError {
  const msg = err instanceof Error ? err.message : String(err);

  const undefMatch = msg.match(/([A-Za-z_]\w*)\s+is not defined/);
  if (undefMatch) {
    const ident = undefMatch[1];
    const line = findIdentifierLine(code, ident);
    return {
      line,
      message: `'${ident}'가 선언되지 않았습니다. 위쪽에 'const int ${ident} = 핀번호;'처럼 먼저 선언하거나 오타를 확인해 주세요.`,
    };
  }

  const notFuncMatch = msg.match(/([A-Za-z_]\w*)\s+is not a function/);
  if (notFuncMatch) {
    const ident = notFuncMatch[1];
    const line = findIdentifierLine(code, ident);
    return {
      line,
      message: `'${ident}'는 올바른 함수가 아닙니다. 함수 이름 철자를 확인해 주세요.`,
    };
  }

  return {
    line: 1,
    message: `실행 오류: ${msg}`,
  };
}

/**
 * Transpiles an Arduino C++ sketch into async executable JS functions (`setup` & `loop`).
 */
export function compileArduinoSketch(code: string, api: ArduinoRuntimeAPI): CompiledSketch {
  // Run static line-by-line Arduino check first so syntax mistakes get exact line numbers
  const lintErrors = lintArduinoSketch(code);
  if (lintErrors.length > 0) {
    const first = lintErrors[0];
    throw new ArduinoSketchError(
      `${first.line}번 줄: ${first.message}` +
        (lintErrors.length > 1 ? ` (외 ${lintErrors.length - 1}건)` : ''),
      lintErrors
    );
  }

  let src = code;

  // Strip #include lines (preserve line count)
  src = src.replace(/^\s*#include\s+[<"][^>"]+[>"].*$/gm, '');

  // Convert #define NAME VALUE -> const NAME = VALUE;
  src = src.replace(/^\s*#define\s+([A-Za-z_]\w*)\s+([^\r\n]+)/gm, 'const $1 = $2;');

  // Remove LiquidCrystal_I2C lcd(...); declarations (we inject `lcd`)
  src = src.replace(/^\s*LiquidCrystal_I2C\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*;/gm, '');

  // Convert function definitions to async functions so delay() can be awaited anywhere
  const userFunctionNames: string[] = [];
  src = src.replace(
    /\b(?:void|int|long|float|double|bool|boolean|String)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g,
    (_, fnName, params) => {
      if (fnName !== 'setup' && fnName !== 'loop') {
        userFunctionNames.push(fnName);
      }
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

  // Inject `await` before user-defined async helper calls (e.g. pumpOn(), pumpOff())
  for (const fnName of userFunctionNames) {
    const callPattern = new RegExp(`(?<!async\\s+function\\s+)(?<!await\\s+)\\b${fnName}\\s*\\(`, 'g');
    src = src.replace(callPattern, `await ${fnName}(`);
  }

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

  const wrapperCode = `"use strict";\n${src}\nreturn {\n  setup: typeof setup === 'function' ? setup : async function() {},\n  loop: typeof loop === 'function' ? loop : async function() {}\n};`;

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
    const diag = diagnoseRuntimeError(code, err);
    throw new ArduinoSketchError(`아두이노 코드 문법 오류 (${diag.line}번 줄): ${diag.message}`, [diag]);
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
