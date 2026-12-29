import { CropResearch, Lesson, ProjectReflection } from '../types/circuit';
import type { StudentSubmissionRecord } from './supabaseClassroom';

export const EMPTY_PROJECT_REFLECTION: ProjectReflection = {
  learned: '',
  difficulty: '',
  furtherStudy: '',
};

export interface ProjectReflectionFieldMeta {
  key: keyof ProjectReflection;
  number: number;
  label: string;
  shortLabel: string;
  placeholder: string;
}

export const PROJECT_REFLECTION_FIELDS: ProjectReflectionFieldMeta[] = [
  {
    key: 'learned',
    number: 1,
    label: '1. 배운 점 / 알게 된 점',
    shortLabel: '배운 점 / 알게 된 점',
    placeholder:
      '예: 토양 수분 센서 값을 map()으로 %로 바꾸고 조건문으로 펌프를 제어하는 원리를 알게 되었다.',
  },
  {
    key: 'difficulty',
    number: 2,
    label: '2. 어려웠거나 힘들었던 점 / 어떻게 극복했나?',
    shortLabel: '어려웠거나 힘들었던 점 / 극복 방법',
    placeholder:
      '예: LED가 안 켜져서 당황했지만 극성 방향과 220Ω 저항 연결을 다시 확인해 해결했다.',
  },
  {
    key: 'furtherStudy',
    number: 3,
    label: '3. 관련해서 더 알아보고 싶은 것',
    shortLabel: '관련해서 더 알아보고 싶은 것',
    placeholder:
      '예: 온습도 센서나 조도 센서도 추가해 빛과 온도까지 자동으로 조절하는 스마트팜을 만들어 보고 싶다.',
  },
];

const HEADER_LEARNED = '[배운 점 / 알게 된 점]';
const HEADER_DIFFICULTY = '[어려웠거나 힘들었던 점 / 극복 방법]';
const HEADER_FURTHER = '[관련해서 더 알아보고 싶은 것]';

const SECTION_HEADERS: Array<{ header: string; key: keyof ProjectReflection }> = [
  { header: HEADER_LEARNED, key: 'learned' },
  { header: HEADER_DIFFICULTY, key: 'difficulty' },
  { header: HEADER_FURTHER, key: 'furtherStudy' },
];

export function isProjectLesson(lesson: Pick<Lesson, 'id' | 'moduleType'>): boolean {
  return lesson.id === 'mod07-my-crop-project' || lesson.moduleType === 'project';
}

export function countFilledReflectionFields(reflection: ProjectReflection): number {
  let count = 0;
  if (reflection.learned.trim()) count += 1;
  if (reflection.difficulty.trim()) count += 1;
  if (reflection.furtherStudy.trim()) count += 1;
  return count;
}

export function hasAnyProjectReflection(reflection: ProjectReflection): boolean {
  return countFilledReflectionFields(reflection) > 0;
}

export function formatProjectReflectionText(reflection: ProjectReflection): string {
  if (!hasAnyProjectReflection(reflection)) {
    return '';
  }
  return [
    `${HEADER_LEARNED}\n${reflection.learned.trim()}`,
    `${HEADER_DIFFICULTY}\n${reflection.difficulty.trim()}`,
    `${HEADER_FURTHER}\n${reflection.furtherStudy.trim()}`,
  ].join('\n\n');
}

export interface ParsedProjectReflection {
  hasStructuredReflection: boolean;
  reflection: ProjectReflection;
  filledCount: number;
  legacyNote: string;
}

export function parseProjectReflection(raw?: string | null): ParsedProjectReflection {
  const text = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return {
      hasStructuredReflection: false,
      reflection: { ...EMPTY_PROJECT_REFLECTION },
      filledCount: 0,
      legacyNote: '',
    };
  }

  const foundHeaders = SECTION_HEADERS.map((item) => ({
    ...item,
    idx: text.indexOf(item.header),
  })).filter((item) => item.idx !== -1);

  if (foundHeaders.length === 0) {
    return {
      hasStructuredReflection: false,
      reflection: { ...EMPTY_PROJECT_REFLECTION },
      filledCount: 0,
      legacyNote: text,
    };
  }

  foundHeaders.sort((a, b) => a.idx - b.idx);
  const reflection: ProjectReflection = { ...EMPTY_PROJECT_REFLECTION };

  for (let i = 0; i < foundHeaders.length; i += 1) {
    const curr = foundHeaders[i];
    const start = curr.idx + curr.header.length;
    const end = i + 1 < foundHeaders.length ? foundHeaders[i + 1].idx : text.length;
    reflection[curr.key] = text.slice(start, end).trim();
  }

  return {
    hasStructuredReflection: true,
    reflection,
    filledCount: countFilledReflectionFields(reflection),
    legacyNote: '',
  };
}

