import JSZip from 'jszip';
import {
  ConnectionRule,
  Lesson,
  QuizQuestion,
  RubricCriterion,
  TheoryMedia,
  TheorySection,
} from '../types/circuit';

/**
 * Converts a Google Slides / PDF / PPTX URL into an iframe-embeddable URL.
 */
export function toEmbedUrl(kind: TheoryMedia['kind'], rawUrl: string): string {
  const url = rawUrl.trim();
  if (!url) return '';

  if (kind === 'google-slides') {
    // Match https://docs.google.com/presentation/d/<ID>/...
    const m = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
    if (m) {
      return `https://docs.google.com/presentation/d/${m[1]}/embed?start=false&loop=false&delayms=3000`;
    }
    return url;
  }

  if (kind === 'youtube') {
    const m =
      url.match(/youtube\.com\/watch\?[^#]*v=([a-zA-Z0-9_-]{6,})/) ||
      url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/) ||
      url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/) ||
      url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
    if (m) {
      return `https://www.youtube.com/embed/${m[1]}`;
    }
    return url;
  }

  if (kind === 'pptx') {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
    }
    return url;
  }

  // PDF or Video (remote URL or blob: URL)
  return url;
}

/**
 * Extracts slide titles & bullet text from a local .pptx file using JSZip
 * so teachers can drop a local PowerPoint file and view its slides immediately!
 */
export async function extractPptxSlidesToTheory(file: File): Promise<TheorySection[]> {
  const zip = await JSZip.loadAsync(file);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slideEntries.length === 0) {
    throw new Error('PPTX 파일에서 슬라이드를 찾을 수 없습니다.');
  }

  const parser = new DOMParser();
  const sections: TheorySection[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const xmlText = await zip.files[slideEntries[i]].async('text');
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const textNodes = Array.from(doc.getElementsByTagName('a:t'))
      .map((el) => el.textContent?.trim() || '')
      .filter(Boolean);

    if (textNodes.length === 0) continue;
    const title = textNodes[0];
    const body = textNodes.slice(1).join('\n') || title;
    sections.push({
      id: `pptx-${Date.now()}-${i}`,
      title: `[슬라이드 ${i + 1}] ${title}`,
      body,
    });
  }

  return sections;
}

/**
 * Converts a Google Sheets share/edit URL into a direct CSV export URL
 * so teachers can sync Rubric Criteria & Quiz Questions directly from Google Sheets!
 */
