import JSZip from 'jszip';
import { Lesson, QuizQuestion, TheorySection } from '../types/circuit';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a clean, standard OOXML .docx Blob from plain text lines using JSZip.
 * Lines starting with `[` or `#` are styled as bold sky-blue headings for readability
 * in MS Word, Google Docs, and Hancom HWP.
 */
export async function buildDocxBlob(lines: string[]): Promise<Blob> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const paragraphsXml = lines
    .map((rawLine) => {
      const line = rawLine.replace(/\r/g, '');
      const trimmed = line.trim();
      const isSectionHeader = /^\[.+\]$/.test(trimmed);
      const isTitle = trimmed.startsWith('# ');
      const displayText = isTitle ? trimmed.slice(2) : line;

      const rPr = isTitle
        ? '<w:rPr><w:b/><w:color w:val="0284C7"/><w:sz w:val="28"/></w:rPr>'
        : isSectionHeader
        ? '<w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="24"/></w:rPr>'
        : '<w:rPr><w:sz w:val="21"/></w:rPr>';

      return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(displayText)}</w:t></w:r></w:p>`;
    })
    .join('');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml}
    <w:sectPr/>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Reads lines from an uploaded .docx, .txt, or .md file.
 */
export async function readDocumentLines(file: File): Promise<string[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const zip = await JSZip.loadAsync(file);
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) {
      throw new Error('올바른 Word(.docx) 문서가 아닙니다.');
    }
    const xmlText = await docEntry.async('text');
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
    return paragraphs.map((p) => {
      const texts = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent || '');
      return texts.join('');
    });
  }

  const text = await file.text();
  return text.replace(/^\uFEFF/, '').split(/\r?\n/);
}

// =========================================================================
// 1. 이론 문서 템플릿 (.docx 다운로드 & .docx/.txt/.md 파싱)
// =========================================================================
export async function downloadTheoryDocxTemplate(lesson?: Lesson) {
  const lines: string[] = [
    '# 피코 클래스 — 수업 이론 문서 양식',
    '※ [이론] 블록을 복사해 필요한 만큼 카드를 추가한 뒤 저장해서 업로드하세요.',
    '',
  ];

  const existing = lesson?.theory || [];
  if (existing.length > 0) {
    for (const sec of existing) {
      lines.push('[이론]');
      lines.push(`제목: ${sec.title}`);
      lines.push('내용:');
      for (const bLine of sec.body.split(/\r?\n/)) {
        lines.push(bLine);
      }
      if (sec.tip) {
        lines.push(`팁: ${sec.tip}`);
      }
      lines.push('');
    }
  } else {
    lines.push(
      '[이론]',
      '제목: 1. 빨간 LED와 220Ω 저항 연결 원리',
      '내용:',
      '- 긴 다리(+) → 220Ω 저항 → 아두이노 D13',
      '- 짧은 다리(-) → GND',
      '- 220Ω 저항은 과전류로부터 LED를 보호합니다.',
      '팁: 캔버스에서 LED를 클릭하고 F 키로 좌우 반전할 수 있어요.',
      '',
      '[이론]',
      '제목: 2. 오늘의 핵심 코드 명령어',
      '내용:',
      '- digitalWrite(13, HIGH): 13번 핀에 5V 출력 (켜기)',
      '- digitalWrite(13, LOW): 13번 핀에 0V 출력 (끄기)',
      '- delay(500): 0.5초(500ms) 기다리기',
      ''
    );
  }

  const blob = await buildDocxBlob(lines);
  triggerDownload(blob, `${lesson?.title || '수업'}_이론_템플릿.docx`);
}

export function parseTheoryDocument(lines: string[]): TheorySection[] {
  const sections: TheorySection[] = [];
  let currentTitle = '';
  let currentBody: string[] = [];
  let currentTip = '';
  let inBlock = false;
  let inBody = false;

  const flush = () => {
    if (!inBlock) return;
    const title = currentTitle.trim();
    const body = currentBody.join('\n').trim();
    const tip = currentTip.trim();
    if (title || body) {
      sections.push({
        id: `doc-t-${Date.now()}-${sections.length}`,
        title: title || `이론 ${sections.length + 1}`,
        body: body || title,
        ...(tip ? { tip } : {}),
      });
    }
    currentTitle = '';
    currentBody = [];
    currentTip = '';
    inBody = false;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (inBody && currentBody.length > 0) currentBody.push('');
      continue;
    }
    if (line.startsWith('#') || line.startsWith('※')) continue;

    if (/^\[이론(\s*\d*)?\]$/.test(line)) {
      flush();
      inBlock = true;
      continue;
    }

    if (/^제목\s*[:：]/.test(line)) {
      if (!inBlock) inBlock = true;
      else if (currentTitle && currentBody.length > 0) {
        flush();
        inBlock = true;
      }
      currentTitle = line.replace(/^제목\s*[:：]\s*/, '');
      inBody = false;
      continue;
    }

    if (/^내용\s*[:：]/.test(line)) {
      inBlock = true;
      inBody = true;
      const rest = line.replace(/^내용\s*[:：]\s*/, '');
      if (rest) currentBody.push(rest);
      continue;
    }

    if (/^팁\s*[:：]/.test(line)) {
      inBlock = true;
      inBody = false;
      currentTip = line.replace(/^팁\s*[:：]\s*/, '');
      continue;
    }

    if (inBlock) {
      currentBody.push(line);
      inBody = true;
    }
  }
  flush();

  return sections;
}

// =========================================================================
// 2. 미션 문서 템플릿 (.docx 다운로드 & .docx/.txt/.md 파싱)
// =========================================================================
export async function downloadMissionDocxTemplate(lesson?: Lesson) {
  const lines: string[] = [
    '# 피코 클래스 — 미션 과제 문서 양식',
    '※ 각 항목의 내용만 바꿔 저장한 뒤 [회로·미션] 탭에서 업로드하세요.',
    '',
    '[미션]',
    `제목: ${lesson?.title || '[미션] 초록 LED 추가 연결하기 (D12)'}`,
    `부제목: ${lesson?.subtitle || '배운 빨간 LED 회로를 바탕으로 초록 LED를 직접 추가해 보기'}`,
    '목표:',
    lesson?.description ||
      '기존 빨간 LED 회로에 초록 LED(+) → 220Ω 저항 → D12, 짧은 다리(-) → GND를 추가로 연결하고 1초마다 번갈아 깜빡이게 만들어 보세요.',
    '힌트:',
    '- 1단계: 왼쪽 부품함에서 초록 LED와 220Ω 저항을 캔버스에 배치하세요.',
    '- 2단계: LED 긴 다리(+) 쪽에 220Ω 저항을 거쳐 D12 핀에 연결하세요.',
    '- 3단계: 코드에서 pinMode(12, OUTPUT)과 digitalWrite(12, HIGH/LOW)를 추가하세요.',
    '',
  ];

  const blob = await buildDocxBlob(lines);
  triggerDownload(blob, `${lesson?.title || '수업'}_미션_템플릿.docx`);
}

export function parseMissionDocument(lines: string[]): {
  title?: string;
  subtitle?: string;
  description?: string;
  hintSection?: TheorySection;
} {
  let title = '';
  let subtitle = '';
  const descLines: string[] = [];
  const hintLines: string[] = [];
  let mode: 'none' | 'desc' | 'hint' = 'none';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('※') || /^\[미션\]$/.test(line)) {
      continue;
    }
    if (/^제목\s*[:：]/.test(line)) {
      title = line.replace(/^제목\s*[:：]\s*/, '');
      mode = 'none';
      continue;
    }
    if (/^부제목\s*[:：]/.test(line)) {
      subtitle = line.replace(/^부제목\s*[:：]\s*/, '');
      mode = 'none';
      continue;
    }
    if (/^(목표|미션목표|설명)\s*[:：]/.test(line)) {
      const rest = line.replace(/^(목표|미션목표|설명)\s*[:：]\s*/, '');
      if (rest) descLines.push(rest);
      mode = 'desc';
      continue;
    }
    if (/^(힌트|단계별\s*힌트)\s*[:：]/.test(line)) {
      const rest = line.replace(/^(힌트|단계별\s*힌트)\s*[:：]\s*/, '');
      if (rest) hintLines.push(rest);
      mode = 'hint';
      continue;
    }
    if (mode === 'desc') descLines.push(line);
    else if (mode === 'hint') hintLines.push(line);
  }

  const description = descLines.join('\n').trim();
  const hintBody = hintLines.join('\n').trim();

  return {
    ...(title ? { title } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(description ? { description } : {}),
    ...(hintBody
      ? {
          hintSection: {
            id: `doc-m-${Date.now()}`,
            title: title ? `미션 가이드: ${title}` : '미션 단계별 힌트',
            body: hintBody,
          },
        }
      : {}),
  };
}

// =========================================================================
// 3. 퀴즈 문서 템플릿 (.docx 다운로드 & .docx/.txt/.md 파싱)
// =========================================================================
export async function downloadQuizDocxTemplate(lesson?: Lesson) {
  const lines: string[] = [
    '# 피코 클래스 — 형성평가 퀴즈 문서 양식',
    '※ 정답 보기 끝에 * 표를 붙이면 정답으로 자동 인식됩니다. (보기 2개면 O/X 퀴즈, 4개면 4지선다)',
    '',
  ];

  const existing = lesson?.quiz || [];
  if (existing.length > 0) {
    existing.forEach((q, idx) => {
      lines.push(`[퀴즈 ${idx + 1}]`);
      lines.push(`Q. ${q.question}`);
      q.options.forEach((opt, oi) => {
        lines.push(`${oi + 1}) ${opt}${oi === q.answerIndex ? ' *' : ''}`);
      });
      if (q.explanation) {
        lines.push(`해설: ${q.explanation}`);
      }
      lines.push('');
    });
  } else {
    lines.push(
      '[퀴즈 1]',
      'Q. LED 회로에 220Ω 저항을 직렬로 연결하는 가장 큰 이유는?',
      '1) LED 빛 색깔을 바꾸기 위해',
      '2) 과전류로부터 LED를 보호하기 위해 *',
      '3) 소리를 크게 만들기 위해',
      '4) 전원을 끄기 위해',
      '해설: 5V 전원이 직접 흐르면 과전류로 LED가 손상될 수 있어 220Ω 저항으로 전류를 제한합니다.',
      '',
      '[퀴즈 2]',
      'Q. (O/X) 브레드보드 가운데 홈을 기준으로 위쪽(a~e)과 아래쪽(f~j)은 내부에서 연결되어 있다.',
      '1) O (그렇다)',
      '2) X (아니다) *',
      '해설: 가운데 홈을 기준으로 위쪽과 아래쪽은 서로 분리되어 있습니다.',
      ''
    );
  }

  const blob = await buildDocxBlob(lines);
  triggerDownload(blob, `${lesson?.title || '수업'}_퀴즈_템플릿.docx`);
}

export function parseQuizDocument(lines: string[]): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let qText = '';
  let options: string[] = [];
  let answerIndex = 0;
  let explanation = '';

  const flush = () => {
    if (!qText.trim() || options.length < 2) return;
    questions.push({
      id: `doc-q-${Date.now()}-${questions.length}`,
      rubricDomain: '개념 이해',
      question: qText.trim(),
      options,
      answerIndex: Math.max(0, Math.min(options.length - 1, answerIndex)),
      explanation: explanation.trim(),
    });
    qText = '';
    options = [];
    answerIndex = 0;
    explanation = '';
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('※')) continue;

    if (/^\[퀴즈(\s*\d*)?\]$/.test(line)) {
      flush();
      continue;
    }

    if (/^(Q\d*\.|질문\s*[:：])/i.test(line)) {
      if (qText && options.length >= 2) flush();
      qText = line.replace(/^(Q\d*\.|질문\s*[:：])\s*/i, '');
      continue;
    }

    const optMatch = line.match(/^(?:[1-4][).]|①|②|③|④|-)\s*(.+)$/);
    if (optMatch && qText) {
      let optText = optMatch[1].trim();
      const isCorrect = /(\*|\[정답\]|\(정답\))$/.test(optText);
      if (isCorrect) {
        answerIndex = options.length;
        optText = optText.replace(/\s*(\*|\[정답\]|\(정답\))$/, '').trim();
      }
      options.push(optText);
      continue;
    }

    if (/^정답\s*[:：]/.test(line)) {
      const numMatch = line.match(/[1-4]/);
      if (numMatch) answerIndex = parseInt(numMatch[0], 10) - 1;
      continue;
    }

    if (/^해설\s*[:：]/.test(line)) {
      explanation = line.replace(/^해설\s*[:：]\s*/, '');
      continue;
    }
  }
  flush();

  return questions;
}
