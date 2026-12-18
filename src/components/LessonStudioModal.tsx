import React, { useState } from 'react';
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
} from 'lucide-react';
import {
  ClassSchedule,
  Lesson,
  QuizQuestion,
  RubricCriterion,
  StudioModuleKey,
  TheoryMedia,
  TheorySection,
} from '../types/circuit';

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
}) => {
  const [studioMode, setStudioMode] = useState<'schedules' | 'library'>('schedules');
  const [editingId, setEditingId] = useState<string>(currentLessonId);
  const [editingScheduleId, setEditingScheduleId] = useState<string>(
    activeScheduleId || schedules[0]?.id || ''
  );
  const [sectionTab, setSectionTab] = useState<'basic' | 'theory' | 'rubric' | 'quiz'>('basic');
  const [mediaKind, setMediaKind] = useState<TheoryMedia['kind']>('google-slides');
  const [mediaTitle, setMediaTitle] = useState<string>('');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [importingSheet, setImportingSheet] = useState<boolean>(false);

  if (!isOpen) return null;

  const target = lessons.find((l) => l.id === editingId) || lessons[0];

  const patchTarget = (patch: Partial<Lesson>) => {
    onUpdateLessons(lessons.map((l) => (l.id === target.id ? { ...l, ...patch } : l)));
  };

  const handleCreateLesson = () => {
    const newId = `lesson-${Date.now().toString(36)}`;
    const newLesson: Lesson = {
      id: newId,
      courseName: target?.courseName || '새 피지컬 코딩 수업',
      title: `새 차시 ${lessons.length + 1}`,
      subtitle: '수업 부제목을 입력하세요',
      description: '학생들에게 제시할 실습 미션 설명을 입력하세요.',
      theory: [
        {
          id: `t-${Date.now()}`,
          title: '1. 핵심 원리',
          body: '이 수업에서 학생들이 이해해야 할 핵심 회로/코딩 원리를 작성하세요.',
        },
      ],
      rubricCriteria: [
        {
          id: `r-${Date.now()}`,
          domain: '회로 설계',
          high: '회로를 합선 없이 정확히 구성하고 동작을 검증함',
          mid: '일부 배선 오류를 수정하여 회로를 완성함',
          low: '기본 회로 연결에 추가 안내가 필요함',
        },
      ],
      quiz: [],
      availablePartTypes: [
        'arduino-uno',
        'breadboard-half',
        'resistor-220',
        'led-red',
        'led-yellow',
        'led-green',
        'soil-moisture',
        'buzzer',
        'l9110s-driver',
        'water-pump',
        'battery-9v',
      ],
      initialParts: [
        { id: 'uno-1', type: 'arduino-uno', label: 'Arduino Uno', x: 115, y: 70 },
        { id: 'bb-1', type: 'breadboard-half', label: '브레드보드 400홀', x: 90, y: 320 },
      ],
      initialWires: [],
      answerWires: [],
      rules: [],
      exampleCode: `void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  delay(1000);\n}`,
    };
    onUpdateLessons([...lessons, newLesson]);
    setEditingId(newId);
    onSelectLesson(newId);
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
      <div className="w-full max-w-5xl h-[86vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">강사 수업 관리 스튜디오</h2>
              <p className="text-[11px] text-slate-500">
                학교·날짜별 수업 편성과 학습 컨텐츠 라이브러리를 관리합니다.
              </p>
            </div>
            {/* Top-Level Mode Switcher: School/Date Schedules vs Content Library */}
            <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 text-xs font-semibold">
              <button
                onClick={() => setStudioMode('schedules')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  studioMode === 'schedules'
                    ? 'bg-[#02A2EC] text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <School className="w-3.5 h-3.5" />
                학교·날짜별 편성 ({schedules.length})
              </button>
              <button
                onClick={() => setStudioMode('library')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  studioMode === 'library'
                    ? 'bg-[#02A2EC] text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                <Library className="w-3.5 h-3.5" />
                컨텐츠 라이브러리 ({lessons.length})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={downloadLessonExcelTemplate}
              title="이론·루브릭·퀴즈·회로규칙을 한 번에 작성해 올릴 수 있는 엑셀(CSV) 양식 다운로드"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F]/60 text-emerald-700 text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              엑셀 양식
            </button>
            <label
              title="작성한 엑셀(CSV) 양식을 현재 선택된 차시에 한 번에 반영합니다"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] text-xs font-semibold cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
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
                              방 {s.roomCode}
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
                <div className="space-y-5 max-w-3xl">
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#E0F5FE]/60 border border-[#02A2EC]/30">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A]">
                        {targetSchedule.schoolName} ({targetSchedule.classGroup}) — {targetSchedule.date}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        전용 방 코드 <strong className="text-[#0284C7]">{targetSchedule.roomCode}</strong>로 학생 기록이 학교·날짜별로 분리 저장됩니다.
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
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">전용 방 코드</label>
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
                                <div className="font-semibold truncate">{l.title}</div>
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
                                  <span className="font-semibold text-[#0F172A] truncate">{l.title}</span>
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
          <div className="w-64 border-r border-slate-200/80 bg-slate-50/70 flex flex-col shrink-0">
            <div className="p-3 border-b border-slate-200/80">
              <button
                onClick={handleCreateLesson}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-xs transition-colors"
              >
                <Plus className="w-4 h-4" />새 수업 컨텐츠 만들기
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              <div className="px-1.5 py-1 text-[10px] text-slate-500">
                체크된 차시만 오늘의 학생 학습 흐름에 순서대로 노출됩니다.
              </div>
              {lessons.map((l, idx) => {
                const active = l.id === target.id;
                const enabled = l.enabledInFlow !== false;
                return (
                  <div
                    key={l.id}
                    onClick={() => {
                      setEditingId(l.id);
                      onSelectLesson(l.id);
                    }}
                    className={`p-2.5 rounded-xl cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#E0F5FE]/60 border-[#02A2EC]/50 text-[#0F172A]'
                        : enabled
                        ? 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                        : 'bg-slate-100/70 border-slate-200/60 text-slate-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleEnabled(l.id);
                        }}
                        title={enabled ? '오늘 수업 흐름에서 숨기기' : '오늘 수업 흐름에 포함하기'}
                        className="mt-0.5 text-[#02A2EC] hover:text-[#0284C7] shrink-0"
                      >
                        {enabled ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-300" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-[#0284C7] font-semibold truncate">
                          {l.courseName || '기본 코스'}
                        </div>
                        <div className="text-xs font-bold text-[#0F172A] truncate mt-0.5">{l.title}</div>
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
                    <div className="flex items-center gap-2 mt-1.5 pl-5 text-[10px] text-slate-500">
                      <span>이론 {(l.theory || []).length}</span>
                      <span>·</span>
                      <span>퀴즈 {(l.quiz || []).length}</span>
                      <span>·</span>
                      <span>루브릭 {(l.rubricCriteria || []).length}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Editor */}
          <div className="flex-1 flex flex-col overflow-hidden bg-white">
            {/* Sub-tabs */}
            <div className="px-5 pt-3 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/50">
              <div className="flex gap-1 text-xs font-semibold">
                {[
                  ['basic', '기본 정보'],
                  ['theory', `수업 이론 (${theoryList.length})`],
                  ['rubric', `루브릭 기준 (${rubricList.length})`],
                  ['quiz', `형성평가 퀴즈 (${quizList.length})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setSectionTab(key as typeof sectionTab)}
                    className={`px-3.5 py-2 rounded-t-lg border-b-2 transition-colors ${
                      sectionTab === key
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
                className="flex items-center gap-1 px-2.5 py-1 mb-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-medium"
              >
                <Copy className="w-3 h-3" />이 수업 복제
              </button>
            </div>

            {/* Editor Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {sectionTab === 'basic' && (
                <div className="space-y-3 max-w-2xl">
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
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">수업 차시 제목</label>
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
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">학생 미션 안내문</label>
                    <textarea
                      rows={4}
                      value={target.description}
                      onChange={(e) => patchTarget({ description: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] resize-none focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    기본 제공 회로(부품+배선)와 예제 코드는 메인 캔버스에서 구성한 뒤 우측 하단의{' '}
                    <strong className="text-[#0F172A]">[기본 회로로 저장]</strong> 버튼을 누르면 이 차시에 저장됩니다.
                  </p>
                </div>
              )}

              {sectionTab === 'theory' && (
                <div className="space-y-4">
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

                  <div className="flex items-center justify-between">
                    <span className="text-[#0F172A] font-bold flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#02A2EC]" />
                      학생 [이론] 탭에 표시되는 개념 카드
                    </span>
                    <button
                      onClick={() =>
                        patchTarget({
                          theory: [
                            ...theoryList,
                            {
                              id: `t-${Date.now()}`,
                              title: `${theoryList.length + 1}. 새 이론 항목`,
                              body: '설명을 입력하세요.',
                            },
                          ],
                        })
                      }
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/40 text-[#0284C7] font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />이론 카드 추가
                    </button>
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

              {sectionTab === 'rubric' && (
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

              {sectionTab === 'quiz' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[#0F172A] font-bold flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-[#02A2EC]" />
                      루브릭 연계 형성평가 퀴즈
                    </span>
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
                      <Plus className="w-3.5 h-3.5" />퀴즈 문항 추가
                    </button>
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
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
