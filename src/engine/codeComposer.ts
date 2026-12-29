import { CropResearch, Lesson, StepCompletionStatus, StepRecord, ValidationResult } from '../types/circuit';
import { lintArduinoSketch } from './arduinoRuntime';

/** Update ONLY the top comment header of mod07 code with the student's crop research */
export function applyProjectCommentHeader(baseCode: string, research: CropResearch): string {
  const cleanName = research.cropName.trim() || '(미입력)';
  const cleanSource = research.cropSource.trim() || '(미입력)';
  const cleanMin = research.moistureMin.trim() || '(미입력)';
  const cleanMax = research.moistureMax.trim() || '(미입력)';
  const header = [
    '// [개인 프로젝트 조사 기록]',
    `// 작물: ${cleanName} | 출처: ${cleanSource}`,
    `// 적정 수분 기준: ${cleanMin}% ~ ${cleanMax}%`,
  ].join('\n');

  const headerRegex =
    /^\/\/ \[개인 프로젝트 조사 기록\]\n\/\/ 작물:[^\n]*\n\/\/ 적정 수분 기준:[^\n]*/;
  if (headerRegex.test(baseCode)) {
    return baseCode.replace(headerRegex, header);
  }
  return `${header}\n// --------------------------------------------------\n${baseCode}`;
}

const MISSION_IDS = new Set(['mod03-2-green-led', 'mod03-3-yellow-led']);

/** Modules whose circuit validation & code changes are persisted to DB automatically */
const SAVE_TARGET_IDS = new Set([
  'mod03-2-green-led',
  'mod03-3-yellow-led',
  'mod05-2-dry-alert',
  'mod07-my-crop-project',
]);

export function isSaveTargetLessonId(lessonId: string): boolean {
  return SAVE_TARGET_IDS.has(lessonId);
}

export function isSaveTargetLesson(lesson: Pick<Lesson, 'id' | 'moduleType'>): boolean {
  return isSaveTargetLessonId(lesson.id) || lesson.moduleType === 'project';
}

/** Summarize added/removed/modified non-empty lines compared to the step starter code */
export function summarizeCodeDiff(
  starterCode: string,
  currentCode: string
): { changedCount: number; summary: string } {
  const norm = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

  const before = norm(starterCode);
  const after = norm(currentCode);
  if (before.join('\n') === after.join('\n')) {
    return { changedCount: 0, summary: '코드 변경 없음' };
  }

  const beforeCounts = new Map<string, number>();
  for (const line of before) {
    beforeCounts.set(line, (beforeCounts.get(line) || 0) + 1);
  }
  const afterCounts = new Map<string, number>();
  for (const line of after) {
    afterCounts.set(line, (afterCounts.get(line) || 0) + 1);
  }

  const added: string[] = [];
  const tempBefore = new Map(beforeCounts);
  for (const line of after) {
    const cnt = tempBefore.get(line) || 0;
    if (cnt > 0) tempBefore.set(line, cnt - 1);
    else added.push(line);
  }

  const removed: string[] = [];
  const tempAfter = new Map(afterCounts);
  for (const line of before) {
    const cnt = tempAfter.get(line) || 0;
    if (cnt > 0) tempAfter.set(line, cnt - 1);
    else removed.push(line);
  }

  const parts: string[] = [];
  const maxItems = 6;
  for (const line of added.slice(0, maxItems)) {
    parts.push(`+ ${line.slice(0, 70)}`);
  }
  if (added.length > maxItems) {
    parts.push(`+ ... 외 ${added.length - maxItems}줄`);
  }
  for (const line of removed.slice(0, 4)) {
    parts.push(`- ${line.slice(0, 70)}`);
  }
  if (removed.length > 4) {
    parts.push(`- ... 외 ${removed.length - 4}줄`);
  }

  return {
    changedCount: added.length + removed.length,
    summary: parts.length > 0 ? parts.join(' | ') : '코드 순서/공백 변경',
  };
}

/** Pin/config identifiers managed by required (non-mission) modules */
const CORE_IDENTIFIERS = new Set([
  'LED',
  'SOIL',
  'BUZZER',
  'A_IA',
  'A_IB',
  'DRY',
  'WET',
  'LIMIT',
  'WATER_TIME',
  'WAIT_TIME',
]);

export function isMissionLessonId(lessonId: string): boolean {
  return MISSION_IDS.has(lessonId);
}

/** Remove C/C++ line comments and block comments so commented-out hints do not count as active code */
function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

