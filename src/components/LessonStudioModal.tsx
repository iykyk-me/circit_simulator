import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Copy,
  BookOpen,
  HelpCircle,
  Award,
  Download,
  Upload,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  Calendar,
  School,
  Play,
  Library,
  FileSpreadsheet,
  Presentation,
  FileUp,
  Cpu,
  Code2,
  Sparkles,
  Wrench,
  FolderKanban,
  Target,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import {
  downloadMissionDocxTemplate,
  downloadQuizDocxTemplate,
  downloadTheoryDocxTemplate,
  parseMissionDocument,
  parseQuizDocument,
  parseTheoryDocument,
  readDocumentLines,
} from '../engine/docTemplate';
import {
  ClassSchedule,
  ConnectionRule,
  Lesson,
  LessonEnabledBlocks,
  ModuleType,
  QuizQuestion,
  RubricCriterion,
  StudioModuleKey,
  TheoryMedia,
  TheorySection,
} from '../types/circuit';
import { BUILTIN_PARTS } from '../parts/catalog';

const ALL_MODULES: Array<{ key: StudioModuleKey; label: string }> = [
  { key: 'theory', label: '📖 수업 이론(영상·슬라이드)' },
  { key: 'check', label: '✅ 회로 배선 판별' },
  { key: 'code', label: '💻 텍스트 코드 · 시리얼' },
  { key: 'quiz', label: '📝 루브릭 퀴즈' },
];
import {
  downloadLessonExcelTemplate,
  extractPptxSlidesToTheory,
  importFromGoogleSheetUrl,
  parseLessonExcelCsv,
} from '../engine/excelTemplate';

const ALL_BUILTIN_PART_TYPES = BUILTIN_PARTS.map((p) => p.type);
const DEFAULT_KIT_PART_TYPES = [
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

const MODULE_TYPE_META: Record<
  ModuleType,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  lesson: {
    label: '기본 실습',
    shortLabel: '기본',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    desc: '이론과 회로·코드를 함께 따라 해보는 기본 수업',
  },
  mission: {
    label: '미션 과제',
    shortLabel: '미션',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    desc: '배운 회로를 바탕으로 한 가지씩 추가해 푸는 과제',
  },
  'free-lab': {
    label: '자유 실습',
    shortLabel: '자유실습',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: '자동 채점 없이 원하는 부품과 코드로 자유 실험',
  },
  project: {
    label: '프로젝트',
    shortLabel: '프로젝트',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    desc: '주제·조건을 바탕으로 나만의 작품을 설계·구현',
  },
};

export type StudioSectionTab = 'basic' | 'circuit' | 'code' | 'theory' | 'rubric' | 'quiz';

interface LessonStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  lessons: Lesson[];
  schedules: ClassSchedule[];
  activeScheduleId: string | null;
  currentLessonId: string;
  onSelectLesson: (id: string) => void;
  onUpdateLessons: (nextLessons: Lesson[]) => void;
  onUpdateSchedules: (nextSchedules: ClassSchedule[]) => void;
  onActivateSchedule: (schedule: ClassSchedule) => void;
  initialStudioMode?: 'schedules' | 'library';
  initialSectionTab?: StudioSectionTab;
  initialEditingLessonId?: string;
  statusBanner?: string | null;
  onClearStatusBanner?: () => void;
  currentEditorCode?: string;
  onStartCanvasEdit?: (lessonId: string, mode: 'initial' | 'answer') => void;
}

