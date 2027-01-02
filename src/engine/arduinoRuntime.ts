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

const ARDUINO_BUILTIN_FUNCTIONS = [
  'pinMode',
  'digitalWrite',
  'analogWrite',
  'digitalRead',
  'analogRead',
  'delay',
  'delayMicroseconds',
  'millis',
  'micros',
  'map',
  'constrain',
  'abs',
  'min',
  'max',
  'pow',
  'sqrt',
  'sin',
  'cos',
  'tan',
  'random',
  'randomSeed',
  'tone',
  'noTone',
  'pulseIn',
  'shiftOut',
  'analogReference',
  'bitRead',
  'bitWrite',
  'bitSet',
  'bitClear',
  'lowByte',
  'highByte',
  'sq',
  'radians',
  'degrees',
  'setup',
  'loop',
];

const ARDUINO_ALLOWED_CALL_IDENTIFIERS = new Set<string>([
  ...ARDUINO_BUILTIN_FUNCTIONS,
  'int',
  'long',
  'float',
  'double',
  'byte',
  'char',
  'bool',
  'boolean',
  'unsigned',
  'String',
  'LiquidCrystal_I2C',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'return',
  'sizeof',
]);

const SERIAL_ALLOWED_METHODS = [
  'begin',
  'print',
  'println',
  'available',
  'read',
  'write',
];

const LCD_ALLOWED_METHODS = [
  'init',
  'begin',
  'backlight',
  'noBacklight',
  'clear',
  'setCursor',
  'print',
];