/** Remove comments and string/char literals for delimiter safety checks */
function stripCommentsAndStrings(code: string): string {
  let out = '';
  let i = 0;
  let inLineComment = false;
  let inBlockComment = false;
  let inDouble = false;
  let inSingle = false;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        out += '\n';
      }
      i++;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
        continue;
      }
      if (ch === '\n') out += '\n';
      i++;
      continue;
    }
    if (inDouble) {
      if (ch === '\\' && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      else if (ch === '\n') out += '\n';
      i++;
      continue;
    }
    if (inSingle) {
      if (ch === '\\' && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      else if (ch === '\n') out += '\n';
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/** Checks that `{`/`}` and `(`/`)` delimiters stay balanced throughout the code */
export function hasBalancedDelimiters(code: string): boolean {
  const clean = stripCommentsAndStrings(code);
  let braceDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      braceDepth--;
      if (braceDepth < 0) return false;
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') {
      parenDepth--;
      if (parenDepth < 0) return false;
    }
  }
  return braceDepth === 0 && parenDepth === 0;
}

/** Ensures a single line can safely be re-emitted as `// [고쳐 보세요] ...` without brace/paren risks */
function isSafeSingleLineForFixComment(rawLine: string): boolean {
  if (/[\r\n]/.test(rawLine)) return false;
  const clean = stripCommentsAndStrings(rawLine);
  if (clean.includes('{') || clean.includes('}')) return false;
  let parenDepth = 0;
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === '(') parenDepth++;
    else if (clean[i] === ')') {
      parenDepth--;
      if (parenDepth < 0) return false;
    }
  }
  return parenDepth === 0;
}

function getFunctionLineRange(code: string, fnName: string): { startLine: number; endLine: number } | null {
  const re = new RegExp(`\\bvoid\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(code);
  if (!m) return null;
  let depth = 1;
  let i = m.index + m[0].length;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  if (depth !== 0) return null;
  const startLine = code.slice(0, m.index).split('\n').length;
  const endLine = code.slice(0, i).split('\n').length;
  return { startLine, endLine };
}

interface FixCommentBuckets {
  decl: string[];
  setup: string[];
  loop: string[];
}

function extractFixComments(prevCode: string, prevStarterCode?: string): FixCommentBuckets {
  const buckets: FixCommentBuckets = { decl: [], setup: [], loop: [] };
  if (!hasBalancedDelimiters(prevCode)) {
    return buckets;
  }

  const lines = prevCode.replace(/\r\n/g, '\n').split('\n');
  const starterCounts = new Map<string, number>();
  if (prevStarterCode) {
    for (const raw of prevStarterCode.replace(/\r\n/g, '\n').split('\n')) {
      const t = raw.trim();
      if (!t) continue;
      starterCounts.set(t, (starterCounts.get(t) || 0) + 1);
    }
  }

  const firstFnIdx = prevCode.search(/\b(?:void|int|long|float|double|bool|boolean|String)\s+[A-Za-z_]\w*\s*\(/);
  const firstFnLine = firstFnIdx >= 0 ? prevCode.slice(0, firstFnIdx).split('\n').length : lines.length + 1;
  const setupRange = getFunctionLineRange(prevCode, 'setup');
  const loopRange = getFunctionLineRange(prevCode, 'loop');

  const classifyBucket = (lineNum: number): 'decl' | 'setup' | 'loop' | null => {
    if (lineNum < firstFnLine) return 'decl';
    if (setupRange && lineNum >= setupRange.startLine && lineNum <= setupRange.endLine) return 'setup';
    if (loopRange && lineNum >= loopRange.startLine && lineNum <= loopRange.endLine) return 'loop';
    return null;
  };

  const seenDecl = new Set<string>();
  const seenSetup = new Set<string>();
  const seenLoop = new Set<string>();
  const addComment = (bucket: 'decl' | 'setup' | 'loop', commentLine: string) => {
    const set = bucket === 'decl' ? seenDecl : bucket === 'setup' ? seenSetup : seenLoop;
    if (set.has(commentLine)) return;
    set.add(commentLine);
    buckets[bucket].push(commentLine);
  };

  // Preserve already-generated `// [고쳐 보세요] ...` comments in place
  for (let idx = 0; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (!trimmed.startsWith('// [고쳐 보세요]')) continue;
    const bucket = classifyBucket(idx + 1);
    if (bucket && isSafeSingleLineForFixComment(trimmed.replace(/^\/\/ \[고쳐 보세요\]\s*/, ''))) {
      addComment(bucket, trimmed);
    }
  }

  // Convert newly introduced single-line syntax errors into `// [고쳐 보세요] 원래 줄`
  const diagnostics = lintArduinoSketch(prevCode);
  const errorLineNums = new Set(diagnostics.map((d) => d.line));
  const remainingStarter = new Map(starterCounts);

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Exclude lines that existed unchanged in the step starter code (e.g. skipped mission blanks)
    const cnt = remainingStarter.get(trimmed) || 0;
    if (cnt > 0) {
      remainingStarter.set(trimmed, cnt - 1);
      continue;
    }

    if (!errorLineNums.has(lineNum)) continue;
    if (trimmed.startsWith('//') || trimmed.startsWith('/*')) continue;
    if (/=\s*;/.test(stripComments(trimmed)) || /\(\s*,|,\s*\)/.test(stripComments(trimmed))) {
      continue;
    }
    if (!isSafeSingleLineForFixComment(rawLine)) continue;

    const bucket = classifyBucket(lineNum);
    if (!bucket) continue;
    addComment(bucket, `// [고쳐 보세요] ${trimmed}`);
  }

  return buckets;
}