export function toGoogleSheetCsvUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  const idMatch = url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!idMatch) return url;
  const gidMatch = url.match(/[?&#]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : '0';
  return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv&gid=${gid}`;
}

/**
 * Fetches a public Google Sheet as CSV and parses Rubrics, Quizzes, and Theory rows.
 */
export async function importFromGoogleSheetUrl(
  sheetUrl: string,
  baseLesson: Lesson
): Promise<{
  patch: Partial<Lesson>;
  counts: { media: number; theory: number; rubric: number; quiz: number; rules: number };
}> {
  const csvUrl = toGoogleSheetCsvUrl(sheetUrl);
  const res = await fetch(csvUrl);
  if (!res.ok) {
    throw new Error(
      `구글 시트를 불러오지 못했습니다 (HTTP ${res.status}). 시트 공유 설정을 "링크가 있는 모든 사용자(뷰어)"로 설정했는지 확인해 주세요.`
    );
  }
  const csvText = await res.text();
  if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
    throw new Error(
      '구글 시트가 비공개 상태입니다. 구글 시트 우측 상단 [공유] → "링크가 있는 모든 사용자(뷰어)"로 변경 후 다시 시도해 주세요.'
    );
  }
  return parseLessonExcelCsv(csvText, baseLesson);
}

/**
 * Downloads a Korean-friendly UTF-8 BOM Excel CSV template form
 * for bulk-uploading Theory, Rubric Criteria, and Quiz Questions!
 */
export function downloadLessonExcelTemplate() {
  const headers = [
    '구분',
    '항목1(영역/종류/규칙명)',
    '항목2(제목/질문/힌트)',
    '항목3(내용/URL/보기1/부품1)',
    '항목4(팁/보기2/핀1)',
    '항목5(보기3/부품2)',
    '항목6(보기4/핀2)',
    '항목7(정답번호1~4)',
    '항목8(정답해설)',
  ];

  const sampleRows = [
    [
      '이론자료',
      '구글슬라이드',
      '스마트팜 핵심 이론 슬라이드',
      'https://docs.google.com/presentation/d/YOUR_SLIDE_ID/edit',
      '',
      '',
      '',
      '',
      '',
    ],
    [
      '이론카드',
      '1. LED와 220옴 저항',
      'LED 긴 다리(+)는 신호 핀, 짧은 다리(-)는 GND에 연결하며 220Ω 저항으로 과전류를 막습니다.',
      '부품 선택 후 F키로 좌우 반전 가능',
      '',
      '',
      '',
      '',
      '',
    ],
    [
      '루브릭',
      '회로 설계',
      '3색 LED와 저항을 합선 없이 정확히 구성함',
      '일부 배선 오류를 수정하여 완성함',
      '기본 회로 연결에 추가 안내 필요',
      '',
      '',
      '',
      '',
    ],
    [
      '퀴즈',
      '개념 이해',
      '220Ω 저항을 LED에 직렬 연결하는 이유는?',
      '빛 색깔 변경',
      '과전류로 인한 LED 파손 방지',
      '전원 끄기',
      '전선 연장',
      '2',
      '5V 전압에 의한 과전류를 제한해 LED를 보호합니다.',
    ],
    [
      '회로규칙',
      '노랑 LED (+) → 아두이노 D12',
      '노랑 LED의 (+) 다리를 220Ω 저항을 거쳐 D12에 연결하세요.',
      'led-yellow',
      'ANODE',
      'arduino-uno',
      'D12',
      '',
      '',
    ],
  ];

  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers, ...sampleRows].map((r) => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '피지컬코딩_수업일괄업로드_양식.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/** RFC-4180 compliant CSV parser handling quoted fields, commas, and newlines */
function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      // skip CR
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

/**
 * Parses an uploaded Excel CSV template and merges imported Theory, Media,
 * Rubrics, Quizzes, and Circuit Rules into the target Lesson.
 */
export function parseLessonExcelCsv(
  csvText: string,
  baseLesson: Lesson
): {
  patch: Partial<Lesson>;
  counts: { media: number; theory: number; rubric: number; quiz: number; rules: number };
} {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV 파일에 데이터 행이 없습니다. 제공된 엑셀 양식을 사용해 주세요.');
  }

  const newMedia: TheoryMedia[] = [];
  const newTheory: TheorySection[] = [];
  const newRubrics: RubricCriterion[] = [];
  const newQuizzes: QuizQuestion[] = [];
  const newRules: ConnectionRule[] = [];

  // Skip header row (index 0)
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const type = (r[0] || '').replace(/\s+/g, '');

    if (type === '이론자료') {
      const rawKind = (r[1] || '').toLowerCase();
      const kind: TheoryMedia['kind'] = rawKind.includes('pdf')
        ? 'pdf'
        : rawKind.includes('ppt')
        ? 'pptx'
        : rawKind.includes('유튜브') || rawKind.includes('youtube')
        ? 'youtube'
        : rawKind.includes('영상') || rawKind.includes('video') || rawKind.includes('mp4')
        ? 'video'
        : 'google-slides';
      const title = r[2] || '수업 자료';
      const url = r[3] || '';
      if (url) {
        newMedia.push({ id: `m-${Date.now()}-${i}`, title, kind, url });
      }
    } else if (type === '이론카드' || type === '이론') {
      if (r[1] || r[2]) {
        newTheory.push({
          id: `t-${Date.now()}-${i}`,
          title: r[1] || `이론 ${newTheory.length + 1}`,
          body: r[2] || '',
          tip: r[3] || undefined,
        });
      }
    } else if (type === '루브릭') {
      if (r[1]) {
        newRubrics.push({
          id: `r-${Date.now()}-${i}`,
          domain: r[1],
          high: r[2] || '',
          mid: r[3] || '',
          low: r[4] || '',
        });
      }
    } else if (type === '퀴즈' || type === '테스트') {
      const options = [r[3], r[4], r[5], r[6]].filter((o) => Boolean(o && o.length > 0));
      const ansNum = Math.max(1, Math.min(options.length || 4, parseInt(r[7] || '1', 10) || 1));
      if (r[2] && options.length >= 2) {
        newQuizzes.push({
          id: `q-${Date.now()}-${i}`,
          rubricDomain: r[1] || '개념 이해',
          question: r[2],
          options,
          answerIndex: ansNum - 1,
          explanation: r[8] || '',
        });
      }
    } else if (type === '회로규칙' || type === '회로') {
      const part1 = r[3];
      const pin1 = r[4];
      const part2 = r[5];
      const pin2 = r[6];
      if (r[1] && part1 && pin1 && part2 && pin2) {
        newRules.push({
          id: `rule-${Date.now()}-${i}`,
          description: r[1],
          hint: r[2] || `${part1}의 ${pin1} 핀을 ${part2}의 ${pin2} 핀에 연결하세요.`,
          endpoints: [
            { partType: part1, pinIds: pin1.split('|').map((s) => s.trim()).filter(Boolean) },
            { partType: part2, pinIds: pin2.split('|').map((s) => s.trim()).filter(Boolean) },
          ],
        });
      }
    }
  }

  const patch: Partial<Lesson> = {};
  if (newMedia.length > 0) patch.theoryMedia = [...(baseLesson.theoryMedia || []), ...newMedia];
  if (newTheory.length > 0) patch.theory = [...(baseLesson.theory || []), ...newTheory];
  if (newRubrics.length > 0) patch.rubricCriteria = [...(baseLesson.rubricCriteria || []), ...newRubrics];
  if (newQuizzes.length > 0) patch.quiz = [...(baseLesson.quiz || []), ...newQuizzes];
  if (newRules.length > 0) patch.rules = [...baseLesson.rules, ...newRules];

  return {
    patch,
    counts: {
      media: newMedia.length,
      theory: newTheory.length,
      rubric: newRubrics.length,
      quiz: newQuizzes.length,
      rules: newRules.length,
    },
  };
}