const COMMON_TYPO_LOWER_SET = new Set<string>([
  'pinmode',
  'digitalwrite',
  'digitalread',
  'analogread',
  'analogwrite',
  'delay',
]);

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function findClosestSuggestion(
  token: string,
  candidates: Iterable<string>,
  maxDist = 2
): string | null {
  const tokenLower = token.toLowerCase();
  let bestCandidate: string | null = null;
  let bestLowerDist = maxDist + 1;
  let bestPrefixBonus = false;
  let bestExactDist = Infinity;

  for (const cand of candidates) {
    const candLower = cand.toLowerCase();
    const lowerDist = levenshteinDistance(tokenLower, candLower);
    if (lowerDist <= maxDist) {
      const exactDist = levenshteinDistance(token, cand);
      const prefixBonus = candLower.startsWith(tokenLower);
      const isBetter =
        lowerDist < bestLowerDist ||
        (lowerDist === bestLowerDist && prefixBonus && !bestPrefixBonus) ||
        (lowerDist === bestLowerDist && prefixBonus === bestPrefixBonus && exactDist < bestExactDist);
      if (isBetter) {
        bestLowerDist = lowerDist;
        bestPrefixBonus = prefixBonus;
        bestExactDist = exactDist;
        bestCandidate = cand;
      }
    }
  }
  return bestCandidate;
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

  interface CleanedLine {
    lineNum: number;
    codeOnly: string;
    trimmed: string;
    hasUnclosedDoubleQuote: boolean;
  }

  const cleanedLines: CleanedLine[] = [];
  const userDefinedFunctions = new Set<string>();
  const definedMacros = new Set<string>();
  const objectConstructors = new Set<string>();

  // Pass 1: Strip comments & strings per line, and collect user functions / #define / constructors
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    let rawLine = lines[i];

    // Handle multi-line /* ... */ block comments
    if (inBlockComment) {
      const endIdx = rawLine.indexOf('*/');
      if (endIdx === -1) {
        cleanedLines.push({ lineNum, codeOnly: '', trimmed: '', hasUnclosedDoubleQuote: false });
        continue;
      }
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
    cleanedLines.push({ lineNum, codeOnly, trimmed, hasUnclosedDoubleQuote });

    if (!trimmed) continue;

    // Collect #define macro names
    const defineMatch = trimmed.match(/^#\s*define\s+([A-Za-z_]\w*)\b/);
    if (defineMatch) {
      definedMacros.add(defineMatch[1]);
      continue;
    }

    // Collect user-defined function names (e.g., `void pumpOn()`, `int calc(int x)`)
    for (const fm of codeOnly.matchAll(
      /\b(?:void|(?:unsigned\s+)?(?:int|long|float|double|bool|boolean|byte|char)|String)\s+([A-Za-z_]\w*)\s*\(/g
    )) {
      userDefinedFunctions.add(fm[1]);
    }

    // Collect object constructor declarations (e.g., `LiquidCrystal_I2C lcd(0x27, 16, 2);`)
    for (const cm of codeOnly.matchAll(/\bLiquidCrystal_I2C\s+([A-Za-z_]\w*)\s*\(/g)) {
      objectConstructors.add(cm[1]);
    }
  }

  // Empty sketch check (after stripping all comments and whitespace)
  const hasAnyEffectiveCode = cleanedLines.some((l) => l.trimmed.length > 0);
  if (!hasAnyEffectiveCode) {
    return [
      {
        line: 1,
        message: '실행할 코드가 비어 있습니다. 아두이노 코드를 작성하거나 [예제 복원]을 눌러 주세요.',
      },
    ];
  }

  const recommendableFunctions = [
    ...ARDUINO_BUILTIN_FUNCTIONS,
    ...userDefinedFunctions,
    ...definedMacros,
  ];
  const serialMethodSet = new Set(SERIAL_ALLOWED_METHODS);
  const lcdMethodSet = new Set(LCD_ALLOWED_METHODS);

  // Pass 2: Line-by-line syntax & symbol checks
  for (let i = 0; i < cleanedLines.length; i++) {
    const { lineNum, codeOnly, trimmed, hasUnclosedDoubleQuote } = cleanedLines[i];
    if (!trimmed) continue;

    // 1. Unclosed string quote
    if (hasUnclosedDoubleQuote) {
      errors.push({
        line: lineNum,
        message: '문자열 따옴표(")가 닫히지 않았습니다.',
      });
    }

    // 2. Skip preprocessor directives for semicolon/brace/call rules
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
    const reportedTypoLower = new Set<string>();
    for (const typo of COMMON_TYPOS) {
      const match = codeOnly.match(typo.pattern);
      if (match && match[0] !== typo.correct) {
        reportedTypoLower.add(match[0].toLowerCase());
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
        message: '함수 괄호 안의 빈칸을 채워 주세요. (예: GREEN, HIGH 또는 LOW)',
      });
    }

    // 4c. Unknown standalone function calls with Levenshtein (<= 2) suggestions
    for (const callMatch of codeOnly.matchAll(/(?<![.\w])([A-Za-z_]\w*)\s*\(/g)) {
      const fnName = callMatch[1];
      const matchIdx = callMatch.index ?? 0;
      // Guard against spaced member calls like `Serial . println(`
      if (codeOnly.slice(0, matchIdx).trimEnd().endsWith('.')) continue;

      if (
        ARDUINO_ALLOWED_CALL_IDENTIFIERS.has(fnName) ||
        userDefinedFunctions.has(fnName) ||
        definedMacros.has(fnName) ||
        objectConstructors.has(fnName)
      ) {
        continue;
      }
      // Avoid duplicating diagnostics already reported by COMMON_TYPOS
      if (
        COMMON_TYPO_LOWER_SET.has(fnName.toLowerCase()) &&
        reportedTypoLower.has(fnName.toLowerCase())
      ) {
        continue;
      }

      const suggestion = findClosestSuggestion(fnName, recommendableFunctions, 2);
      if (suggestion) {
        errors.push({
          line: lineNum,
          message: `'${fnName}'는 알 수 없는 함수입니다. '${suggestion}'의 오타인지 확인해 주세요.`,
        });
      } else {
        errors.push({
          line: lineNum,
          message: `'${fnName}'는 알 수 없는 함수입니다. 함수 이름 철자나 선언 여부를 확인해 주세요.`,
        });
      }
    }

    // 4d. Serial.<method> typo check
    for (const sm of codeOnly.matchAll(/\bSerial\s*\.\s*([A-Za-z_]\w*)\s*\(/g)) {
      const method = sm[1];
      if (!serialMethodSet.has(method)) {
        const suggestion = findClosestSuggestion(method, SERIAL_ALLOWED_METHODS, 2);
        if (suggestion) {
          errors.push({
            line: lineNum,
            message: `'Serial.${method}'는 알 수 없는 메서드입니다. 'Serial.${suggestion}'의 오타인지 확인해 주세요.`,
          });
        } else {
          errors.push({
            line: lineNum,
            message: `'Serial.${method}'는 지원하지 않는 Serial 메서드입니다. (begin, print, println 등을 사용해 주세요.)`,
          });
        }
      }
    }

    // 4e. lcd.<method> typo check
    for (const lm of codeOnly.matchAll(/\blcd\s*\.\s*([A-Za-z_]\w*)\s*\(/g)) {
      const method = lm[1];
      if (!lcdMethodSet.has(method)) {
        const suggestion = findClosestSuggestion(method, LCD_ALLOWED_METHODS, 2);
        if (suggestion) {
          errors.push({
            line: lineNum,
            message: `'lcd.${method}'는 알 수 없는 메서드입니다. 'lcd.${suggestion}'의 오타인지 확인해 주세요.`,
          });
        } else {
          errors.push({
            line: lineNum,
            message: `'lcd.${method}'는 지원하지 않는 LCD 메서드입니다. (init, begin, clear, setCursor, print 등을 사용해 주세요.)`,
          });
        }
      }
    }

    // 5. Missing semicolon check on complete statements
    const endsWithBlockOrSemi = /[;{},:]$/.test(trimmed);
    const isControlHeader = /^(?:if|else\s+if|else|for|while|switch|case|default)\b/.test(trimmed);
    const isFuncHeader = /^(?:void|(?:unsigned\s+)?(?:int|long|float|double|bool|boolean|byte|char)|String)\s+[A-Za-z_]\w*\s*\([^)]*\)$/.test(
      trimmed
    );
    if (!endsWithBlockOrSemi && !isControlHeader && !isFuncHeader) {
      // Check if next non-empty line starts with '{' or binary continuation
      let nextTrimmed = '';
      for (let j = i + 1; j < cleanedLines.length; j++) {
        const nt = cleanedLines[j].trimmed;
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

  // 6. Required setup() and loop() definitions check
  const fullCleaned = cleanedLines.map((l) => l.codeOnly).join('\n');
  if (!/\bvoid\s+setup\s*\(\s*(?:void\s*)?\)\s*\{/.test(fullCleaned)) {
    errors.push({
      line: 1,
      message: "'void setup()' 함수가 정의되지 않았습니다. 아두이노 코드에는 'void setup() { ... }'가 필요합니다.",
    });
  }
  if (!/\bvoid\s+loop\s*\(\s*(?:void\s*)?\)\s*\{/.test(fullCleaned)) {
    errors.push({
      line: 1,
      message: "'void loop()' 함수가 정의되지 않았습니다. 아두이노 코드에는 'void loop() { ... }'가 필요합니다.",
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

const FORBIDDEN_JS_IDENTIFIERS = [
  'window',
  'document',
  'globalThis',
  'self',
  'top',
  'parent',
  'frames',
  'opener',
  'location',
  'navigator',
  'history',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'Worker',
  'SharedWorker',
  'ServiceWorker',
  'Function',
  'eval',
  'importScripts',
  'Proxy',
  'Reflect',
  'constructor',
  '__proto__',
  'prototype',
  'Object',
  'WebAssembly',
  'alert',
  'confirm',
  'prompt',
  'postMessage',
  'setTimeout',
  'setInterval',
  'import',
  'require',
  'process',
  'this',
];

const FORBIDDEN_ID_REGEX = new RegExp(`\\b(${FORBIDDEN_JS_IDENTIFIERS.join('|')})\\b`);

/**
 * Blocks browser/JS globals, prototype escapes, and JS-only syntax bypasses
 * before transpiling sketch code with `new Function`.
 */
function checkArduinoSecurity(code: string): CodeDiagnosticError[] {
  const diagnostics: CodeDiagnosticError[] = [];
  const lines = code.split('\n');
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    let rawLine = lines[i];

    if (inBlockComment) {
      const endIdx = rawLine.indexOf('*/');
      if (endIdx === -1) continue;
      rawLine = rawLine.slice(endIdx + 2);
      inBlockComment = false;
    }

    // Strip block & line comments while keeping string quote delimiters intact
    let noComments = '';
    let inDouble = false;
    let inSingle = false;
    let codeNoStrings = '';

    for (let j = 0; j < rawLine.length; j++) {
      const ch = rawLine[j];
      const next = rawLine[j + 1];

      if (!inDouble && !inSingle && ch === '/' && next === '*') {
        const endIdx = rawLine.indexOf('*/', j + 2);
        if (endIdx === -1) {
          inBlockComment = true;
          break;
        }
        j = endIdx + 1;
        noComments += ' ';
        codeNoStrings += ' ';
        continue;
      }
      if (!inDouble && !inSingle && ch === '/' && next === '/') {
        break;
      }

      noComments += ch;

      if (!inSingle && ch === '"' && rawLine[j - 1] !== '\\') {
        inDouble = !inDouble;
        codeNoStrings += ' ';
        continue;
      }
      if (!inDouble && ch === "'" && rawLine[j - 1] !== '\\') {
        inSingle = !inSingle;
        codeNoStrings += ' ';
        continue;
      }
      codeNoStrings += inDouble || inSingle ? ' ' : ch;
    }

    if (!noComments.trim()) continue;

    // Skip preprocessor directives (e.g. #include) for identifier checks
    if (codeNoStrings.trim().startsWith('#')) continue;

    const idMatch = codeNoStrings.match(FORBIDDEN_ID_REGEX);
    if (idMatch) {
      diagnostics.push({
        line: lineNum,
        message: `보안상 아두이노 코드에서 사용할 수 없는 표현('${idMatch[1]}')이 포함되어 있습니다.`,
      });
      continue;
    }

    if (codeNoStrings.includes('`')) {
      diagnostics.push({
        line: lineNum,
        message: "보안상 아두이노 코드에서 사용할 수 없는 표현('`')이 포함되어 있습니다.",
      });
      continue;
    }

    if (codeNoStrings.includes('=>')) {
      diagnostics.push({
        line: lineNum,
        message: "보안상 아두이노 코드에서 사용할 수 없는 표현('=>')이 포함되어 있습니다.",
      });
      continue;
    }

    if (/\[\s*['"]/.test(noComments)) {
      diagnostics.push({
        line: lineNum,
        message: '보안상 아두이노 코드에서 문자열 키 대괄호 접근을 사용할 수 없습니다.',
      });
    }
  }

  return diagnostics;
}

/**
 * Inserts `__guard();` at the start of every `while`, `for`, and `do` block
 * (skipping comments and string literals) so tight infinite loops cannot freeze the tab.
 */
function injectLoopGuards(src: string): string {
  const isWordChar = (ch: string | undefined) => Boolean(ch && /[A-Za-z0-9_$]/.test(ch));

  const skipWsAndComments = (idx: number): number => {
    let i = idx;
    while (i < src.length) {
      const ch = src[i];
      const next = src[i + 1];
      if (/\s/.test(ch)) {
        i++;
      } else if (ch === '/' && next === '/') {
        i += 2;
        while (i < src.length && src[i] !== '\n') i++;
      } else if (ch === '/' && next === '*') {
        i += 2;
        while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i += 2;
      } else {
        break;
      }
    }
    return i;
  };

  const skipBalancedParens = (openIdx: number): number => {
    let depth = 0;
    let i = openIdx;
    while (i < src.length) {
      const ch = src[i];
      const next = src[i + 1];
      if (ch === '/' && next === '/') {
        i += 2;
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i++;
        while (i < src.length) {
          if (src[i] === '\\') {
            i += 2;
            continue;
          }
          if (src[i] === quote) {
            i++;
            break;
          }
          i++;
        }
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) return i + 1;
      }
      i++;
    }
    return -1;
  };

  const insertPositions: number[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    if (
      (src.startsWith('while', i) && !isWordChar(src[i - 1]) && !isWordChar(src[i + 5])) ||
      (src.startsWith('for', i) && !isWordChar(src[i - 1]) && !isWordChar(src[i + 3]))
    ) {
      const kwLen = src.startsWith('while', i) ? 5 : 3;
      const parenIdx = skipWsAndComments(i + kwLen);
      if (src[parenIdx] === '(') {
        const afterParen = skipBalancedParens(parenIdx);
        if (afterParen !== -1) {
          const braceIdx = skipWsAndComments(afterParen);
          if (src[braceIdx] === '{') {
            insertPositions.push(braceIdx + 1);
          }
          i = afterParen;
          continue;
        }
      }
      i += kwLen;
      continue;
    }

    if (src.startsWith('do', i) && !isWordChar(src[i - 1]) && !isWordChar(src[i + 2])) {
      const braceIdx = skipWsAndComments(i + 2);
      if (src[braceIdx] === '{') {
        insertPositions.push(braceIdx + 1);
      }
      i += 2;
      continue;
    }

    i++;
  }

  if (insertPositions.length === 0) return src;
  let out = src;
  for (let k = insertPositions.length - 1; k >= 0; k--) {
    const pos = insertPositions[k];
    out = out.slice(0, pos) + ' __guard();' + out.slice(pos);
  }
  return out;
}

/**
 * Transpiles an Arduino C++ sketch into async executable JS functions (`setup` & `loop`).
 */
export function compileArduinoSketch(code: string, api: ArduinoRuntimeAPI): CompiledSketch {
  // Block unsafe JS globals/escape patterns before linting or executing
  const securityErrors = checkArduinoSecurity(code);
  if (securityErrors.length > 0) {
    const first = securityErrors[0];
    throw new ArduinoSketchError(
      `${first.line}번 줄: ${first.message}` +
        (securityErrors.length > 1 ? ` (외 ${securityErrors.length - 1}건)` : ''),
      securityErrors
    );
  }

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

  // Guard every while/for/do loop against infinite loops without delay()
  src = injectLoopGuards(src);

  let loopOps = 0;
  const resetLoopOps = () => {
    loopOps = 0;
  };
  const guardLoopOp = () => {
    if (++loopOps > 100000) {
      throw new Error(
        '무한 반복이 감지되어 실행을 중단했습니다. 반복문 안에 delay()를 넣어 주세요.'
      );
    }
  };
  const safeDelay = async (ms: number) => {
    loopOps = 0;
    await api.delay(ms);
  };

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

  const wrapperCode = `"use strict";\n${src}\nif (typeof setup !== 'function') {\n  throw new Error("'void setup()' 함수가 정의되지 않았습니다.");\n}\nif (typeof loop !== 'function') {\n  throw new Error("'void loop()' 함수가 정의되지 않았습니다.");\n}\nreturn {\n  setup,\n  loop\n};`;

  try {
    // Shadow browser globals as `undefined` (do not include `eval` or `arguments` in strict mode)
    const factory = new Function(
      'window',
      'document',
      'globalThis',
      'self',
      'top',
      'parent',
      'location',
      'navigator',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      'localStorage',
      'sessionStorage',
      'Function',
      'setTimeout',
      'setInterval',
      'alert',
      'confirm',
      'prompt',
      '__guard',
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
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      guardLoopOp,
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
      safeDelay,
      map,
      constrain,
      Serial,
      lcd
    );

    return {
      runSetup: () => {
        resetLoopOps();
        return Promise.resolve(sketch.setup());
      },
      runLoop: () => {
        resetLoopOps();
        return Promise.resolve(sketch.loop());
      },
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