export interface CodeProjectParams {
  cropName: string;
  cropSource: string;
  moistureMin: string;
  moistureMax: string;
  limit?: number;
  overLimit?: number;
  waterTimeMs?: number;
  waitTimeMs?: number;
}

function cleanPlaceholder(val?: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === '(미입력)' || trimmed === '미입력') return '';
  return trimmed;
}

function stripCodeComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function parseIntConst(codeNoComments: string, name: string): number | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(\\d+)`);
  const m = codeNoComments.match(re);
  if (!m) return undefined;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) ? n : undefined;
}

export function extractCodeProjectParams(code: string): CodeProjectParams {
  const src = (code || '').replace(/\r\n/g, '\n');

  const cropLineMatch = src.match(/^\/\/\s*작물:\s*([^|\n]*?)(?:\s*\|\s*출처:\s*([^\n]*))?$/m);
  const rangeLineMatch = src.match(
    /^\/\/\s*적정 수분 기준:\s*([^%\n]*?)%\s*~\s*([^%\n]*?)%/m
  );

  const codeNoComments = stripCodeComments(src);

  return {
    cropName: cleanPlaceholder(cropLineMatch?.[1]),
    cropSource: cleanPlaceholder(cropLineMatch?.[2]),
    moistureMin: cleanPlaceholder(rangeLineMatch?.[1]),
    moistureMax: cleanPlaceholder(rangeLineMatch?.[2]),
    limit: parseIntConst(codeNoComments, 'LIMIT'),
    overLimit: parseIntConst(codeNoComments, 'OVER_LIMIT'),
    waterTimeMs: parseIntConst(codeNoComments, 'WATER_TIME'),
    waitTimeMs: parseIntConst(codeNoComments, 'WAIT_TIME'),
  };
}

function formatSeconds(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? `${sec}초` : `${sec.toFixed(1)}초`;
}

export function buildProjectSummaryFromData(
  lessonId: string,
  lessonTitle: string,
  research?: CropResearch,
  code?: string
): string {
  if (lessonId !== 'mod07-my-crop-project') {
    return `프로젝트 '${lessonTitle}'`;
  }

  const fromCode = extractCodeProjectParams(code || '');
  const cropName = cleanPlaceholder(research?.cropName) || fromCode.cropName;
  const cropSource = cleanPlaceholder(research?.cropSource) || fromCode.cropSource;
  const moistureMin = cleanPlaceholder(research?.moistureMin) || fromCode.moistureMin;
  const moistureMax = cleanPlaceholder(research?.moistureMax) || fromCode.moistureMax;

  const segments: string[] = [];

  if (cropName) {
    const rangeText =
      moistureMin || moistureMax ? ` (적정 수분 ${moistureMin || '?'}~${moistureMax || '?'}%)` : '';
    const sourceText = cropSource ? `, 출처: ${cropSource}` : '';
    segments.push(`작물 '${cropName}'${rangeText}${sourceText}`);
  } else if (moistureMin || moistureMax) {
    segments.push(`적정 수분 ${moistureMin || '?'}~${moistureMax || '?'}%`);
  }

  const paramBits: string[] = [];
  if (fromCode.limit !== undefined) paramBits.push(`건조 기준 LIMIT=${fromCode.limit}%`);
  if (fromCode.overLimit !== undefined) paramBits.push(`과습 기준 OVER_LIMIT=${fromCode.overLimit}%`);
  if (fromCode.waterTimeMs !== undefined && fromCode.waitTimeMs !== undefined) {
    paramBits.push(`급수 ${formatSeconds(fromCode.waterTimeMs)}/대기 ${formatSeconds(fromCode.waitTimeMs)}`);
  } else if (fromCode.waterTimeMs !== undefined) {
    paramBits.push(`급수 ${formatSeconds(fromCode.waterTimeMs)}`);
  } else if (fromCode.waitTimeMs !== undefined) {
    paramBits.push(`대기 ${formatSeconds(fromCode.waitTimeMs)}`);
  }

  if (paramBits.length > 0) {
    segments.push(`코드 설정(${paramBits.join(', ')})`);
  }

  return segments.length > 0 ? segments.join(' / ') : `프로젝트 '${lessonTitle}'`;
}

export interface SchoolReportParts {
  activitySummary: string;
  projectSummary: string;
  reflection: ProjectReflection;
  hasStructuredReflection: boolean;
  filledCount: number;
  legacyNote: string;
  combinedSchoolReport: string;
}

export function buildSchoolReportParts(record: StudentSubmissionRecord): SchoolReportParts {
  const parsed = parseProjectReflection(record.reflection);
  const rawSummary = (record.rubric_summary || '').trim();

  // Extract optional "수행 단계: ..." segment written by saveStudentStepSnapshot
  const stagesMatch = rawSummary.match(/수행 단계:\s*([^.|\n]+)/);
  const stagesPart = stagesMatch?.[1]?.trim() || '';

  const activityBits: string[] = [];
  if (stagesPart) {
    activityBits.push(`수행 단계: ${stagesPart}`);
  }
  const shortCircuitTag = record.has_short_circuit ? ' [합선]' : '';
  activityBits.push(
    `[${record.lesson_title}] 회로 완성도 ${record.score}%(${record.passed_rules}/${record.total_rules})${shortCircuitTag}`
  );
  if ((record.quiz_total ?? 0) > 0) {
    activityBits.push(`퀴즈 ${record.quiz_correct ?? 0}/${record.quiz_total}(${record.quiz_score ?? 0}%)`);
  }
  activityBits.push(`시뮬레이션 ${record.sim_runs ?? 0}회`);
  activityBits.push(`수준 '${record.rubric_level || '중'}'`);
  const activitySummary = activityBits.join(', ');

  // Extract project summary from code (preferred) or legacy rubric_summary
  let projectSummary = '';
  const isMod07 = record.lesson_id === 'mod07-my-crop-project';
  const codeParams = extractCodeProjectParams(record.code || '');
  const hasCodeProjectInfo = Boolean(
    codeParams.cropName ||
      codeParams.cropSource ||
      codeParams.moistureMin ||
      codeParams.moistureMax ||
      codeParams.limit !== undefined ||
      codeParams.overLimit !== undefined
  );

  if (isMod07 || hasCodeProjectInfo) {
    projectSummary = buildProjectSummaryFromData(
      isMod07 ? 'mod07-my-crop-project' : record.lesson_id,
      record.lesson_title,
      undefined,
      record.code
    );
  } else if (record.lesson_title.includes('프로젝트')) {
    projectSummary = `프로젝트 '${record.lesson_title}'`;
  }

  // Fallback to crop summary in rubric_summary if code header didn't carry it
  if ((!projectSummary || projectSummary === `프로젝트 '${record.lesson_title}'`) && rawSummary) {
    const legacyCropMatch = rawSummary.match(/작물\s*'[^']*'[^.]*/);
    if (legacyCropMatch) {
      projectSummary = legacyCropMatch[0].trim();
    }
  }

  const reportLines: string[] = [];
  reportLines.push(`[수행 활동] ${activitySummary}`);
  if (projectSummary) {
    reportLines.push(`[개인 프로젝트] ${projectSummary}`);
  }
  if (parsed.hasStructuredReflection && parsed.filledCount > 0) {
    reportLines.push('[마무리 기록]');
    for (const field of PROJECT_REFLECTION_FIELDS) {
      const val = parsed.reflection[field.key].trim();
      if (val) {
        reportLines.push(`- ${field.shortLabel}: ${val}`);
      }
    }
  }

  return {
    activitySummary,
    projectSummary,
    reflection: parsed.reflection,
    hasStructuredReflection: parsed.hasStructuredReflection,
    filledCount: parsed.filledCount,
    legacyNote: parsed.legacyNote,
    combinedSchoolReport: reportLines.join('\n'),
  };
}