export const LessonStudioModal: React.FC<LessonStudioModalProps> = ({
  isOpen,
  onClose,
  lessons,
  schedules,
  activeScheduleId,
  currentLessonId,
  onSelectLesson,
  onUpdateLessons,
  onUpdateSchedules,
  onActivateSchedule,
  initialStudioMode,
  initialSectionTab,
  initialEditingLessonId,
  statusBanner,
  onClearStatusBanner,
  currentEditorCode,
  onStartCanvasEdit,
}) => {
  const [studioMode, setStudioMode] = useState<'schedules' | 'library'>('schedules');
  const [editingId, setEditingId] = useState<string>(currentLessonId);
  const [editingScheduleId, setEditingScheduleId] = useState<string>(
    activeScheduleId || schedules[0]?.id || ''
  );
  const [sectionTab, setSectionTab] = useState<StudioSectionTab>('basic');
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [createTab, setCreateTab] = useState<'blank' | 'derive'>('derive');
  const [deriveSourceId, setDeriveSourceId] = useState<string>(currentLessonId);
  const [importSourceId, setImportSourceId] = useState<string>(lessons[0]?.id || '');
  const [localBanner, setLocalBanner] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<TheoryMedia['kind']>('google-slides');
  const [mediaTitle, setMediaTitle] = useState<string>('');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [importingSheet, setImportingSheet] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialStudioMode) setStudioMode(initialStudioMode);
    if (initialSectionTab) setSectionTab(initialSectionTab);
    if (initialEditingLessonId) setEditingId(initialEditingLessonId);
    setDeriveSourceId(initialEditingLessonId || currentLessonId || lessons[0]?.id || '');
    setImportSourceId(lessons[0]?.id || '');
  }, [isOpen, initialStudioMode, initialSectionTab, initialEditingLessonId, currentLessonId, lessons]);

  if (!isOpen) return null;

  const target = lessons.find((l) => l.id === editingId) || lessons[0];

  const patchTarget = (patch: Partial<Lesson>) => {
    onUpdateLessons(lessons.map((l) => (l.id === target.id ? { ...l, ...patch } : l)));
  };

  const getEffectiveBlocks = (lesson: Lesson): Required<LessonEnabledBlocks> => {
    const isFree = lesson.moduleType === 'free-lab';
    return {
      theory: lesson.enabledBlocks?.theory ?? !isFree,
      circuit: lesson.enabledBlocks?.circuit ?? true,
      code: lesson.enabledBlocks?.code ?? true,
      mission: lesson.enabledBlocks?.mission ?? !isFree,
      quiz: lesson.enabledBlocks?.quiz ?? !isFree,
    };
  };

  const handleCreateFromPreset = (
    preset: 'lesson' | 'theory-quiz' | 'mission' | 'free-lab' | 'project'
  ) => {
    const newId = `lesson-${Date.now().toString(36)}`;
    const isTheoryOnly = preset === 'theory-quiz';
    const moduleType: ModuleType = isTheoryOnly ? 'lesson' : preset;
    const presetConfig: Record<
      typeof preset,
      {
        title: string;
        subtitle: string;
        description: string;
        enabledBlocks: LessonEnabledBlocks;
        parts: string[];
        projectPrompt?: string;
      }
    > = {
      lesson: {
        title: `새 기본 실습 ${lessons.length + 1}`,
        subtitle: '핵심 원리 · 기본 배선 및 코드 실행',
        description: '안내를 따라 회로를 연결하고 [코드 실행]으로 동작을 확인해 보세요.',
        enabledBlocks: { theory: true, circuit: true, code: true, mission: true, quiz: true },
        parts: DEFAULT_KIT_PART_TYPES,
      },
      'theory-quiz': {
        title: `새 이론 · 퀴즈 ${lessons.length + 1}`,
        subtitle: '개념 이해 및 형성평가',
        description: '이론 자료를 살펴본 뒤 퀴즈 탭에서 핵심 개념을 확인해 보세요.',
        enabledBlocks: { theory: true, circuit: false, code: false, mission: false, quiz: true },
        parts: ['arduino-uno', 'breadboard-half'],
      },
      mission: {
        title: `새 미션 ${lessons.length + 1}`,
        subtitle: '배운 내용을 응용해 회로·코드 추가하기',
        description: '주어진 시작 회로에 필요한 부품과 코드를 추가해 미션을 완성해 보세요.',
        enabledBlocks: { theory: true, circuit: true, code: true, mission: true, quiz: false },
        parts: DEFAULT_KIT_PART_TYPES,
      },
      'free-lab': {
        title: `자유 실습 ${lessons.length + 1}`,
        subtitle: '채점 없이 자유롭게 회로와 코드를 실험하는 공간',
        description: '원하는 부품을 자유롭게 배치하고 나만의 아두이노 코드를 실행해 보세요.',
        enabledBlocks: { theory: false, circuit: true, code: true, mission: false, quiz: false },
        parts: ALL_BUILTIN_PART_TYPES,
      },
      project: {
        title: `나만의 프로젝트 ${lessons.length + 1}`,
        subtitle: '기획 · 회로 제작 · 코드 구현 · 결과 정리',
        description: '프로젝트 조건에 맞춰 회로를 구성하고 코드를 완성해 보세요.',
        enabledBlocks: { theory: true, circuit: true, code: true, mission: true, quiz: false },
        parts: ALL_BUILTIN_PART_TYPES,
        projectPrompt:
          '1) 만들고 싶은 작품의 주제를 정하세요.\n2) 필요한 센서와 출력 부품을 연결하세요.\n3) 동작 조건을 코드로 구현하고 시뮬레이션으로 검증하세요.',
      },
    };

    const cfg = presetConfig[preset];
    const newLesson: Lesson = {
      id: newId,
      courseName: target?.courseName || '내 맞춤 수업',
      moduleType,
      enabledBlocks: cfg.enabledBlocks,
      projectPrompt: cfg.projectPrompt,
      title: cfg.title,
      subtitle: cfg.subtitle,
      description: cfg.description,
      theory:
        cfg.enabledBlocks.theory
          ? [
              {
                id: `t-${Date.now()}`,
                title: '1. 핵심 원리',
                body: '이 모듈에서 학생들이 이해해야 할 핵심 내용을 작성하세요.',
              },
            ]
          : [],
      rubricCriteria: [],
      quiz: [],
      availablePartTypes: cfg.parts,
      initialParts: [
        { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 70 },
        { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 320 },
      ],
      initialWires: [],
      answerParts: undefined,
      answerWires: [],
      rules: [],
      exampleCode: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  delay(1000);\n}`,
    };
    onUpdateLessons([...lessons, newLesson]);
    setEditingId(newId);
    onSelectLesson(newId);
    setShowCreateModal(false);
    setSectionTab('basic');
  };

  const handleDeriveFromExisting = (mode: 'copy' | 'mission' | 'free-lab' | 'project') => {
    const src = lessons.find((l) => l.id === deriveSourceId) || target;
    if (!src) return;
    const cloned: Lesson = JSON.parse(JSON.stringify(src));
    const newId = `${src.id}-${mode}-${Date.now().toString(36).slice(-4)}`;
    const baseWires =
      cloned.answerWires && cloned.answerWires.length > 0
        ? cloned.answerWires
        : cloned.initialWires || [];

    let derived: Lesson;
    if (mode === 'copy') {
      derived = {
        ...cloned,
        id: newId,
        basedOnLessonId: src.id,
        title: `${src.title} (복사본)`,
      };
    } else if (mode === 'mission') {
      derived = {
        ...cloned,
        id: newId,
        moduleType: 'mission',
        basedOnLessonId: src.id,
        enabledBlocks: { theory: true, circuit: true, code: true, mission: true, quiz: false },
        title: `[미션] ${src.title} 확장하기`,
        subtitle: `${src.title} 회로를 바탕으로 추가 과제 완성하기`,
        description: `앞선 단계(${src.title})의 완성 회로를 바탕으로 새로운 부품 또는 코드 조건을 추가해 미션을 완성해 보세요.`,
        initialParts: cloned.answerParts ?? cloned.initialParts,
        initialWires: baseWires,
        answerParts: cloned.answerParts ?? cloned.initialParts,
        answerWires: baseWires,
        quiz: [],
      };
    } else if (mode === 'free-lab') {
      derived = {
        ...cloned,
        id: newId,
        moduleType: 'free-lab',
        basedOnLessonId: src.id,
        enabledBlocks: { theory: false, circuit: true, code: true, mission: false, quiz: false },
        title: `[자유 실습] ${src.title}`,
        subtitle: '채점 없이 자유롭게 부품과 코드를 응용해 보는 실습',
        description: `${src.title} 회로를 바탕으로 원하는 부품을 추가하거나 코드를 자유롭게 바꿔 실험해 보세요.`,
        availablePartTypes: Array.from(
          new Set([...(cloned.availablePartTypes || []), ...ALL_BUILTIN_PART_TYPES])
        ),
        initialParts: cloned.answerParts ?? cloned.initialParts,
        initialWires: baseWires,
        answerParts: undefined,
        answerWires: [],
        rules: [],
        quiz: [],
      };
    } else {
      derived = {
        ...cloned,
        id: newId,
        moduleType: 'project',
        basedOnLessonId: src.id,
        enabledBlocks: { theory: true, circuit: true, code: true, mission: true, quiz: false },
        title: `[프로젝트] ${src.title} 응용 작품`,
        subtitle: '기존 회로를 응용해 나만의 프로젝트 완성하기',
        description: `${src.title}에서 배운 회로와 코드를 발전시켜 나만의 작품을 설계하고 구현해 보세요.`,
        projectPrompt:
          src.projectPrompt ||
          `1) 기반 모듈(${src.title})의 회로를 바탕으로 추가할 기능을 정하세요.\n2) 필요한 부품을 연결하고 동작 조건을 코드로 작성하세요.\n3) [코드 실행]으로 시뮬레이션 동작을 검증해 보세요.`,
        availablePartTypes: Array.from(
          new Set([...(cloned.availablePartTypes || []), ...ALL_BUILTIN_PART_TYPES])
        ),
        initialParts: cloned.answerParts ?? cloned.initialParts,
        initialWires: baseWires,
        answerParts: cloned.answerParts ?? cloned.initialParts,
        answerWires: baseWires,
        quiz: [],
      };
    }

    onUpdateLessons([...lessons, derived]);
    setEditingId(newId);
    onSelectLesson(newId);
    setShowCreateModal(false);
    setSectionTab(mode === 'free-lab' || mode === 'mission' ? 'circuit' : 'basic');
  };

  const handleDuplicateLesson = () => {
    const newId = `${target.id}-copy-${Date.now().toString(36).slice(-3)}`;
    const clone: Lesson = {
      ...JSON.parse(JSON.stringify(target)),
      id: newId,
      title: `${target.title} (복사본)`,
    };
    onUpdateLessons([...lessons, clone]);
    setEditingId(newId);
  };

  const handleDeleteLesson = (id: string) => {
    if (lessons.length <= 1) {
      alert('최소 1개 이상의 수업이 필요합니다.');
      return;
    }
    const next = lessons.filter((l) => l.id !== id);
    onUpdateLessons(next);
    if (editingId === id) {
      setEditingId(next[0].id);
      onSelectLesson(next[0].id);
    }
  };

  const handleMoveLesson = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const next = [...lessons];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onUpdateLessons(next);
  };

  const handleToggleEnabled = (id: string) => {
    onUpdateLessons(
      lessons.map((l) =>
        l.id === id ? { ...l, enabledInFlow: l.enabledInFlow === false ? true : false } : l
      )
    );
  };

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify(lessons, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `피지컬코딩_전체커리큘럼_${lessons.length}차시.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportAll = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].id) {
        onUpdateLessons(parsed as Lesson[]);
        setEditingId(parsed[0].id);
        onSelectLesson(parsed[0].id);
        alert(`총 ${parsed.length}개의 수업 컨텐츠를 불러왔습니다!`);
      } else {
        alert('올바른 커리큘럼 JSON 배열 파일이 아닙니다.');
      }
    } catch {
      alert('JSON 파일 파싱 오류');
    }
  };

  const theoryList: TheorySection[] = target.theory || [];
  const mediaList: TheoryMedia[] = target.theoryMedia || [];
  const rubricList: RubricCriterion[] = target.rubricCriteria || [];
  const quizList: QuizQuestion[] = target.quiz || [];

  const handleAddMediaUrl = () => {
    if (!mediaUrl.trim()) {
      alert('구글 슬라이드, PDF 또는 PPTX 링크(URL)를 입력해 주세요.');
      return;
    }
    const nextItem: TheoryMedia = {
      id: `m-${Date.now()}`,
      title:
        mediaTitle.trim() ||
        (mediaKind === 'google-slides'
          ? '구글 슬라이드 이론 자료'
          : mediaKind === 'pdf'
          ? 'PDF 이론 자료'
          : mediaKind === 'youtube'
          ? '유튜브 수업 영상'
          : mediaKind === 'video'
          ? '수업 동영상'
          : 'PPTX 슬라이드 자료'),
      kind: mediaKind,
      url: mediaUrl.trim(),
    };
    patchTarget({ theoryMedia: [...mediaList, nextItem] });
    setMediaTitle('');
    setMediaUrl('');
  };

  const handleUploadLocalMedia = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pdf')) {
      const blobUrl = URL.createObjectURL(file);
      patchTarget({
        theoryMedia: [
          ...mediaList,
          { id: `pdf-${Date.now()}`, title: file.name, kind: 'pdf', url: blobUrl },
        ],
      });
    } else if (lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov')) {
      const blobUrl = URL.createObjectURL(file);
      patchTarget({
        theoryMedia: [
          ...mediaList,
          { id: `vid-${Date.now()}`, title: file.name, kind: 'video', url: blobUrl },
        ],
      });
    } else if (lower.endsWith('.pptx')) {
      try {
        const slides = await extractPptxSlidesToTheory(file);
        patchTarget({ theory: [...theoryList, ...slides] });
        alert(`PPTX에서 슬라이드 ${slides.length}장을 이론 카드로 불러왔습니다!`);
      } catch (err) {
        alert(err instanceof Error ? err.message : 'PPTX 파일을 읽지 못했습니다.');
      }
    } else {
      alert('PDF(.pdf), PowerPoint(.pptx), 동영상(.mp4/.webm/.mov) 파일만 업로드할 수 있습니다.');
    }
  };

  const handleImportGoogleSheet = async () => {
    if (!sheetUrl.trim()) {
      alert('구글 시트 링크(URL)를 입력해 주세요.');
      return;
    }
    setImportingSheet(true);
    try {
      const { patch, counts } = await importFromGoogleSheetUrl(sheetUrl, target);
      patchTarget(patch);
      alert(
        `구글 시트 연동 완료!\n` +
          `- 루브릭 기준: ${counts.rubric}건\n` +
          `- 형성평가 퀴즈: ${counts.quiz}건\n` +
          `- 이론 자료/카드: ${counts.media + counts.theory}건`
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : '구글 시트 불러오기 오류');
    } finally {
      setImportingSheet(false);
    }
  };

  const handleUploadExcelCsv = async (file: File) => {
    try {
      const text = await file.text();
      const { patch, counts } = parseLessonExcelCsv(text, target);
      patchTarget(patch);
      alert(
        `엑셀 일괄 업로드 완료!\n` +
          `- 이론자료(슬라이드/PDF): ${counts.media}건\n` +
          `- 이론 카드: ${counts.theory}건\n` +
          `- 루브릭 기준: ${counts.rubric}건\n` +
          `- 형성평가 퀴즈: ${counts.quiz}건\n` +
          `- 회로 판별 규칙: ${counts.rules}건`
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : '엑셀(CSV) 업로드 오류');
    }
  };

  const targetSchedule = schedules.find((s) => s.id === editingScheduleId) || schedules[0] || null;

  const patchSchedule = (patch: Partial<ClassSchedule>) => {
    if (!targetSchedule) return;
    onUpdateSchedules(
      schedules.map((s) => (s.id === targetSchedule.id ? { ...s, ...patch } : s))
    );
  };

  const handleCreateSchedule = () => {
    const today = new Date().toISOString().slice(0, 10);
    const newRoom = String(Math.floor(1000 + Math.random() * 9000));
    const created: ClassSchedule = {
      id: `sched-${Date.now().toString(36)}`,
      schoolName: '새 학교명',
      classGroup: '1학년 1반',
      date: today,
      roomCode: newRoom,
      memo: '',
      lessonIds: lessons.slice(0, 2).map((l) => l.id),
    };
    onUpdateSchedules([created, ...schedules]);
    setEditingScheduleId(created.id);
  };

  const handleDeleteSchedule = (id: string) => {
    const next = schedules.filter((s) => s.id !== id);
    onUpdateSchedules(next);
    if (editingScheduleId === id) {
      setEditingScheduleId(next[0]?.id || '');
    }
  };

  const handleToggleScheduleLesson = (lessonId: string) => {
    if (!targetSchedule) return;
    const exists = targetSchedule.lessonIds.includes(lessonId);
    const nextIds = exists
      ? targetSchedule.lessonIds.filter((id) => id !== lessonId)
      : [...targetSchedule.lessonIds, lessonId];
    patchSchedule({ lessonIds: nextIds });
  };

  const handleMoveScheduleLesson = (idx: number, delta: -1 | 1) => {
    if (!targetSchedule) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= targetSchedule.lessonIds.length) return;
    const nextIds = [...targetSchedule.lessonIds];
    const [moved] = nextIds.splice(idx, 1);
    nextIds.splice(targetIdx, 0, moved);
    patchSchedule({ lessonIds: nextIds });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-[95vw] max-w-6xl h-[86vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <div className="shrink-0">
              <h2 className="text-sm font-bold text-[#0F172A] whitespace-nowrap">강사 수업 관리 스튜디오</h2>
              <p className="hidden xl:block text-[11px] text-slate-500">
                학교·날짜별 수업 편성과 학습 컨텐츠 라이브러리를 관리합니다.
              </p>
            </div>
            {/* Top-Level Mode Switcher: School/Date Schedules vs Content Library */}
            <div className="flex shrink-0 rounded-xl bg-slate-100 p-1 border border-slate-200/80 text-xs font-semibold">
              <button
                onClick={() => setStudioMode('schedules')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  studioMode === 'schedules'
                    ? 'bg-[#02A2EC] text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <School className="w-3.5 h-3.5 whitespace-nowrap shrink-0" />
                학교·날짜별 편성 ({schedules.length})
              </button>
              <button
                onClick={() => setStudioMode('library')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  studioMode === 'library'
                    ? 'bg-[#02A2EC] text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Library className="w-3.5 h-3.5 whitespace-nowrap shrink-0" />
                컨텐츠 라이브러리 ({lessons.length})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={downloadLessonExcelTemplate}
              title="이론·루브릭·퀴즈·회로규칙을 한 번에 작성해 올릴 수 있는 엑셀(CSV) 양식 다운로드"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F]/60 text-emerald-700 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 whitespace-nowrap shrink-0" />
              엑셀 양식
            </button>
            <label
              title="작성한 엑셀(CSV) 양식을 현재 선택된 차시에 한 번에 반영합니다"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5 whitespace-nowrap shrink-0" />
              엑셀 업로드
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadExcelCsv(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              onClick={handleExportAll}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium"
              title="전체 컨텐츠 JSON 백업"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <label
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
              title="JSON 커리큘럼 불러오기"
            >
              <Upload className="w-3.5 h-3.5" />
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) f.text().then(handleImportAll);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODE A: School & Date Class Schedule Organizer */}
        {studioMode === 'schedules' ? (
          <div className="flex flex-1 overflow-hidden">
            {/* Left List: School / Date Classes */}
            <div className="w-72 border-r border-slate-200/80 bg-slate-50/70 flex flex-col shrink-0">
              <div className="p-3 border-b border-slate-200/80">
                <button
                  onClick={handleCreateSchedule}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />새 학교·날짜 수업 추가
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {schedules.map((s) => {
                  const isEditing = targetSchedule?.id === s.id;
                  const isActiveNow = activeScheduleId === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setEditingScheduleId(s.id)}
                      className={`p-3 rounded-xl cursor-pointer border transition-colors ${
                        isEditing
                          ? 'bg-[#E0F5FE]/60 border-[#02A2EC]/50 text-[#0F172A]'
                          : 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                            <Calendar className="w-3 h-3 text-[#02A2EC]" />
                            <span>{s.date}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#0284C7] font-bold">
                              교실 {s.roomCode}
                            </span>
                            {isActiveNow && (
                              <span className="px-1.5 py-0.5 rounded bg-[#2DD48F] text-[#0F172A] font-bold">
                                진행 중
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-[#0F172A] truncate mt-1">
                            {s.schoolName} · {s.classGroup}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSchedule(s.id);
                          }}
                          title="수업 일정 삭제"
                          className="p-1 rounded text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1.5">
                        조립된 차시 {s.lessonIds.length}개
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Editor: Configure selected school/date session */}
            <div className="flex-1 overflow-y-auto p-5 text-xs bg-white">
              {!targetSchedule ? (
                <div className="h-full flex items-center justify-center text-slate-400">
                  좌측에서 [+ 새 학교·날짜 수업 추가]를 눌러 수업을 편성해 보세요.
                </div>
              ) : (
                <div className="space-y-5 max-w-4xl">
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#E0F5FE]/60 border border-[#02A2EC]/30">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A]">
                        {targetSchedule.schoolName} ({targetSchedule.classGroup}) — {targetSchedule.date}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        전용 교실 코드 <strong className="text-[#0284C7]">{targetSchedule.roomCode}</strong>로 학생 기록이 학교·날짜별로 분리 저장됩니다.
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        onActivateSchedule(targetSchedule);
                        onClose();
                      }}
                      disabled={targetSchedule.lessonIds.length === 0}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold shrink-0 disabled:opacity-40 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />이 수업 시작
                    </button>
                  </div>

                  {/* School / Date / Class / Room Code fields */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">학교 / 기관명</label>
                      <input
                        value={targetSchedule.schoolName}
                        onChange={(e) => patchSchedule({ schoolName: e.target.value })}
                        placeholder="예: 한빛중학교"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">학년·반 / 대상</label>
                      <input
                        value={targetSchedule.classGroup}
                        onChange={(e) => patchSchedule({ classGroup: e.target.value })}
                        placeholder="예: 2학년 3반"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">수업 날짜</label>
                      <input
                        type="date"
                        value={targetSchedule.date}
                        onChange={(e) => patchSchedule({ date: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] font-mono focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">전용 교실 코드</label>
                      <input
                        value={targetSchedule.roomCode}
                        onChange={(e) => patchSchedule({ roomCode: e.target.value.trim() })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0284C7] font-mono font-bold focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* Assemble Lesson Flow for THIS School & Date */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Available Content Library */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <h4 className="font-bold text-[#0F172A]">1. 컨텐츠 라이브러리에서 차시 선택</h4>
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {lessons.map((l) => {
                          const checked = targetSchedule.lessonIds.includes(l.id);
                          return (
                            <button
                              key={l.id}
                              onClick={() => handleToggleScheduleLesson(l.id)}
                              className={`w-full text-left p-2 rounded-lg border flex items-center gap-2 transition-colors ${
                                checked
                                  ? 'bg-[#E0F5FE]/70 border-[#02A2EC]/50 text-[#0F172A]'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                              }`}
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-[#02A2EC] shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[10px] text-slate-400 truncate">
                                  {l.courseName || '기본 코스'}
                                </div>
                                <div
                                  title={l.title}
                                  className="font-semibold line-clamp-2 leading-snug break-keep"
                                >
                                  {l.title}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Assembled Flow Order */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <h4 className="font-bold text-[#0F172A]">
                        2. 학생 진행 순서 ({targetSchedule.lessonIds.length}개)
                      </h4>
                      {targetSchedule.lessonIds.length === 0 ? (
                        <p className="text-slate-400 py-6 text-center">
                          왼쪽에서 오늘 수업에 쓸 차시를 체크해 주세요.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-64 overflow-y-auto">
                          {targetSchedule.lessonIds.map((lid, idx) => {
                            const l = lessons.find((x) => x.id === lid);
                            if (!l) return null;
                            return (
                              <div
                                key={lid}
                                className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="w-5 h-5 rounded-full bg-[#E0F5FE] text-[#0284C7] font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <span
                                    title={l.title}
                                    className="font-semibold text-[#0F172A] line-clamp-2 leading-snug break-keep"
                                  >
                                    {l.title}
                                  </span>
                                </div>
                                <div className="flex items-center shrink-0">
                                  <button
                                    onClick={() => handleMoveScheduleLesson(idx, -1)}
                                    disabled={idx === 0}
                                    className="p-1 text-slate-400 hover:text-[#0F172A] disabled:opacity-25"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleMoveScheduleLesson(idx, 1)}
                                    disabled={idx === targetSchedule.lessonIds.length - 1}
                                    className="p-1 text-slate-400 hover:text-[#0F172A] disabled:opacity-25"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Modular Activity Blocks Toggle for THIS Class Session */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <h4 className="font-bold text-[#0F172A]">
                      3. 학생에게 열 활동 블록 (필요한 블록만 ON)
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {ALL_MODULES.map((m) => {
                        const currentMods =
                          targetSchedule.enabledModules || ALL_MODULES.map((x) => x.key);
                        const isOn = currentMods.includes(m.key);
                        return (
                          <button
                            key={m.key}
                            onClick={() => {
                              const nextMods = isOn
                                ? currentMods.filter((k) => k !== m.key)
                                : [...currentMods, m.key];
                              if (nextMods.length === 0) return;
                              patchSchedule({ enabledModules: nextMods });
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                              isOn
                                ? 'bg-[#E0F5FE] border-[#02A2EC]/50 text-[#0284C7]'
                                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
                            }`}
                          >
                            {isOn ? '✓ ' : '+ '}
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">수업 메모 (시간표·준비물 등)</label>
                    <input
                      value={targetSchedule.memo || ''}
                      onChange={(e) => patchSchedule({ memo: e.target.value })}
                      placeholder="예: 2차시 블록수업 / LED 확장 미션 중심"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
        /* MODE B: Content Library Editor */
        <div className="flex flex-1 overflow-hidden">
          {/* Left sidebar: list of prepared lessons */}
          <div className="w-72 border-r border-slate-200/80 bg-slate-50/70 flex flex-col shrink-0">
            <div className="p-3 border-b border-slate-200/80">
              <button
                onClick={() => {
                  setDeriveSourceId(target?.id || lessons[0]?.id || '');
                  setShowCreateModal((v) => !v);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-xs transition-colors"
              >
                <Plus className="w-4 h-4" />새 모듈 만들기
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              <div className="px-1.5 py-1 text-[10px] text-slate-500">
                체크된 모듈만 오늘의 학생 학습 흐름에 순서대로 노출됩니다.
              </div>
              {lessons.map((l, idx) => {
                const active = l.id === target.id;
                const enabled = l.enabledInFlow !== false;
                const mType: ModuleType = l.moduleType || 'lesson';
                const mMeta = MODULE_TYPE_META[mType];
                return (
                  <div
                    key={l.id}
                    onClick={() => {
                      setEditingId(l.id);
                      onSelectLesson(l.id);
                      setShowCreateModal(false);
                    }}
                    className={`p-2.5 rounded-xl cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#E0F5FE]/60 border-[#02A2EC]/50 text-[#0F172A]'
                        : enabled
                        ? 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                        : 'bg-slate-100/70 border-slate-200/60 text-slate-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleEnabled(l.id);
                          }}
                          title={enabled ? '오늘 수업 흐름에서 숨기기' : '오늘 수업 흐름에 포함하기'}
                          className="text-[#02A2EC] hover:text-[#0284C7] shrink-0"
                        >
                          {enabled ? (
                            <CheckSquare className="w-3.5 h-3.5" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-300" />
                          )}
                        </button>
                        <span
                          className={`px-1.5 py-0.2 rounded border text-[9px] font-bold shrink-0 ${mMeta.badgeClass}`}
                        >
                          {mMeta.shortLabel}
                        </span>
                        <span className="text-[10px] text-[#0284C7] font-semibold truncate">
                          {l.courseName || '기본 코스'}
                        </span>
                      </div>
                      <div className="flex items-center shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveLesson(idx, -1);
                          }}
                          disabled={idx === 0}
                          title="순서 위로"
                          className="p-0.5 rounded text-slate-400 hover:text-[#0F172A] disabled:opacity-25"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveLesson(idx, 1);
                          }}
                          disabled={idx === lessons.length - 1}
                          title="순서 아래로"
                          className="p-0.5 rounded text-slate-400 hover:text-[#0F172A] disabled:opacity-25"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteLesson(l.id);
                          }}
                          title="수업 삭제"
                          className="p-0.5 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div
                      title={l.title}
                      className="text-xs font-bold text-[#0F172A] line-clamp-2 leading-snug break-keep mt-1.5"
                    >
                      {l.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-slate-500">
                      <span>규칙 {(l.rules || []).length}</span>
                      <span>·</span>
                      <span>이론 {(l.theory || []).length}</span>
                      <span>·</span>
                      <span>퀴즈 {(l.quiz || []).length}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Editor */}
          <div className="flex-1 flex flex-col overflow-hidden bg-white">
            {/* Status Banner (canvas edit return OR local template/file import) */}
            {(statusBanner || localBanner) && (
              <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-800">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  {localBanner || statusBanner}
                </span>
                <button
                  onClick={() => {
                    setLocalBanner(null);
                    onClearStatusBanner?.();
                  }}
                  className="p-0.5 rounded hover:bg-emerald-100 text-emerald-700"
                  title="닫기"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* New Module Creation Panel (Blank Preset OR Derive from Existing Module) */}
            {showCreateModal ? (
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs bg-slate-50/40">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#02A2EC]" />새 모듈 만들기
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      기존 모듈을 바탕으로 미션·자유 실습·프로젝트를 빠르게 만들거나, 빈 템플릿에서 새로 시작하세요.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-medium"
                  >
                    닫기
                  </button>
                </div>

                {/* Creation Mode Switch */}
                <div className="inline-flex p-1 rounded-xl bg-slate-200/70 gap-1">
                  <button
                    onClick={() => setCreateTab('derive')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      createTab === 'derive'
                        ? 'bg-white text-[#0284C7] shadow-sm'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    기존 모듈에서 가져오기 (추천)
                  </button>
                  <button
                    onClick={() => setCreateTab('blank')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      createTab === 'blank'
                        ? 'bg-white text-[#0284C7] shadow-sm'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    빈 템플릿으로 새로 시작
                  </button>
                </div>

                {createTab === 'derive' ? (
                  <div className="space-y-4 max-w-3xl">
                    <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                      <label className="block text-[11px] font-bold text-[#0F172A]">
                        1. 바탕이 될 기존 모듈 선택
                      </label>
                      <select
                        value={deriveSourceId}
                        onChange={(e) => setDeriveSourceId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] font-medium focus:outline-none focus:border-[#02A2EC]"
                      >
                        {lessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            [{MODULE_TYPE_META[l.moduleType || 'lesson'].shortLabel}] {l.title} (규칙{' '}
                            {(l.rules || []).length}개)
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500">
                        선택한 모듈의 회로·코드·부품 구성을 자동으로 가져온 뒤, 원하는 성격의 모듈로 변환해 바로 편집할 수 있습니다.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-[#0F172A]">
                        2. 어떤 모듈로 만들까요?
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          onClick={() => handleDeriveFromExisting('mission')}
                          className="text-left p-4 rounded-xl bg-white hover:bg-amber-50/50 border border-slate-200 hover:border-amber-300 transition-all space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-amber-800">
                            <Target className="w-4 h-4 text-amber-600" />
                            미션으로 이어 만들기
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            원본의 <strong>정답 회로를 시작 회로</strong>로 깔아 줍니다. 강사는 추가할 부품·배선 1개만 더 연결해 미션을 완성하세요.
                          </p>
                        </button>

                        <button
                          onClick={() => handleDeriveFromExisting('free-lab')}
                          className="text-left p-4 rounded-xl bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 transition-all space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                            <Wrench className="w-4 h-4 text-emerald-600" />
                            자유 실습 모드로 변환
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            원본 회로·코드를 가져오되 <strong>자동 채점을 끄고 전체 부품을 개방</strong>해 자유롭게 실험하도록 만듭니다.
                          </p>
                        </button>

                        <button
                          onClick={() => handleDeriveFromExisting('project')}
                          className="text-left p-4 rounded-xl bg-white hover:bg-violet-50/50 border border-slate-200 hover:border-violet-300 transition-all space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-violet-800">
                            <FolderKanban className="w-4 h-4 text-violet-600" />
                            프로젝트로 변환
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            원본 완성 회로를 바탕으로 <strong>프로젝트 주제·조건 안내</strong>를 추가해 종합 작품 단계로 만듭니다.
                          </p>
                        </button>

                        <button
                          onClick={() => handleDeriveFromExisting('copy')}
                          className="text-left p-4 rounded-xl bg-white hover:bg-sky-50/50 border border-slate-200 hover:border-sky-300 transition-all space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5 font-bold text-sky-800">
                            <Copy className="w-4 h-4 text-sky-600" />
                            그대로 복제해서 편집
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            이론·회로·코드·퀴즈를 원본 그대로 복제한 뒤 필요한 부분만 수정합니다.
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-w-3xl">
                    {[
                      {
                        key: 'lesson' as const,
                        title: '기본 실습 모듈',
                        badge: '이론 · 회로 · 코드 · 퀴즈',
                        desc: '강사와 함께 개념을 배우고 회로를 연결·실행해 보는 표준 차시',
                        color: 'hover:border-sky-300 hover:bg-sky-50/40',
                      },
                      {
                        key: 'mission' as const,
                        title: '미션 과제 모듈',
                        badge: '회로 · 코드 · 자동 채점',
                        desc: '학생이 스스로 조건에 맞게 회로를 완성하고 배선 판별(%)을 확인',
                        color: 'hover:border-amber-300 hover:bg-amber-50/40',
                      },
                      {
                        key: 'free-lab' as const,
                        title: '자유 실습 모드',
                        badge: '채점 없음 · 전체 부품 개방',
                        desc: '정답 없이 브레드보드와 코드를 자유롭게 실험하는 샌드박스',
                        color: 'hover:border-emerald-300 hover:bg-emerald-50/40',
                      },
                      {
                        key: 'project' as const,
                        title: '프로젝트 모듈',
                        badge: '주제 안내 · 종합 제작',
                        desc: '학생이 주제와 조건에 맞춰 나만의 회로를 설계·구현하는 종합 단계',
                        color: 'hover:border-violet-300 hover:bg-violet-50/40',
                      },
                      {
                        key: 'theory-quiz' as const,
                        title: '이론 · 퀴즈 전용',
                        badge: '이론 · 퀴즈',
                        desc: '회로 배선 없이 영상·슬라이드 설명과 개념 퀴즈로 구성된 모듈',
                        color: 'hover:border-indigo-300 hover:bg-indigo-50/40',
                      },
                    ].map((item) => (
                      <button
                        key={item.key}
                        onClick={() => handleCreateFromPreset(item.key)}
                        className={`text-left p-4 rounded-xl bg-white border border-slate-200 transition-all space-y-1.5 ${item.color}`}
                      >
                        <div className="font-bold text-[#0F172A]">{item.title}</div>
                        <div className="text-[10px] font-semibold text-[#0284C7]">{item.badge}</div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{item.desc}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (() => {
              const targetBlocks = getEffectiveBlocks(target);
              const visibleTabs: Array<[StudioSectionTab, string]> = [
                ['basic', '기본 정보'],
                ...(targetBlocks.circuit || targetBlocks.mission
                  ? ([['circuit', `회로·미션 (${(target.rules || []).length})`]] as Array<
                      [StudioSectionTab, string]
                    >)
                  : []),
                ...(targetBlocks.code
                  ? ([['code', '시작 코드']] as Array<[StudioSectionTab, string]>)
                  : []),
                ...(targetBlocks.theory
                  ? ([['theory', `수업 이론 (${theoryList.length})`]] as Array<
                      [StudioSectionTab, string]
                    >)
                  : []),
                ...(targetBlocks.quiz
                  ? ([['quiz', `퀴즈 (${quizList.length})`]] as Array<[StudioSectionTab, string]>)
                  : []),
                ['rubric', `루브릭 (${rubricList.length})`],
              ];
              const activeSectionTab: StudioSectionTab = visibleTabs.some(
                ([k]) => k === sectionTab
              )
                ? sectionTab
                : 'basic';

              const handleImportInoFile = async (file: File) => {
                try {
                  const text = await file.text();
                  patchTarget({ exampleCode: text.replace(/^\uFEFF/, '') });
                  setLocalBanner(`'${file.name}' 코드 파일을 불러왔습니다.`);
                } catch {
                  alert('코드 파일을 읽는 중 오류가 발생했습니다.');
                }
              };

              const handleDownloadInoFile = () => {
                const safeName = (target.title || 'sketch').replace(/[\\/:*?"<>|]/g, '_');
                const blob = new Blob([target.exampleCode || ''], {
                  type: 'text/plain;charset=utf-8',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${safeName}.ino`;
                a.click();
                URL.revokeObjectURL(url);
              };

              const handleImportCircuitFromLesson = (kind: 'initial' | 'answer') => {
                const src = lessons.find((l) => l.id === importSourceId);
                if (!src) return;
                const cloned: Lesson = JSON.parse(JSON.stringify(src));
                if (kind === 'initial') {
                  patchTarget({
                    availablePartTypes: Array.from(
                      new Set([...(target.availablePartTypes || []), ...(cloned.availablePartTypes || [])])
                    ),
                    initialParts: cloned.initialParts || [],
                    initialWires: cloned.initialWires || [],
                  });
                  setLocalBanner(`'${src.title}'의 시작 회로를 가져왔습니다.`);
                } else {
                  const answerWires =
                    cloned.answerWires && cloned.answerWires.length > 0
                      ? cloned.answerWires
                      : cloned.initialWires || [];
                  patchTarget({
                    availablePartTypes: Array.from(
                      new Set([...(target.availablePartTypes || []), ...(cloned.availablePartTypes || [])])
                    ),
                    initialParts: cloned.initialParts || [],
                    answerParts: cloned.answerParts,
                    answerWires,
                    rules: target.moduleType === 'free-lab' ? [] : cloned.rules || [],
                  });
                  setLocalBanner(
                    `'${src.title}'의 정답 회로와 채점 규칙(${
                      target.moduleType === 'free-lab' ? 0 : (cloned.rules || []).length
                    }개)을 가져왔습니다.`
                  );
                }
              };

              const handleUploadTheoryDoc = async (file: File) => {
                try {
                  const lines = await readDocumentLines(file);
                  const parsed = parseTheoryDocument(lines);
                  if (parsed.length === 0) {
                    alert('문서에서 [이론] 항목을 찾지 못했습니다. 템플릿 양식을 확인해 주세요.');
                    return;
                  }
                  patchTarget({ theory: [...theoryList, ...parsed] });
                  setLocalBanner(`'${file.name}'에서 이론 카드 ${parsed.length}개를 불러왔습니다.`);
                } catch (err) {
                  alert(err instanceof Error ? err.message : '문서 파싱 중 오류가 발생했습니다.');
                }
              };

              const handleUploadMissionDoc = async (file: File) => {
                try {
                  const lines = await readDocumentLines(file);
                  const parsed = parseMissionDocument(lines);
                  if (!parsed.title && !parsed.description && !parsed.hintSection) {
                    alert('문서에서 [미션] 항목(제목/목표/힌트)을 찾지 못했습니다.');
                    return;
                  }
                  patchTarget({
                    ...(parsed.title ? { title: parsed.title } : {}),
                    ...(parsed.subtitle ? { subtitle: parsed.subtitle } : {}),
                    ...(parsed.description ? { description: parsed.description } : {}),
                    ...(parsed.hintSection
                      ? { theory: [...theoryList, parsed.hintSection] }
                      : {}),
                  });
                  setLocalBanner(`'${file.name}'에서 미션 내용을 불러왔습니다.`);
                } catch (err) {
                  alert(err instanceof Error ? err.message : '문서 파싱 중 오류가 발생했습니다.');
                }
              };

              const handleUploadQuizDoc = async (file: File) => {
                try {
                  const lines = await readDocumentLines(file);
                  const parsed = parseQuizDocument(lines);
                  if (parsed.length === 0) {
                    alert('문서에서 퀴즈 문항(Q. / 1)~4))을 찾지 못했습니다. 템플릿 양식을 확인해 주세요.');
                    return;
                  }
                  patchTarget({ quiz: [...quizList, ...parsed] });
                  setLocalBanner(`'${file.name}'에서 퀴즈 ${parsed.length}문항을 불러왔습니다.`);
                } catch (err) {
                  alert(err instanceof Error ? err.message : '문서 파싱 중 오류가 발생했습니다.');
                }
              };

              return (
            <>
            {/* Sub-tabs (automatically filtered by enabledBlocks ON/OFF!) */}
            <div className="px-5 pt-3 border-b border-slate-200/80 flex items-center justify-between gap-2 bg-slate-50/50">
              <div className="flex flex-wrap gap-1 text-xs font-semibold">
                {visibleTabs.map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setSectionTab(key)}
                    className={`px-3 py-2 rounded-t-lg border-b-2 transition-colors ${
                      activeSectionTab === key
                        ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                        : 'border-transparent text-slate-500 hover:text-[#0F172A]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={handleDuplicateLesson}
                className="flex items-center gap-1 px-2.5 py-1 mb-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-medium shrink-0"
              >
                <Copy className="w-3 h-3" />복제
              </button>
            </div>

            {/* Editor Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {activeSectionTab === 'basic' && (() => {
                const currentType: ModuleType = target.moduleType || 'lesson';
                const blocks = getEffectiveBlocks(target);
                return (
                <div className="space-y-4 max-w-2xl">
                  {/* Module Type Picker */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">모듈 유형</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['lesson', 'mission', 'free-lab', 'project'] as ModuleType[]).map((mt) => {
                        const meta = MODULE_TYPE_META[mt];
                        const active = currentType === mt;
                        return (
                          <button
                            key={mt}
                            onClick={() => {
                              const nextPatch: Partial<Lesson> = { moduleType: mt };
                              if (mt === 'free-lab') {
                                nextPatch.enabledBlocks = {
                                  ...blocks,
                                  circuit: true,
                                  code: true,
                                  mission: false,
                                };
                              }
                              patchTarget(nextPatch);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-[#E0F5FE]/70 border-[#02A2EC] ring-1 ring-[#02A2EC]/30'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="font-bold text-[#0F172A] text-[11px]">{meta.label}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{meta.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-module Enabled Blocks */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="text-[11px] font-bold text-[#0F172A]">
                      이 모듈에서 사용할 구성 요소 (ON / OFF)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ['theory', '📖 이론'],
                          ['circuit', '🔌 회로 캔버스'],
                          ['code', '💻 코드 · 시리얼'],
                          ['mission', '✅ 미션 (자동 채점)'],
                          ['quiz', '📝 퀴즈'],
                        ] as Array<[keyof LessonEnabledBlocks, string]>
                      ).map(([k, label]) => {
                        const isOn = blocks[k];
                        return (
                          <button
                            key={k}
                            onClick={() =>
                              patchTarget({
                                enabledBlocks: {
                                  ...blocks,
                                  [k]: !isOn,
                                },
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                              isOn
                                ? 'bg-[#E0F5FE] border-[#02A2EC]/50 text-[#0284C7]'
                                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
                            }`}
                          >
                            {isOn ? '✓ ' : '+ '}
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">코스 / 단원명</label>
                      <input
                        value={target.courseName || ''}
                        onChange={(e) => patchTarget({ courseName: e.target.value })}
                        placeholder="예: 피지컬 코딩 기초"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">모듈 제목</label>
                      <input
                        value={target.title}
                        onChange={(e) => patchTarget({ title: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">부제목 (한 줄 요약)</label>
                    <input
                      value={target.subtitle}
                      onChange={(e) => patchTarget({ subtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">학생 활동 안내문</label>
                    <textarea
                      rows={3}
                      value={target.description}
                      onChange={(e) => patchTarget({ description: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] resize-none focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                    />
                  </div>

                  {currentType === 'project' && (
                    <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200 space-y-1.5">
                      <label className="block text-[11px] font-bold text-violet-900">
                        프로젝트 주제 · 조건 안내 (학생 화면에 강조 표시)
                      </label>
                      <textarea
                        rows={4}
                        value={target.projectPrompt || ''}
                        onChange={(e) => patchTarget({ projectPrompt: e.target.value })}
                        placeholder="예: 1) 자신만의 조건을 정하세요. 2) 센서 1개와 출력 2개를 조합하세요."
                        className="w-full px-3 py-2 rounded-lg bg-white border border-violet-200 text-[#0F172A] resize-none focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  )}
                </div>
                );
              })()}

              {activeSectionTab === 'circuit' && (() => {
                const isFreeLab = target.moduleType === 'free-lab';
                const currentRules: ConnectionRule[] = target.rules || [];
                const availParts = target.availablePartTypes || [];
                return (
                <div className="space-y-4 max-w-3xl">
                  {/* Import Circuit from Another Module */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="font-bold text-[#0F172A] text-[11px]">
                      다른 모듈에서 회로 불러오기
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={importSourceId}
                        onChange={(e) => setImportSourceId(e.target.value)}
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A]"
                      >
                        {lessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title} (부품 {(l.initialParts || []).length} · 규칙 {(l.rules || []).length})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleImportCircuitFromLesson('initial')}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]"
                      >
                        시작 회로 복사
                      </button>
                      <button
                        onClick={() => handleImportCircuitFromLesson('answer')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] font-semibold text-[11px]"
                      >
                        정답 회로·규칙 복사
                      </button>
                    </div>
                  </div>

                  {/* Mission Document Template & Online 1-Click Templates */}
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-amber-900 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-amber-600" />
                        미션 템플릿 (온라인 작성 · Word 문서 양식)
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => void downloadMissionDocxTemplate(target)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 font-semibold text-[11px]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          미션 양식 받기 (.docx)
                        </button>
                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          문서 올리기 (.docx / .txt)
                          <input
                            type="file"
                            accept=".docx,.txt,.md"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadMissionDoc(f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] text-amber-800 font-medium mr-1">온라인 빠른 적용:</span>
                      <button
                        onClick={() => {
                          patchTarget({
                            moduleType: 'mission',
                            description:
                              '기존 완성 회로에 [부품명]을 [핀 번호]에 추가로 연결하고, [코드 실행]으로 동작을 확인해 보세요.',
                          });
                          setLocalBanner('부품 추가 미션 템플릿을 적용했습니다. 기본 정보 탭에서 세부 내용을 다듬어 보세요.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]"
                      >
                        + 부품 추가 미션
                      </button>
                      <button
                        onClick={() => {
                          patchTarget({
                            moduleType: 'mission',
                            description:
                              '회로는 그대로 두고, 코드에서 [기준값/대기 시간]을 수정해 원하는 조건으로 동작시켜 보세요.',
                          });
                          setLocalBanner('코드 수정 미션 템플릿을 적용했습니다.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]"
                      >
                        + 코드 수정 미션
                      </button>
                      <button
                        onClick={() => {
                          patchTarget({
                            moduleType: 'mission',
                            description:
                              '[도전 과제] 기본 미션을 완성했다면 [추가 LED/부저 알림] 기능까지 직접 확장해 보세요.',
                          });
                          setLocalBanner('도전 확장 미션 템플릿을 적용했습니다.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]"
                      >
                        + 도전 확장 미션
                      </button>
                    </div>
                  </div>

                  {/* Visual Canvas Authoring Card */}
                  <div className="p-4 rounded-xl bg-[#E0F5FE]/50 border border-[#02A2EC]/30 space-y-3">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <h4 className="font-bold text-[#0F172A] flex items-center gap-1.5 text-xs">
                          <Cpu className="w-4 h-4 text-[#02A2EC]" />
                          캔버스에서 직접 회로 만들기
                        </h4>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          버튼을 누르면 스튜디오가 잠시 닫히고 캔버스 상단에 편집 바가 나타납니다. 배선을 마친 뒤 저장하면 이 화면으로 바로 돌아옵니다.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-600">
                        <span className="px-2 py-1 rounded-lg bg-white border border-slate-200">
                          시작 부품 <strong>{(target.initialParts || []).length}</strong>
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-white border border-slate-200">
                          시작 배선 <strong>{(target.initialWires || []).length}</strong>
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-white border border-slate-200">
                          정답 배선 <strong>{(target.answerWires || []).length}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        onClick={() => onStartCanvasEdit?.(target.id, 'initial')}
                        disabled={!onStartCanvasEdit}
                        className="p-3 rounded-xl bg-white hover:bg-slate-50 border border-[#02A2EC]/40 text-left transition-colors disabled:opacity-50"
                      >
                        <div className="font-bold text-[#0284C7] text-xs">
                          1) 캔버스에서 시작 회로 편집 →
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          학생이 모듈을 열었을 때 미리 놓여 있을 부품과 초기 배선을 설정합니다.
                        </div>
                      </button>

                      <button
                        onClick={() => onStartCanvasEdit?.(target.id, 'answer')}
                        disabled={!onStartCanvasEdit}
                        className="p-3 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-left transition-colors disabled:opacity-50"
                      >
                        <div className="font-bold text-xs">
                          2) 캔버스에서 정답 회로 편집 (+자동 채점) →
                        </div>
                        <div className="text-[11px] text-sky-100 mt-0.5">
                          완성 배선을 저장하면 브레드보드·저항 경유까지 추적해 채점 규칙이 자동 생성됩니다.
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Available Parts Picker */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-[#0F172A]">
                        학생 부품함에 열어줄 부품 ({availParts.length}개 선택)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => patchTarget({ availablePartTypes: ALL_BUILTIN_PART_TYPES })}
                          className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700"
                        >
                          전체 선택
                        </button>
                        <button
                          onClick={() => patchTarget({ availablePartTypes: DEFAULT_KIT_PART_TYPES })}
                          className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700"
                        >
                          스마트팜 기본 키트
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {BUILTIN_PARTS.map((p) => {
                        const checked = availParts.includes(p.type);
                        return (
                          <button
                            key={p.type}
                            onClick={() => {
                              const next = checked
                                ? availParts.filter((t) => t !== p.type)
                                : [...availParts, p.type];
                              patchTarget({ availablePartTypes: next });
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] flex items-center gap-1.5 transition-colors ${
                              checked
                                ? 'bg-white border-[#02A2EC]/50 text-[#0F172A] font-medium'
                                : 'bg-slate-100/70 border-slate-200/60 text-slate-400'
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-[#02A2EC] shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            )}
                            <span className="truncate">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Auto-generated Connection Rules List */}
                  <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#0F172A]">
                          자동 배선 채점 규칙 ({currentRules.length}개)
                        </span>
                        {isFreeLab && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                            자유 실습 모드에서는 채점 미사용
                          </span>
                        )}
                      </div>
                      {currentRules.length > 0 && (
                        <button
                          onClick={() => patchTarget({ rules: [] })}
                          className="text-[11px] text-rose-500 hover:underline font-medium"
                        >
                          규칙 전체 비우기
                        </button>
                      )}
                    </div>

                    {currentRules.length === 0 ? (
                      <p className="text-[11px] text-slate-500 py-3 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                        등록된 채점 규칙이 없습니다. 위의{' '}
                        <strong className="text-[#0F172A]">[캔버스에서 정답 회로 편집 (+자동 채점)]</strong>으로 배선을 저장하면 자동으로 생성됩니다.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {currentRules.map((rule, idx) => (
                          <div
                            key={rule.id}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-[#0284C7]">규칙 {idx + 1}</span>
                              <button
                                onClick={() =>
                                  patchTarget({
                                    rules: currentRules.filter((r) => r.id !== rule.id),
                                  })
                                }
                                className="text-slate-400 hover:text-rose-500 p-0.5"
                                title="규칙 삭제"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <input
                              value={rule.description}
                              onChange={(e) =>
                                patchTarget({
                                  rules: currentRules.map((r) =>
                                    r.id === rule.id ? { ...r, description: e.target.value } : r
                                  ),
                                })
                              }
                              placeholder="규칙 설명"
                              className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-200 text-[#0F172A] font-medium"
                            />
                            <input
                              value={rule.hint}
                              onChange={(e) =>
                                patchTarget({
                                  rules: currentRules.map((r) =>
                                    r.id === rule.id ? { ...r, hint: e.target.value } : r
                                  ),
                                })
                              }
                              placeholder="미연결 시 학생에게 보여줄 힌트"
                              className="w-full px-2.5 py-1.5 rounded bg-white border border-slate-200 text-slate-600 text-[11px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                );
              })()}

              {activeSectionTab === 'code' && (
                <div className="space-y-3 max-w-3xl">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <Code2 className="w-4 h-4 text-[#02A2EC]" />
                        학생 시작 코드 (예제 / 스타터 코드)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        아두이노 <code>.ino</code> 파일을 올리거나, 다른 모듈·현재 에디터에서 코드를 바로 가져올 수 있습니다.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-[11px] cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        .ino 파일 올리기
                        <input
                          type="file"
                          accept=".ino,.txt,.cpp,.c"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleImportInoFile(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        onClick={handleDownloadInoFile}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-[11px] transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .ino 받기
                      </button>
                      {currentEditorCode !== undefined && (
                        <button
                          onClick={() => {
                            patchTarget({ exampleCode: currentEditorCode });
                            setLocalBanner('현재 워크스페이스 코드 에디터 내용을 가져왔습니다.');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] border border-[#02A2EC]/40 font-semibold text-[11px] transition-colors"
                        >
                          현재 에디터 가져오기
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Import Code from Another Module */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-700 shrink-0">
                      다른 모듈 코드 불러오기:
                    </span>
                    <select
                      value={importSourceId}
                      onChange={(e) => setImportSourceId(e.target.value)}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A]"
                    >
                      {lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => {
                        const src = lessons.find((l) => l.id === importSourceId);
                        if (!src) return;
                        patchTarget({ exampleCode: src.exampleCode });
                        setLocalBanner(`'${src.title}'의 시작 코드를 가져왔습니다.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[#0284C7] font-semibold text-[11px]"
                    >
                      코드 복사
                    </button>
                  </div>

                  <textarea
                    rows={16}
                    value={target.exampleCode}
                    onChange={(e) => patchTarget({ exampleCode: e.target.value })}
                    spellCheck={false}
                    className="w-full p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed border border-slate-700 focus:outline-none focus:border-[#02A2EC]"
                  />
                </div>
              )}

              {activeSectionTab === 'theory' && (
                <div className="space-y-4">
                  {/* Theory Document Template Bar (.docx download / upload) */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                      <FileText className="w-4 h-4 text-[#02A2EC]" />
                      이론 문서 템플릿 (Word · 텍스트)
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => void downloadTheoryDocxTemplate(target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        이론 양식 받기 (.docx)
                      </button>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-[11px] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        이론 문서 올리기 (.docx / .txt)
                        <input
                          type="file"
                          accept=".docx,.txt,.md"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadTheoryDoc(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* PDF / PPTX / Google Slides Linker */}
                  <div className="p-3.5 rounded-xl bg-[#E0F5FE]/50 border border-[#02A2EC]/30 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-bold text-[#0F172A] flex items-center gap-1.5">
                        <Presentation className="w-4 h-4 text-[#02A2EC]" />
                        유튜브 · 영상 · PDF · PPTX · 구글 슬라이드 연결
                      </span>
                      <label className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#02A2EC]/40 text-[#0284C7] font-semibold cursor-pointer">
                        <FileUp className="w-3.5 h-3.5" />
                        내 PC 파일 올리기 (PDF / PPTX / MP4)
                        <input
                          type="file"
                          accept=".pdf,.pptx,.mp4,.webm,.mov"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadLocalMedia(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        value={mediaKind}
                        onChange={(e) => setMediaKind(e.target.value as TheoryMedia['kind'])}
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A]"
                      >
                        <option value="youtube">유튜브 영상 URL</option>
                        <option value="google-slides">구글 슬라이드 URL</option>
                        <option value="pdf">PDF URL</option>
                        <option value="pptx">PPTX 공개 URL</option>
                        <option value="video">동영상(MP4) URL</option>
                      </select>
                      <input
                        value={mediaTitle}
                        onChange={(e) => setMediaTitle(e.target.value)}
                        placeholder="자료 제목 (예: 1차시 안내 영상)"
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A]"
                      />
                      <input
                        value={mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        placeholder="https://youtu.be/... 또는 구글 슬라이드 링크"
                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A] font-mono"
                      />
                      <button
                        onClick={handleAddMediaUrl}
                        className="sm:col-span-2 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold"
                      >
                        + 연결
                      </button>
                    </div>

                    {mediaList.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {mediaList.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E0F5FE] text-[#0284C7] font-semibold shrink-0">
                                {m.kind === 'google-slides' ? 'Google Slides' : m.kind.toUpperCase()}
                              </span>
                              <span className="font-semibold text-[#0F172A] truncate">{m.title}</span>
                              <span className="text-slate-400 truncate">{m.url}</span>
                            </div>
                            <button
                              onClick={() =>
                                patchTarget({
                                  theoryMedia: mediaList.filter((x) => x.id !== m.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[#0F172A] font-bold flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#02A2EC]" />
                      학생 [이론] 탭에 표시되는 개념 카드
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() =>
                          patchTarget({
                            theory: [
                              ...theoryList,
                              {
                                id: `t-${Date.now()}`,
                                title: `${theoryList.length + 1}. [부품명] 원리와 배선`,
                                body: '• 역할: \n• 연결: (+) → D__, (−) → GND\n• 주의: 극성과 보호 저항(220Ω)을 확인하세요.',
                                tip: '캔버스에서 부품을 클릭한 뒤 F 키로 좌우 반전할 수 있습니다.',
                              },
                            ],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[11px]"
                      >
                        + 부품·배선 카드
                      </button>
                      <button
                        onClick={() =>
                          patchTarget({
                            theory: [
                              ...theoryList,
                              {
                                id: `t-${Date.now()}`,
                                title: `${theoryList.length + 1}. 오늘의 핵심 코드`,
                                body: '• 명령어 1: digitalWrite(핀, HIGH/LOW)\n• 명령어 2: delay(ms)\n• 바꿔볼 값: 숫자를 바꿔 동작 변화를 관찰해 보세요.',
                              },
                            ],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[11px]"
                      >
                        + 코드 명령어 카드
                      </button>
                      <button
                        onClick={() =>
                          patchTarget({
                            theory: [
                              ...theoryList,
                              {
                                id: `t-${Date.now()}`,
                                title: `${theoryList.length + 1}. 3줄 핵심 요약`,
                                body: '1) \n2) \n3) ',
                              },
                            ],
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] font-semibold text-[11px]"
                      >
                        + 3줄 요약 카드
                      </button>
                    </div>
                  </div>
                  {theoryList.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          value={sec.title}
                          onChange={(e) => {
                            const next = [...theoryList];
                            next[idx] = { ...sec, title: e.target.value };
                            patchTarget({ theory: next });
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A] font-semibold"
                        />
                        <button
                          onClick={() =>
                            patchTarget({ theory: theoryList.filter((t) => t.id !== sec.id) })
                          }
                          className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={sec.body}
                        onChange={(e) => {
                          const next = [...theoryList];
                          next[idx] = { ...sec, body: e.target.value };
                          patchTarget({ theory: next });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 resize-none"
                      />
                      <input
                        value={sec.tip || ''}
                        onChange={(e) => {
                          const next = [...theoryList];
                          next[idx] = { ...sec, tip: e.target.value };
                          patchTarget({ theory: next });
                        }}
                        placeholder="(선택) 팁 / 주의사항 한 줄"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-amber-800 placeholder:text-slate-400"
                      />
                    </div>
                  ))}
                </div>
              )}

              {(sectionTab === 'rubric' || sectionTab === 'quiz') && (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-[#2DD48F]/60 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      구글 시트 · 엑셀(CSV)에서 루브릭 & 테스트 문항 불러오기
                    </span>
                    <button
                      onClick={downloadLessonExcelTemplate}
                      className="text-[11px] text-emerald-700 underline hover:text-emerald-900 font-medium"
                    >
                      양식 CSV 다운로드
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={sheetUrl}
                      onChange={(e) => setSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/... (링크 공개 뷰어 설정)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A] font-mono"
                    />
                    <button
                      onClick={handleImportGoogleSheet}
                      disabled={importingSheet}
                      className="px-3.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold shrink-0 disabled:opacity-50"
                    >
                      {importingSheet ? '불러오는 중...' : '구글 시트 가져오기'}
                    </button>
                  </div>
                </div>
              )}

              {activeSectionTab === 'rubric' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[#0F172A] font-bold flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#FBBF24]" />
                      세특 평가 루브릭 기준 (상 / 중 / 하)
                    </span>
                    <button
                      onClick={() =>
                        patchTarget({
                          rubricCriteria: [
                            ...rubricList,
                            {
                              id: `r-${Date.now()}`,
                              domain: '새 평가 영역',
                              high: '상 수준 기준',
                              mid: '중 수준 기준',
                              low: '하 수준 기준',
                            },
                          ],
                        })
                      }
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-[#FBBF24]/60 text-amber-800 font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />루브릭 영역 추가
                    </button>
                  </div>
                  {rubricList.map((r, idx) => (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          value={r.domain}
                          onChange={(e) => {
                            const next = [...rubricList];
                            next[idx] = { ...r, domain: e.target.value };
                            patchTarget({ rubricCriteria: next });
                          }}
                          className="w-48 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0F172A] font-bold"
                        />
                        <button
                          onClick={() =>
                            patchTarget({
                              rubricCriteria: rubricList.filter((x) => x.id !== r.id),
                            })
                          }
                          className="ml-auto p-1.5 rounded text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['high', 'mid', 'low'] as const).map((lvl) => (
                          <div key={lvl}>
                            <span className="text-[10px] font-medium text-slate-500">
                              {lvl === 'high' ? '상 (우수)' : lvl === 'mid' ? '중 (보통)' : '하 (노력)'}
                            </span>
                            <textarea
                              rows={2}
                              value={r[lvl]}
                              onChange={(e) => {
                                const next = [...rubricList];
                                next[idx] = { ...r, [lvl]: e.target.value };
                                patchTarget({ rubricCriteria: next });
                              }}
                              className="w-full mt-0.5 px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 resize-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeSectionTab === 'quiz' && (
                <div className="space-y-3">
                  {/* Quiz Document Template Bar */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                      <FileText className="w-4 h-4 text-[#02A2EC]" />
                      퀴즈 문서 템플릿 (Word · 텍스트)
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => void downloadQuizDocxTemplate(target)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        퀴즈 양식 받기 (.docx)
                      </button>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-[11px] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        퀴즈 문서 올리기 (.docx / .txt)
                        <input
                          type="file"
                          accept=".docx,.txt,.md"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadQuizDoc(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[#0F172A] font-bold flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-[#02A2EC]" />
                      형성평가 퀴즈 ({quizList.length}문항)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          patchTarget({
                            quiz: [
                              ...quizList,
                              {
                                id: `q-${Date.now()}`,
                                rubricDomain: '개념 이해',
                                question: '(O/X) 질문을 입력하세요.',
                                options: ['O (그렇다)', 'X (아니다)'],
                                answerIndex: 0,
                                explanation: '정답 해설을 입력하세요.',
                              },
                            ],
                          })
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />O / X 퀴즈
                      </button>
                      <button
                        onClick={() =>
                          patchTarget({
                            quiz: [
                              ...quizList,
                              {
                                id: `q-${Date.now()}`,
                                rubricDomain: '개념 이해',
                                question: '새 질문을 입력하세요.',
                                options: ['보기 1', '보기 2', '보기 3', '보기 4'],
                                answerIndex: 0,
                                explanation: '정답 해설을 입력하세요.',
                              },
                            ],
                          })
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />4지선다 퀴즈
                      </button>
                    </div>
                  </div>
                  {quizList.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          value={q.rubricDomain}
                          onChange={(e) => {
                            const next = [...quizList];
                            next[idx] = { ...q, rubricDomain: e.target.value };
                            patchTarget({ quiz: next });
                          }}
                          className="w-32 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[#0284C7] text-[11px] font-semibold"
                          placeholder="루브릭 영역"
                        />
                        <input
                          value={q.question}
                          onChange={(e) => {
                            const next = [...quizList];
                            next[idx] = { ...q, question: e.target.value };
                            patchTarget({ quiz: next });
                          }}
                          className="flex-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#0F172A] font-medium"
                        />
                        <button
                          onClick={() =>
                            patchTarget({ quiz: quizList.filter((x) => x.id !== q.id) })
                          }
                          className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {q.options.map((opt, oi) => (
                          <div key={oi} className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`ans-${q.id}`}
                              checked={q.answerIndex === oi}
                              onChange={() => {
                                const next = [...quizList];
                                next[idx] = { ...q, answerIndex: oi };
                                patchTarget({ quiz: next });
                              }}
                              className="accent-[#02A2EC]"
                            />
                            <input
                              value={opt}
                              onChange={(e) => {
                                const next = [...quizList];
                                const opts = [...q.options];
                                opts[oi] = e.target.value;
                                next[idx] = { ...q, options: opts };
                                patchTarget({ quiz: next });
                              }}
                              className="flex-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
                            />
                          </div>
                        ))}
                      </div>
                      <input
                        value={q.explanation}
                        onChange={(e) => {
                          const next = [...quizList];
                          next[idx] = { ...q, explanation: e.target.value };
                          patchTarget({ quiz: next });
                        }}
                        placeholder="정답 해설"
                        className="w-full px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
            </>
              );
            })()}
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