function normalizeComparableLine(rawLine: string): { isCommentOnly: boolean; key: string } {
  const trimmed = rawLine.trim();
  if (!trimmed) return { isCommentOnly: true, key: '' };
  const codeOnly = stripComments(trimmed).trim();
  if (!codeOnly) {
    return { isCommentOnly: true, key: trimmed };
  }
  const normalized = codeOnly
    .replace(/\s+/g, ' ')
    .replace(/\s*([=(),;])\s*/g, '$1')
    .trim();
  return { isCommentOnly: false, key: normalized };
}

function isAutoProjectHeaderComment(trimmed: string): boolean {
  return (
    trimmed.startsWith('// [개인 프로젝트 조사 기록]') ||
    trimmed.startsWith('// 작물:') ||
    trimmed.startsWith('// 적정 수분 기준:')
  );
}

function detectUncarriedStudentCode(
  prevCode: string,
  prevStarterCode: string | undefined,
  nextCode: string
): boolean {
  if (!prevStarterCode) return false;

  const starterCounts = new Map<string, number>();
  for (const raw of prevStarterCode.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = raw.trim();
    if (!trimmed || isAutoProjectHeaderComment(trimmed)) continue;
    const norm = normalizeComparableLine(trimmed);
    if (!norm.key) continue;
    starterCounts.set(norm.key, (starterCounts.get(norm.key) || 0) + 1);
  }

  const nextExecutableSet = new Set<string>();
  for (const raw of nextCode.replace(/\r\n/g, '\n').split('\n')) {
    const norm = normalizeComparableLine(raw);
    if (!norm.isCommentOnly && norm.key) {
      nextExecutableSet.add(norm.key);
    }
  }

  for (const raw of prevCode.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = raw.trim();
    if (!trimmed || isAutoProjectHeaderComment(trimmed)) continue;
    if (trimmed.startsWith('// [고쳐 보세요]')) return true;

    const norm = normalizeComparableLine(trimmed);
    if (!norm.key) continue;

    // Subtract lines present in the starter code for this step
    const starterCnt = starterCounts.get(norm.key) || 0;
    if (starterCnt > 0) {
      starterCounts.set(norm.key, starterCnt - 1);
      continue;
    }

    // Ignore untouched unfilled mission blanks
    if (!norm.isCommentOnly && (/=;$/.test(norm.key) || /\(,\)/.test(norm.key))) {
      continue;
    }

    // Student-authored comment-only line or code line missing from nextCode's executable lines
    if (norm.isCommentOnly || !nextExecutableSet.has(norm.key)) {
      return true;
    }
  }

  return false;
}

/** Extract a numeric constant value from student code if modified (e.g., DRY, WET, LIMIT) */
function extractIntConst(code: string, name: string, fallback: number): number {
  const active = stripComments(code);
  const re = new RegExp(`\\b${name}\\s*=\\s*(\\d+)`);
  const m = active.match(re);
  if (m) {
    const val = parseInt(m[1], 10);
    if (!Number.isNaN(val)) return val;
  }
  return fallback;
}

/** Extract the body of a top-level function like `setup` or `loop` using brace matching */
function extractFunctionBody(code: string, fnName: string): string {
  const re = new RegExp(`\\bvoid\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(code);
  if (!m) return '';
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  return depth === 0 ? code.slice(start, i - 1) : '';
}

interface PreservedStudentAdditions {
  /** Extra top-level declarations written by the student (e.g. `const int YELLOW = 11;`, `const int GREEN = 12;`) */
  extraDecls: string[];
  /** Extra identifier names declared in extraDecls */
  declaredNames: Set<string>;
  /** Extra `pinMode(...)` lines written by the student in setup() */
  extraSetupLines: string[];
  /** Extra `digitalWrite(..., HIGH)` lines written by the student in loop() */
  extraHighLines: string[];
  /** Extra `digitalWrite(..., LOW)` lines written by the student in loop() */
  extraLowLines: string[];
  /** Identifiers that have active digitalWrite HIGH or LOW in loop() */
  activeOutputVars: Set<string>;
}

/**
 * Extract student-authored additions from the previous step's code so that whatever the student
 * actually wrote (even partial work like only `const int YELLOW = 11;`) is ALWAYS preserved
 * in subsequent steps, while unfilled blanks or skipped mission placeholders are omitted.
 */
function extractStudentAdditions(prevCode: string): PreservedStudentAdditions {
  const extraDecls: string[] = [];
  const declaredNames = new Set<string>();
  const extraSetupLines: string[] = [];
  const extraHighLines: string[] = [];
  const extraLowLines: string[] = [];
  const activeOutputVars = new Set<string>();

  // 1. Top-level declarations before first function definition
  const firstFnIdx = prevCode.search(/\b(?:void|int|long|float|double|bool|boolean|String)\s+[A-Za-z_]\w*\s*\(/);
  const topSection = firstFnIdx >= 0 ? prevCode.slice(0, firstFnIdx) : prevCode;

  for (const rawLine of topSection.split('\n')) {
    const codeOnly = stripComments(rawLine).trim();
    if (!codeOnly) continue;
    // Skip unfilled blanks like `const int GREEN =   ;`
    if (/=\s*;/.test(codeOnly)) continue;

    // Match `const int NAME = VAL;` or `int NAME = VAL;`
    const varMatch = codeOnly.match(
      /^(?:const\s+)?(?:unsigned\s+)?(?:int|byte|long|float|double|bool|boolean|char|String)\s+([A-Za-z_]\w*)\s*=\s*[^;]+;/
    );
    if (varMatch) {
      const name = varMatch[1];
      if (!CORE_IDENTIFIERS.has(name) && !declaredNames.has(name)) {
        declaredNames.add(name);
        extraDecls.push(rawLine.trim());
      }
      continue;
    }

    // Match `#define NAME VAL`
    const defMatch = codeOnly.match(/^#define\s+([A-Za-z_]\w*)\s+\S+/);
    if (defMatch) {
      const name = defMatch[1];
      if (!CORE_IDENTIFIERS.has(name) && !declaredNames.has(name)) {
        declaredNames.add(name);
        extraDecls.push(rawLine.trim());
      }
    }
  }

  // 2. setup() extra pinMode lines
  const setupBody = extractFunctionBody(prevCode, 'setup');
  const seenSetup = new Set<string>();
  for (const rawLine of setupBody.split('\n')) {
    const codeOnly = stripComments(rawLine).trim();
    if (!codeOnly) continue;
    const pmMatch = codeOnly.match(/^pinMode\s*\(\s*([A-Za-z_]\w*|\d+)\s*,\s*(OUTPUT|INPUT|INPUT_PULLUP)\s*\)\s*;/);
    if (!pmMatch) continue;
    const target = pmMatch[1];
    if (CORE_IDENTIFIERS.has(target)) continue;
    // Keep only if target is a numeric pin or was actually declared (avoids keeping orphaned `pinMode(GREEN, OUTPUT)` when mission 1 blank was skipped)
    if (!/^\d+$/.test(target) && !declaredNames.has(target)) continue;
    const normalized = `pinMode(${target}, ${pmMatch[2]});`;
    if (!seenSetup.has(normalized)) {
      seenSetup.add(normalized);
      extraSetupLines.push(normalized);
    }
  }

  // 3. loop() extra digitalWrite HIGH / LOW lines
  const loopBody = extractFunctionBody(prevCode, 'loop');
  const seenHigh = new Set<string>();
  const seenLow = new Set<string>();
  for (const rawLine of loopBody.split('\n')) {
    const codeOnly = stripComments(rawLine).trim();
    if (!codeOnly) continue;
    // Skip unfilled blanks like `digitalWrite(   ,   );`
    if (/\(\s*,|,\s*\)/.test(codeOnly)) continue;

    const dwMatch = codeOnly.match(
      /^digitalWrite\s*\(\s*([A-Za-z_]\w*|\d+)\s*,\s*(HIGH|LOW|1|0|true|false)\s*\)\s*;/
    );
    if (!dwMatch) continue;
    const target = dwMatch[1];
    const level = dwMatch[2];
    if (CORE_IDENTIFIERS.has(target)) continue;
    if (!/^\d+$/.test(target) && !declaredNames.has(target)) continue;

    activeOutputVars.add(target);
    if (level === 'HIGH' || level === '1' || level === 'true') {
      const stmt = `digitalWrite(${target}, HIGH);`;
      if (!seenHigh.has(stmt)) {
        seenHigh.add(stmt);
        extraHighLines.push(stmt);
      }
    } else {
      const stmt = `digitalWrite(${target}, LOW);`;
      if (!seenLow.has(stmt)) {
        seenLow.add(stmt);
        extraLowLines.push(stmt);
      }
    }
  }

  return {
    extraDecls,
    declaredNames,
    extraSetupLines,
    extraHighLines,
    extraLowLines,
    activeOutputVars,
  };
}

/** Check whether student properly coded a pin's OUTPUT setup + HIGH/LOW blink */
function checkLedBlinkCoded(code: string, pinNumber: number, preferredNames: string[]): {
  ok: boolean;
  missing: string[];
} {
  const active = stripComments(code);

  const pinNames = new Set<string>([String(pinNumber), ...preferredNames]);
  const declRe = new RegExp(
    `(?:const\\s+)?(?:int|byte|long)\\s+([A-Za-z_]\\w*)\\s*=\\s*${pinNumber}\\b`,
    'g'
  );
  let dm: RegExpExecArray | null;
  let hasPinDecl = false;
  while ((dm = declRe.exec(active)) !== null) {
    pinNames.add(dm[1]);
    hasPinDecl = true;
  }
  const defineRe = new RegExp(`#define\\s+([A-Za-z_]\\w*)\\s+${pinNumber}\\b`, 'g');
  while ((dm = defineRe.exec(active)) !== null) {
    pinNames.add(dm[1]);
    hasPinDecl = true;
  }

  const nameGroup = Array.from(pinNames)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

  const hasPinMode = new RegExp(`pinMode\\s*\\(\\s*(?:${nameGroup})\\s*,\\s*OUTPUT\\s*\\)`).test(active);
  const hasHigh = new RegExp(`digitalWrite\\s*\\(\\s*(?:${nameGroup})\\s*,\\s*(?:HIGH|1|true)\\s*\\)`).test(active);
  const hasLow = new RegExp(`digitalWrite\\s*\\(\\s*(?:${nameGroup})\\s*,\\s*(?:LOW|0|false)\\s*\\)`).test(active);

  const missing: string[] = [];
  if (!hasPinDecl && !new RegExp(`digitalWrite\\s*\\(\\s*${pinNumber}\\s*,`).test(active)) {
    missing.push(`핀 선언(${pinNumber})`);
  }
  if (!hasPinMode) missing.push('pinMode(OUTPUT)');
  if (!hasHigh) missing.push('켜기(HIGH)');
  if (!hasLow) missing.push('끄기(LOW)');

  return { ok: missing.length === 0, missing };
}

/**
 * Evaluate and record a step's completion state (circuit validation + added/modified code)
 * so we can accurately judge whether each step/mission was properly completed.
 */
export function evaluateStepRecord(
  lesson: Lesson,
  validation: ValidationResult,
  code: string,
  starterCodeForStep: string
): StepRecord {
  const isMission = isMissionLessonId(lesson.id);
  const codeModified = code.trim() !== starterCodeForStep.trim();

  let codePassed = true;
  let codeNote = codeModified ? '코드 수정됨' : '기본 코드 유지';
  let circuitMissionPassed = validation.isValid && !validation.hasShortCircuit;

  if (lesson.id === 'mod03-2-green-led') {
    const check = checkLedBlinkCoded(code, 10, ['YELLOW', 'LED_YELLOW']);
    codePassed = check.ok;
    codeNote = check.ok
      ? '노란 LED(D10) 깜빡임 코드 완성'
      : `노란 LED 코드 미완성 (${check.missing.join(', ')})`;

    const yellowRules = validation.ruleStatuses.filter((r) => r.rule.id.startsWith('led-yellow'));
    circuitMissionPassed =
      !validation.hasShortCircuit &&
      yellowRules.length > 0 &&
      yellowRules.every((r) => r.passed);
  } else if (lesson.id === 'mod03-3-yellow-led') {
    const check = checkLedBlinkCoded(code, 9, ['BLUE', 'LED_BLUE']);
    codePassed = check.ok;
    codeNote = check.ok
      ? '파란 LED(D9) 깜빡임 코드 완성'
      : `파란 LED 코드 미완성 (${check.missing.join(', ')})`;

    const blueRules = validation.ruleStatuses.filter((r) => r.rule.id.startsWith('led-blue'));
    circuitMissionPassed =
      !validation.hasShortCircuit &&
      blueRules.length > 0 &&
      blueRules.every((r) => r.passed);
  } else {
    codePassed = true;
    codeNote = validation.isValid
      ? '회로 판별 통과'
      : validation.score > 0
      ? `회로 ${validation.score}% 연결`
      : '배선 미연결';
  }

  let status: StepCompletionStatus;
  if (isMission) {
    if (circuitMissionPassed && codePassed) {
      status = 'completed';
    } else if (circuitMissionPassed || codePassed || codeModified) {
      status = 'partial';
    } else {
      status = 'skipped';
    }
  } else {
    if (validation.isValid && !validation.hasShortCircuit) {
      status = 'completed';
    } else if (validation.score > 0 || codeModified) {
      status = 'partial';
    } else {
      status = 'skipped';
    }
  }

  return {
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    isMission,
    status,
    circuitScore: validation.score,
    passedRules: validation.passedRules,
    totalRules: validation.totalRules,
    hasShortCircuit: validation.hasShortCircuit,
    codeModified,
    codePassed,
    codeNote,
    codeSnapshot: code,
    recordedAt: Date.now(),
  };
}

/**
 * Compose cumulative Arduino code for the next lesson:
 * - Required (non-mission) modules always accumulate from previous required modules.
 * - Any valid declarations, pinMode(), and digitalWrite() lines actually authored by the student
 *   (including partial work such as declaring `const int YELLOW = 11;` without digitalWrite)
 *   are ALWAYS preserved in all subsequent steps.
 * - Skipped mission blanks are never injected.
 * - Preserves student-tuned calibration/project constants (DRY, WET, LIMIT, WATER_TIME, WAIT_TIME).
 */
export interface ComposeCodeResult {
  code: string;
  hasUncarriedCode: boolean;
}

function buildLessonTemplate(
  nextLesson: Lesson,
  prevCode: string,
  fixComments: FixCommentBuckets
): string {
  const added = extractStudentAdditions(prevCode);
  const fixDeclBlock =
    fixComments.decl.length > 0 ? `\n${fixComments.decl.join('\n')}` : '';
  const fixSetupBlock =
    fixComments.setup.length > 0
      ? `\n${fixComments.setup.map((l) => `  ${l}`).join('\n')}`
      : '';
  const fixLoopBlock =
    fixComments.loop.length > 0
      ? `\n${fixComments.loop.map((l) => `  ${l}`).join('\n')}`
      : '';

  const extraDeclsBlock =
    (added.extraDecls.length > 0 ? `\n${added.extraDecls.join('\n')}` : '') + fixDeclBlock;
  const extraSetupBlock =
    (added.extraSetupLines.length > 0
      ? `\n${added.extraSetupLines.map((l) => `  ${l}`).join('\n')}`
      : '') + fixSetupBlock;
  const extraHighBlock =
    added.extraHighLines.length > 0
      ? `\n${added.extraHighLines.map((l) => `  ${l}`).join('\n')}`
      : '';
  const extraLowBlock =
    added.extraLowLines.length > 0
      ? `\n${added.extraLowLines.map((l) => `  ${l}`).join('\n')}`
      : '';

  // For conditional alert/pump stages (05-2, 06, 07), only toggle extra LEDs if the student actually wrote digitalWrite for them
  const blueVar = added.activeOutputVars.has('BLUE')
    ? 'BLUE'
    : added.activeOutputVars.has('LED_BLUE')
    ? 'LED_BLUE'
    : null;
  const otherActiveOutputs = Array.from(added.activeOutputVars).filter(
    (v) => v !== 'BLUE' && v !== 'LED_BLUE'
  );
  const dryExtra =
    (blueVar ? `\n    digitalWrite(${blueVar}, LOW);` : '') +
    otherActiveOutputs.map((v) => `\n    digitalWrite(${v}, HIGH);`).join('');
  const wetExtra =
    (blueVar ? `\n    digitalWrite(${blueVar}, HIGH);` : '') +
    otherActiveOutputs.map((v) => `\n    digitalWrite(${v}, LOW);`).join('');

  const dryVal = extractIntConst(prevCode, 'DRY', 950);
  const wetVal = extractIntConst(prevCode, 'WET', 250);
  const limitVal = extractIntConst(
    prevCode,
    'LIMIT',
    nextLesson.id === 'mod07-my-crop-project' ? 35 : 30
  );
  const overLimitVal = extractIntConst(prevCode, 'OVER_LIMIT', 70);
  const waterTimeVal = extractIntConst(prevCode, 'WATER_TIME', 2000);
  const waitTimeVal = extractIntConst(prevCode, 'WAIT_TIME', 5000);

  // Filter out 3-LED identifiers already declared natively in modules 04~07 to prevent duplicate declarations
  const RESERVED_3LED_NAMES = new Set([
    'BLUE',
    'YELLOW',
    'RED',
    'LED_BLUE',
    'LED_YELLOW',
    'LED_RED',
    'OVER_LIMIT',
  ]);
  const isNot3LedLine = (line: string) => {
    const m = line.match(
      /(?:const\s+)?(?:unsigned\s+)?(?:int|byte|long|float|double|bool|boolean|char|String)\s+([A-Za-z_]\w*)\b|#define\s+([A-Za-z_]\w*)\b|pinMode\s*\(\s*([A-Za-z_]\w*)|digitalWrite\s*\(\s*([A-Za-z_]\w*)/
    );
    const name = m?.[1] || m?.[2] || m?.[3] || m?.[4];
    return !name || !RESERVED_3LED_NAMES.has(name);
  };
  const extra3Decls = added.extraDecls.filter(isNot3LedLine);
  const extra3Setup = added.extraSetupLines.filter(isNot3LedLine);
  const extra3High = added.extraHighLines.filter(isNot3LedLine);
  const extra3Low = added.extraLowLines.filter(isNot3LedLine);
  const extra3DeclsBlock =
    (extra3Decls.length > 0 ? `\n${extra3Decls.join('\n')}` : '') + fixDeclBlock;
  const extra3SetupBlock =
    (extra3Setup.length > 0 ? `\n${extra3Setup.map((l) => `  ${l}`).join('\n')}` : '') +
    fixSetupBlock;
  const extra3HighBlock =
    extra3High.length > 0 ? `\n${extra3High.map((l) => `  ${l}`).join('\n')}` : '';
  const extra3LowBlock =
    extra3Low.length > 0 ? `\n${extra3Low.map((l) => `  ${l}`).join('\n')}` : '';
  const otherNon3LedOutputs = Array.from(added.activeOutputVars).filter(
    (v) => !RESERVED_3LED_NAMES.has(v)
  );
  const dryExtra3 = otherNon3LedOutputs.map((v) => `\n    digitalWrite(${v}, HIGH);`).join('');
  const wetExtra3 = otherNon3LedOutputs.map((v) => `\n    digitalWrite(${v}, LOW);`).join('');
  void dryExtra;
  void wetExtra;

  switch (nextLesson.id) {
    case 'mod02-arduino-start':
      return nextLesson.exampleCode;

    case 'mod03-1-red-led':
      return `// [모듈 02 + 03-1] 시리얼 모니터 + 빨간 LED(D11) 깜빡이기
const int LED = 11;${extraDeclsBlock}

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);${extraSetupBlock}
  Serial.println("아두이노 준비 완료! 빨간 LED 테스트 시작");
}

void loop() {
  digitalWrite(LED, HIGH); // 빨간 LED 켜기${extraHighBlock}
  Serial.println("빨간 LED ON");
  delay(500);
  digitalWrite(LED, LOW);  // 빨간 LED 끄기${extraLowBlock}${fixLoopBlock}
  Serial.println("빨간 LED OFF");
  delay(500);
}`;

    case 'mod03-2-green-led':
      return `// [미션 1] 앞 단계 빨간 LED에 노란 LED(D10) 깜빡임 추가하기
const int LED = 11;    // [기존] 빨간 LED
const int YELLOW =   ; // ① 노란 LED 핀 번호 (10)를 빈칸에 채워 보세요!

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  Serial.println("미션 1: 빨간 + 노란 LED 깜빡이기");
}

void loop() {
  digitalWrite(LED, HIGH);
  // ② 빈칸에 노란 LED 핀 이름과 켜기(HIGH)를 채워 보세요!
  digitalWrite(     ,     );
  delay(500);

  digitalWrite(LED, LOW);
  // ③ 빈칸에 노란 LED 핀 이름과 끄기(LOW)를 채워 보세요!
  digitalWrite(     ,     );
  delay(500);
}`;

    case 'mod03-3-yellow-led': {
      const missionNote =
        added.extraDecls.length > 0
          ? '// [미션 2] 앞 단계 작성 코드 유지 + 파란 LED(D9) 깜빡임 4곳 추가하기'
          : '// [미션 2] 빨간 LED + 파란 LED(D9) 깜빡임 4곳 추가하기';

      return `${missionNote}
const int LED = 11;    // [기존] 빨간 LED${extraDeclsBlock}
// 1) 여기에 파란 LED 핀 번호(9)를 직접 정의하세요! (예: const int BLUE = 9;)

void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT);${extraSetupBlock}
  // 2) 여기에 파란 LED pinMode를 직접 작성하세요!
  Serial.println("미션 2: LED 깜빡이기 테스트");
}

void loop() {
  digitalWrite(LED, HIGH);${extraHighBlock}
  // 3) 여기에 파란 LED 켜기(HIGH) 코드를 직접 작성하세요!
  delay(500);

  digitalWrite(LED, LOW);${extraLowBlock}${fixLoopBlock}
  // 4) 여기에 파란 LED 끄기(LOW) 코드를 직접 작성하세요!
  delay(500);
}`;
    }

    case 'mod04-soil-sensor':
      return `// [모듈 04 누적] 3색 LED(파랑 D9 · 노랑 D10 · 빨강 D11) + 토양 수분 센서(A5) 읽기 & % 변환
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조${extra3DeclsBlock}
const int SOIL = A5;        // [추가] 토양 수분 센서
const int DRY = ${dryVal};        // 공기 중 (완전히 마름) 측정값
const int WET = ${wetVal};        // 물티슈 / 물속 (완전히 젖음) 측정값
const int LIMIT = ${limitVal};
const int OVER_LIMIT = ${overLimitVal};

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);${extra3SetupBlock}
}

void loop() {
  int raw = analogRead(SOIL);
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
    digitalWrite(LED_RED, LOW);${extra3LowBlock}
  } else if (moisture >= LIMIT) { // 적정
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_RED, LOW);${extra3LowBlock}
  } else { // 건조
    digitalWrite(LED_BLUE, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_RED, HIGH);${extra3HighBlock}
  }${fixLoopBlock}
  delay(500);
}`;

    case 'mod05-1-buzzer-sound':
      return `// [모듈 05-1 누적] 3색 LED(D9·D10·D11) + 피에조 부저(D12) 소리내기 테스트
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조${extra3DeclsBlock}
const int BUZZER = 12;      // [추가] 능동형 피에조 부저

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);${extra3SetupBlock}
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);
}

void loop() {
  digitalWrite(LED_RED, HIGH);
  digitalWrite(LED_YELLOW, HIGH);
  digitalWrite(LED_BLUE, HIGH);${extra3HighBlock}
  digitalWrite(BUZZER, HIGH); // 소리 켜기
  Serial.println("삑! (부저 + 3색 LED ON)");
  delay(150);

  digitalWrite(BUZZER, LOW);  // 소리 끄기
  digitalWrite(LED_RED, LOW);
  digitalWrite(LED_YELLOW, LOW);
  digitalWrite(LED_BLUE, LOW);${extra3LowBlock}${fixLoopBlock}
  delay(850);
}`;

    case 'mod05-2-dry-alert':
      return `// [모듈 05-2 누적] 3색 LED + 부저 + 수분 기준치(LIMIT/OVER_LIMIT) if문 적용
const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조${extra3DeclsBlock}
const int BUZZER = 12;

// ① 내가 측정한 공기 중(DRY) / 물티슈(WET) 값을 넣어 보세요!
const int DRY = ${dryVal};
const int WET = ${wetVal};

// ② 건조(LIMIT) / 과습(OVER_LIMIT) 기준치(%)를 정해 보세요!
const int LIMIT = ${limitVal};
const int OVER_LIMIT = ${overLimitVal};

void setup() {
  Serial.begin(9600);
  pinMode(LED_BLUE, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);${extra3SetupBlock}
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
    digitalWrite(LED_BLUE, LOW);${dryExtra3}
    digitalWrite(BUZZER, HIGH);
    delay(100); // 짧게 삑
    digitalWrite(BUZZER, LOW);
  } else if (moisture > OVER_LIMIT) { // 과습(충분)
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_BLUE, HIGH);${wetExtra3}
    digitalWrite(BUZZER, LOW);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);${wetExtra3}
    digitalWrite(BUZZER, LOW);
  }${fixLoopBlock}
  delay(600);
}`;

    case 'mod06-water-pump':
      return `// [모듈 06 누적] 3색 LED(D9·D10·D11) + 부저(D12) + 펌프(D5·D6) 2초 급수 & 5초 대기
const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조${extra3DeclsBlock}
const int BUZZER = 12;
const int A_IA = 5;
const int A_IB = 6;

const int DRY = ${dryVal};
const int WET = ${wetVal};
const int LIMIT = ${limitVal};
const int OVER_LIMIT = ${overLimitVal};
const int WATER_TIME = ${waterTimeVal}; // 2초 물 주기
const int WAIT_TIME = ${waitTimeVal};  // 5초 스며들기 대기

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
  pinMode(LED_RED, OUTPUT);${extra3SetupBlock}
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
    digitalWrite(LED_BLUE, LOW);${dryExtra3}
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
    digitalWrite(LED_BLUE, HIGH);${wetExtra3}
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);${wetExtra3}
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  }${fixLoopBlock}
}`;

    case 'mod07-my-crop-project':
      return `// [개인 프로젝트 조사 기록]
// 작물: (미입력) | 출처: (미입력)
// 적정 수분 기준: (미입력)% ~ (미입력)%
// --------------------------------------------------
// 위 조사 기록을 참고해 아래 기준치(LIMIT, OVER_LIMIT, 급수 시간)를 직접 수정해 보세요!
const int LIMIT = ${limitVal};        // 건조 기준 (%)
const int OVER_LIMIT = ${overLimitVal};   // 과습 기준 (%)
const int WATER_TIME = ${waterTimeVal}; // 물 주는 시간 (ms)
const int WAIT_TIME = ${waitTimeVal};  // 흙에 스며들기 대기 시간 (ms)

const int SOIL = A5;
const int LED_BLUE = 9;     // 과습(충분)
const int LED_YELLOW = 10;  // 적정
const int LED_RED = 11;     // 건조${extra3DeclsBlock}
const int BUZZER = 12;
const int A_IA = 5;
const int A_IB = 6;
const int DRY = ${dryVal};
const int WET = ${wetVal};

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
  pinMode(LED_RED, OUTPUT);${extra3SetupBlock}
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
    digitalWrite(LED_BLUE, LOW);${dryExtra3}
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
    digitalWrite(LED_BLUE, HIGH);${wetExtra3}
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  } else { // 적정
    digitalWrite(LED_RED, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_BLUE, LOW);${wetExtra3}
    digitalWrite(BUZZER, LOW);
    pumpOff();
    delay(800);
  }${fixLoopBlock}
}`;

    default:
      return nextLesson.exampleCode;
  }
}

export function composeCumulativeCodeDetailed(
  nextLesson: Lesson,
  prevCode: string,
  _stepRecords: Record<string, StepRecord>,
  prevStarterCode?: string
): ComposeCodeResult {
  const fixComments = extractFixComments(prevCode, prevStarterCode);
  let nextCode = buildLessonTemplate(nextLesson, prevCode, fixComments);

  // Guarantee inserted fix comments never produce unbalanced braces/parentheses
  if (
    (fixComments.decl.length > 0 || fixComments.setup.length > 0 || fixComments.loop.length > 0) &&
    !hasBalancedDelimiters(nextCode)
  ) {
    nextCode = buildLessonTemplate(nextLesson, prevCode, { decl: [], setup: [], loop: [] });
  }

  const hasUncarriedCode = detectUncarriedStudentCode(prevCode, prevStarterCode, nextCode);
  return { code: nextCode, hasUncarriedCode };
}

/**
 * Compose cumulative Arduino code for the next lesson:
 * - Required (non-mission) modules always accumulate from previous required modules.
 * - Any valid declarations, pinMode(), and digitalWrite() lines actually authored by the student
 *   (including partial work such as declaring `const int YELLOW = 11;` without digitalWrite)
 *   are ALWAYS preserved in all subsequent steps.
 * - Skipped mission blanks are never injected.
 * - Preserves student-tuned calibration/project constants (DRY, WET, LIMIT, WATER_TIME, WAIT_TIME).
 */
export function composeCumulativeCode(
  nextLesson: Lesson,
  prevCode: string,
  stepRecords: Record<string, StepRecord>
): string {
  return composeCumulativeCodeDetailed(nextLesson, prevCode, stepRecords).code;
}
