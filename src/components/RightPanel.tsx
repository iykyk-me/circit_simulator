import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Code2,
  Terminal,
  Droplets,
  Download,
  Upload,
  BookmarkCheck,
  Copy,
  Check,
  Share2,
  BookOpen,
  HelpCircle,
  FolderKanban,
  ExternalLink,
  Presentation,
  Lightbulb,
  Volume2,
  ChevronDown,
  ChevronUp,
  X,
  History,
  RotateCcw,
} from 'lucide-react';
import { CropProfile, CropResearch, Lesson, PlacedPart, ProjectReflection, SimulationState, StepRecord, StudioModuleKey, ValidationResult } from '../types/circuit';
import { LED_PART_TYPES } from '../parts/catalog';
import { CodeCircuitMatchResult } from '../engine/codeCircuitMatcher';
import { applyProjectCommentHeader } from '../engine/codeComposer';
import {
  countFilledReflectionFields,
  isProjectLesson,
  PROJECT_REFLECTION_FIELDS,
} from '../engine/projectReflection';
import { toEmbedUrl } from '../engine/excelTemplate';
import { CodeEditor } from './CodeEditor';

interface RightPanelProps {
  lesson: Lesson;
  parts: PlacedPart[];
  code: string;
  onCodeChange: (code: string) => void;
  validation: ValidationResult;
  codeMatch: CodeCircuitMatchResult;
  sim: SimulationState;
  isTeacherMode: boolean;
  onSoilMoistureChange: (percent: number) => void;
  onClearLogs: () => void;
  onCaptureAnswerCircuit: () => void;
  onSaveAsAnswerCircuit?: () => void;
  onCopyShareLink: () => void;
  onOpenLessonStudio: () => void;
  onExportLessonJson: () => void;
  onImportLessonJson: (jsonText: string) => void;
  quizAnswers: Record<string, number>;
  onSelectQuizAnswer: (questionId: string, optionIndex: number) => void;
  crop: CropProfile;
  onCropChange: (crop: CropProfile) => void;
  cropGrowth: number;
  onResetCropGrowth: () => void;
  autoEvaporate: boolean;
  onToggleAutoEvaporate: () => void;
  enabledModules?: StudioModuleKey[];
  stepRecords?: Record<string, StepRecord>;
  stashedNewStepCode?: string | null;
  hasUncarriedNotice?: boolean;
  onApplyPreviousStepCode?: (snapshotCode: string) => void;
  onRestoreStashedStepCode?: () => void;
  cropResearch: CropResearch;
  onCropResearchChange: (next: CropResearch) => void;
  projectReflection: ProjectReflection;
  onProjectReflectionChange: (next: ProjectReflection) => void;
  leftSidebarWidth?: number;
}

const LED_DOT_COLORS: Record<string, { on: string; glow: string }> = {
  'led-red': { on: '#EF4444', glow: '0 0 8px rgba(239,68,68,0.85)' },
  'led-yellow': { on: '#FACC15', glow: '0 0 8px rgba(250,204,21,0.85)' },
  'led-green': { on: '#22C55E', glow: '0 0 8px rgba(34,197,94,0.85)' },
  'led-blue': { on: '#3B82F6', glow: '0 0 8px rgba(59,130,246,0.85)' },
  'led-white': { on: '#F8FAFC', glow: '0 0 8px rgba(148,163,184,0.9)' },
};

function renderTextWithLinks(text: string): React.ReactNode {
  const urlRe = /(https?:\/\/[^\s)]+)/g;
  const parts = text.split(urlRe);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#0284C7] hover:text-[#0369A1] underline break-all"
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const RightPanel: React.FC<RightPanelProps> = ({
  lesson,
  parts,
  code,
  onCodeChange,
  validation,
  codeMatch,
  sim,
  isTeacherMode,
  onSoilMoistureChange,
  onClearLogs,
  onCaptureAnswerCircuit,
  onSaveAsAnswerCircuit,
  onCopyShareLink,
  onOpenLessonStudio,
  onExportLessonJson,
  onImportLessonJson,
  quizAnswers,
  onSelectQuizAnswer,
  enabledModules,
  stepRecords = {},
  stashedNewStepCode = null,
  hasUncarriedNotice = false,
  onApplyPreviousStepCode,
  onRestoreStashedStepCode,
  cropResearch,
  onCropResearchChange,
  projectReflection,
  onProjectReflectionChange,
  leftSidebarWidth = 256,
}) => {
  const CORE_TABS: StudioModuleKey[] = ['theory', 'check', 'code', 'quiz'];
  const filteredEnabled = (enabledModules || []).filter((k): k is StudioModuleKey =>
    CORE_TABS.includes(k)
  );
  const scheduleTabs: StudioModuleKey[] =
    filteredEnabled.length > 0 ? filteredEnabled : CORE_TABS;
  const lessonFilteredTabs = scheduleTabs.filter((tab) => {
    const blocks = lesson.enabledBlocks;
    if (tab === 'theory') return blocks?.theory !== false;
    if (tab === 'check') {
      if (lesson.moduleType === 'free-lab') return false;
      return blocks?.mission !== false;
    }
    if (tab === 'code') return blocks?.code !== false;
    if (tab === 'quiz') return blocks?.quiz !== false;
    return true;
  });
  const allowedTabs: StudioModuleKey[] =
    lessonFilteredTabs.length > 0 ? lessonFilteredTabs : scheduleTabs;
  const [activeTab, setActiveTab] = useState<StudioModuleKey>('theory');
  const effectiveTab = allowedTabs.includes(activeTab) ? activeTab : allowedTabs[0];

  // Always select Theory tab whenever moving to another lesson step
  useEffect(() => {
    if (allowedTabs.includes('theory')) {
      setActiveTab('theory');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);
  const [copied, setCopied] = useState(false);
  const [showSerialMonitor, setShowSerialMonitor] = useState(true);
  const [panelWidth, setPanelWidth] = useState<number>(330);
  const [isResizing, setIsResizing] = useState(false);
  const [focusLine, setFocusLine] = useState<{ line: number; seq: number } | null>(null);
  const [showProjectHint, setShowProjectHint] = useState(false);
  const [showPrevCodePanel, setShowPrevCodePanel] = useState(false);
  const [selectedPrevLessonId, setSelectedPrevLessonId] = useState<string>('');
  const [copiedPrevCode, setCopiedPrevCode] = useState(false);
  const [expandedMediaIds, setExpandedMediaIds] = useState<Record<string, boolean>>({});
  const serialLogContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setShowProjectHint(false);
    setShowPrevCodePanel(false);
    setSelectedPrevLessonId('');
    setCopiedPrevCode(false);
  }, [lesson.id]);

  const previousStepRecords = Object.values(stepRecords)
    .filter((r) => r.lessonId !== lesson.id && typeof r.codeSnapshot === 'string')
    .sort((a, b) => b.recordedAt - a.recordedAt);

  const selectedPrevRecord =
    previousStepRecords.find((r) => r.lessonId === selectedPrevLessonId) ||
    previousStepRecords[0] ||
    null;

  const handleCopyPrevCode = async () => {
    if (!selectedPrevRecord?.codeSnapshot) return;
    try {
      await navigator.clipboard.writeText(selectedPrevRecord.codeSnapshot);
      setCopiedPrevCode(true);
      window.setTimeout(() => setCopiedPrevCode(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  useEffect(() => {
    if (showSerialMonitor && serialLogContainerRef.current) {
      serialLogContainerRef.current.scrollTop = serialLogContainerRef.current.scrollHeight;
    }
  }, [sim.serialLogs, showSerialMonitor, effectiveTab]);

  /** Update ONLY the top comment header in code with the student's crop research (never touch code logic) */
  const syncProjectCommentHeader = (next: CropResearch) => {
    onCropResearchChange(next);
    onCodeChange(applyProjectCommentHeader(code, next));
  };

  const baseRestoreCode =
    lesson.id === 'mod07-my-crop-project'
      ? applyProjectCommentHeader(lesson.exampleCode, cropResearch)
      : lesson.exampleCode;

  // Automatically switch to Code tab and focus the first erroneous line when execution fails
  useEffect(() => {
    if (sim.codeErrors && sim.codeErrors.length > 0) {
      if (allowedTabs.includes('code')) setActiveTab('code');
      setFocusLine((prev) => ({
        line: sim.codeErrors![0].line,
        seq: (prev?.seq || 0) + 1,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.codeErrors]);

  useEffect(() => {
    if (!isResizing) return;
    const handleMouseMove = (e: MouseEvent) => {
      const maxWidth = Math.max(330, Math.min(860, window.innerWidth - leftSidebarWidth - 480));
      const next = Math.max(330, Math.min(maxWidth, window.innerWidth - e.clientX));
      setPanelWidth(next);
    };
    const handleMouseUp = () => setIsResizing(false);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, leftSidebarWidth]);

  const quizList = lesson.quiz || [];
  const quizCorrectCount = quizList.filter((q) => quizAnswers[q.id] === q.answerIndex).length;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  const handleDownloadIno = () => {
    const safeName = lesson.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.ino`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasSoilSensor = parts.some((p) => p.type === 'soil-moisture');
  const ledParts = parts.filter((p) => LED_PART_TYPES.includes(p.type));
  const hasBuzzer = parts.some((p) => p.type === 'buzzer');
  const hasPump = parts.some((p) => p.type === 'water-pump');
  const showTopSimBar = hasSoilSensor || ledParts.length > 0 || hasBuzzer || hasPump;

  return (
    <aside
      style={{ width: panelWidth }}
      className="relative bg-[#F0F9FF] border-l border-[#BAE6FD] flex flex-col h-full shrink-0 text-[#0F172A]"
    >
      {/* Left Drag Resize Handle (min 330px, double-click to reset) */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        onDoubleClick={() => setPanelWidth(330)}
        title="드래그해 너비 조절 (더블 클릭 시 기본 크기 330px)"
        className={`absolute -left-1 top-0 bottom-0 w-2 z-30 cursor-col-resize group flex items-center justify-center transition-colors ${
          isResizing ? 'bg-[#02A2EC]/40' : 'hover:bg-[#02A2EC]/25'
        }`}
      >
        <div
          className={`w-0.5 h-10 rounded-full transition-colors ${
            isResizing ? 'bg-[#02A2EC]' : 'bg-transparent group-hover:bg-[#02A2EC]'
          }`}
        />
      </div>
      {/* Compact Dynamic Hardware Bar (only shows parts currently placed on canvas) */}
      {showTopSimBar && (
        <div className="px-3 py-2 border-b border-[#BAE6FD] bg-[#E6F4FE]/85 space-y-1.5">
          {hasSoilSensor && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-[#0369A1] shrink-0">
                <Droplets className="w-3.5 h-3.5 text-[#02A2EC]" />
                <span>수분</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sim.soilMoisturePercent}
                onChange={(e) => onSoilMoistureChange(Number(e.target.value))}
                title="토양 수분 조절 (왼쪽: 건조 / 오른쪽: 촉촉)"
                className="flex-1 h-1.5 accent-[#02A2EC] cursor-pointer"
              />
              <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-white text-[#0284C7] border border-[#BAE6FD] font-semibold shrink-0">
                {sim.soilMoisturePercent}% · A5:{sim.soilAnalogRaw}
              </span>
            </div>
          )}

          {(ledParts.length > 0 || hasBuzzer || hasPump) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {ledParts.length > 0 && (
                <div
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                    sim.ledOn
                      ? 'bg-white border-[#02A2EC]/50 text-[#0F172A] shadow-sm'
                      : 'bg-white/75 border-[#BAE6FD] text-slate-500'
                  }`}
                >
                  <Lightbulb
                    className={`w-3.5 h-3.5 ${sim.ledOn ? 'text-amber-500' : 'text-slate-400'}`}
                  />
                  <span>LED</span>
                  <div className="flex items-center gap-1">
                    {ledParts.map((lp) => {
                      const isOn = Boolean(sim.ledStates[lp.id]);
                      const palette = LED_DOT_COLORS[lp.type] || LED_DOT_COLORS['led-red'];
                      return (
                        <span
                          key={lp.id}
                          title={`${lp.label}: ${isOn ? 'ON' : 'OFF'}`}
                          className="w-2.5 h-2.5 rounded-full border border-slate-300/80 transition-all"
                          style={
                            isOn
                              ? {
                                  backgroundColor: palette.on,
                                  boxShadow: palette.glow,
                                  borderColor: palette.on,
                                }
                              : { backgroundColor: '#CBD5E1' }
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {hasBuzzer && (
                <div
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                    sim.buzzerOn
                      ? 'bg-[#FBBF24] border-amber-400 text-[#0F172A] shadow-sm'
                      : 'bg-white/75 border-[#BAE6FD] text-slate-500'
                  }`}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${sim.buzzerOn ? 'animate-pulse' : ''}`} />
                  <span>부저 {sim.buzzerOn ? 'ON' : 'OFF'}</span>
                </div>
              )}

              {hasPump && (
                <div
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                    sim.pumpRunning
                      ? 'bg-[#02A2EC] border-[#0284C7] text-white shadow-sm'
                      : 'bg-white/75 border-[#BAE6FD] text-slate-500'
                  }`}
                >
                  <Droplets className={`w-3.5 h-3.5 ${sim.pumpRunning ? 'animate-bounce' : ''}`} />
                  <span>펌프 {sim.pumpRunning ? '작동' : '정지'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Free-lab Mode Notice Banner */}
      {lesson.moduleType === 'free-lab' && (
        <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-200 text-[11px] text-emerald-800 flex items-center justify-between gap-2">
          <span className="font-bold">🧪 자유 실습 모드</span>
          <span className="text-emerald-700 truncate">채점 없이 자유롭게 회로·코드를 실험하세요</span>
        </div>
      )}

      {/* Tabs (filtered by instructor's assembled modular blocks!) */}
      <div
        className="grid border-b border-[#BAE6FD] text-[11px] font-semibold bg-white"
        style={{ gridTemplateColumns: `repeat(${allowedTabs.length}, minmax(0, 1fr))` }}
      >
        {allowedTabs.includes('theory') && (
          <button
            onClick={() => setActiveTab('theory')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'theory'
                ? 'border-[#02A2EC] text-[#0284C7] bg-[#E0F5FE]/35'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            이론
          </button>
        )}
        {allowedTabs.includes('check') && (
          <button
            onClick={() => setActiveTab('check')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'check'
                ? 'border-[#02A2EC] text-[#0284C7] bg-[#E0F5FE]/35'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            판별
          </button>
        )}
        {allowedTabs.includes('code') && (
          <button
            onClick={() => setActiveTab('code')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'code'
                ? 'border-[#02A2EC] text-[#0284C7] bg-[#E0F5FE]/35'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Code2 className="w-3 h-3" />
            코드
          </button>
        )}
        {allowedTabs.includes('quiz') && (
          <button
            onClick={() => setActiveTab('quiz')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'quiz'
                ? 'border-[#02A2EC] text-[#0284C7] bg-[#E0F5FE]/35'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <HelpCircle className="w-3 h-3" />
            퀴즈
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 bg-[#F0F9FF]">
        {effectiveTab === 'theory' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-[#E0F5FE]/60 border border-[#02A2EC]/30">
              <div className="flex items-center justify-between gap-1.5">
                <div className="text-[10px] font-bold text-[#0284C7]">{lesson.courseName || '피지컬 코딩 수업'}</div>
                {lesson.moduleType && lesson.moduleType !== 'lesson' && (
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold shrink-0 ${
                      lesson.moduleType === 'mission'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : lesson.moduleType === 'free-lab'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-violet-50 text-violet-700 border-violet-200'
                    }`}
                  >
                    {lesson.moduleType === 'mission'
                      ? '미션 과제'
                      : lesson.moduleType === 'free-lab'
                      ? '자유 실습'
                      : '프로젝트'}
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-[#0F172A] mt-0.5">{lesson.title}</div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{lesson.description}</p>
            </div>

            {lesson.moduleType === 'project' && lesson.projectPrompt && (
              <div className="p-3 rounded-xl bg-violet-50/80 border border-violet-200 space-y-1.5">
                <div className="text-xs font-bold text-violet-900">🚀 프로젝트 주제 · 조건</div>
                <p className="text-[11px] text-violet-950/90 whitespace-pre-line leading-relaxed">
                  {lesson.projectPrompt}
                </p>
              </div>
            )}

            {lesson.id === 'mod07-my-crop-project' && (
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-[#2DD48F]/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-900">
                    🌱 작물 물 요구 & 과습 조건 조사
                  </span>
                  <a
                    href="https://www.nongsaro.go.kr"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-50 shrink-0"
                  >
                    농사로 열기
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-[11px] text-emerald-900/90 leading-relaxed">
                  농사로 또는 <strong>인공지능(AI)</strong>을 활용해 작물의 적정 수분과 과습 조건을 조사해도 좋습니다.
                  단, AI를 사용할 때는 <strong>반드시 "출처도 함께 알려줘"</strong>라고 요청해 근거 출처를 확인하세요!
                </p>

                {/* Read-only reference scale (no one-click auto-apply) */}
                <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                  {[
                    { label: '많음', range: '예: 50%~', desc: '딸기·상추·바질' },
                    { label: '보통', range: '예: 35%~', desc: '일반 관엽식물' },
                    { label: '적음', range: '예: 20%~', desc: '다육이·선인장' },
                  ].map((ref) => (
                    <div
                      key={ref.label}
                      className="p-1.5 rounded-lg bg-white/80 border border-emerald-200/80 text-left"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-900">{ref.label}</span>
                        <span className="font-mono font-semibold text-slate-500 text-[10px]">
                          {ref.range}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">{ref.desc}</div>
                    </div>
                  ))}
                </div>

                {/* Student Research Input Form -> synced ONLY to code top comment */}
                <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-900">
                    📝 내 작물 조사 기록 (코드 상단 주석에 자동 기록)
                  </div>
                  <div className="space-y-1.5">
                    <div>
                      <label className="block text-[10px] font-semibold text-emerald-800 mb-0.5">
                        적용할 작물 이름
                      </label>
                      <input
                        type="text"
                        value={cropResearch.cropName}
                        onChange={(e) => {
                          syncProjectCommentHeader({ ...cropResearch, cropName: e.target.value });
                        }}
                        placeholder="예: 딸기, 바질, 다육이"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-emerald-800 mb-0.5">
                        조사 출처 (농사로 페이지명 또는 AI가 알려준 출처)
                      </label>
                      <input
                        type="text"
                        value={cropResearch.cropSource}
                        onChange={(e) => {
                          syncProjectCommentHeader({ ...cropResearch, cropSource: e.target.value });
                        }}
                        placeholder="예: 농사로 딸기 재배기술 / AI 검색(출처: 농촌진흥청)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-emerald-800 mb-0.5">
                        적정 수분 기준 (최소 % ~ 최대 %, 초과 시 과습)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={cropResearch.moistureMin}
                          onChange={(e) => {
                            syncProjectCommentHeader({ ...cropResearch, moistureMin: e.target.value });
                          }}
                          placeholder="예: 35"
                          className="w-20 px-2 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-mono text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                        />
                        <span className="text-[11px] font-bold text-emerald-900">% ~</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={cropResearch.moistureMax}
                          onChange={(e) => {
                            syncProjectCommentHeader({ ...cropResearch, moistureMax: e.target.value });
                          }}
                          placeholder="예: 70"
                          className="w-20 px-2 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-mono text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                        />
                        <span className="text-[11px] font-bold text-emerald-900">%</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-emerald-800/85 leading-snug">
                    ※ 입력한 내용은 <strong>코드 상단 주석</strong>에만 기록됩니다. 코드 탭에서 주석을 보고 <code className="font-mono font-bold">LIMIT</code> 수정과 과습 시 <strong>파란 LED(D9)</strong> 조건문을 직접 작성해 보세요!
                  </p>
                </div>
              </div>
            )}

            {isProjectLesson(lesson) && (() => {
              const filledCount = countFilledReflectionFields(projectReflection);
              const totalFields = PROJECT_REFLECTION_FIELDS.length;
              return (
                <div className="p-3 rounded-xl bg-white border border-[#BAE6FD] shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      📝 프로젝트 마무리 기록
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        filledCount === totalFields
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-[#E0F5FE] border-[#02A2EC]/30 text-[#0284C7]'
                      }`}
                    >
                      {filledCount}/{totalFields} 작성됨
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-600 leading-relaxed">
                    프로젝트를 진행하며 배우고 해결한 내용을 기록해 보세요. 입력한 내용은 자동으로 임시저장됩니다.
                  </p>
                  <div className="space-y-2">
                    {PROJECT_REFLECTION_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`panel-reflection-${field.key}`}
                          className="block text-[10.5px] font-bold text-slate-700 mb-0.5"
                        >
                          {field.label}
                        </label>
                        <textarea
                          id={`panel-reflection-${field.key}`}
                          rows={2}
                          value={projectReflection[field.key]}
                          onChange={(e) =>
                            onProjectReflectionChange({
                              ...projectReflection,
                              [field.key]: e.target.value,
                            })
                          }
                          placeholder={field.placeholder}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/70 focus:bg-white border border-slate-200 text-[11px] text-[#0F172A] leading-relaxed resize-y focus:outline-none focus:border-[#02A2EC] transition-colors"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">
                    ※ 완료 후 상단 <strong>[프로젝트 완료 저장]</strong> 버튼을 누르면 회로·코드와 함께 최종 저장됩니다.
                  </p>
                </div>
              );
            })()}

            {/* Embedded PDF / PPTX / Google Slides / YouTube / Video Viewer */}
            {(lesson.theoryMedia || []).map((media) => {
              const embedSrc = toEmbedUrl(media.kind, media.url);
              const isPdf = media.kind === 'pdf';
              const isExpanded = !isPdf || Boolean(expandedMediaIds[media.id]);
              const kindBadge =
                media.kind === 'google-slides'
                  ? 'Google Slides'
                  : media.kind === 'pdf'
                  ? 'PDF 문서'
                  : media.kind === 'youtube'
                  ? 'YouTube 영상'
                  : media.kind === 'video'
                  ? '동영상'
                  : 'PPTX 슬라이드';
              return (
                <div
                  key={media.id}
                  className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden"
                >
                  <div
                    className={`px-3 py-2 bg-slate-50 flex items-center justify-between gap-2 ${
                      isExpanded ? 'border-b border-slate-200/80' : ''
                    } ${isPdf ? 'cursor-pointer hover:bg-slate-100/80 transition-colors' : ''}`}
                    onClick={
                      isPdf
                        ? () =>
                            setExpandedMediaIds((prev) => ({
                              ...prev,
                              [media.id]: !prev[media.id],
                            }))
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Presentation className="w-3.5 h-3.5 text-[#02A2EC] shrink-0" />
                      <span className="font-semibold text-[#0F172A] truncate" title={media.title}>
                        {media.title}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E0F5FE] text-[#0284C7] font-medium shrink-0">
                        {kindBadge}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!media.url.startsWith('blob:') && (
                        <a
                          href={media.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-[10px] text-[#0284C7] hover:text-[#02A2EC] font-semibold shrink-0"
                        >
                          크게 보기
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {isPdf && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedMediaIds((prev) => ({
                              ...prev,
                              [media.id]: !prev[media.id],
                            }));
                          }}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-white hover:bg-[#E0F5FE] border border-slate-200 text-[10px] font-semibold text-slate-700"
                        >
                          <span>{isExpanded ? '접기' : '펼쳐 보기'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  {isExpanded &&
                    (media.kind === 'video' ? (
                      <video
                        src={media.url}
                        controls
                        className="w-full max-h-60 bg-black"
                      />
                    ) : (
                      <iframe
                        src={embedSrc}
                        title={media.title}
                        className={`w-full ${
                          media.kind === 'youtube'
                            ? 'aspect-video'
                            : isPdf
                            ? 'h-[380px] bg-white'
                            : 'h-56 bg-white'
                        }`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ))}
                </div>
              );
            })}

            {(lesson.theory || []).length === 0 && (lesson.theoryMedia || []).length === 0 ? (
              <p className="text-slate-400 text-center py-6">등록된 수업 이론이 없습니다.</p>
            ) : (
              (lesson.theory || []).map((sec) => (
                <div
                  key={sec.id}
                  className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-sm space-y-1.5"
                >
                  <h4 className="font-bold text-[#0F172A]">{sec.title}</h4>
                  <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                    {renderTextWithLinks(sec.body)}
                  </p>
                  {sec.links && sec.links.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {sec.links.map((link, idx) => (
                        <a
                          key={idx}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/30 text-[#0284C7] text-[11px] font-semibold transition-colors"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{link.label}</span>
                        </a>
                      ))}
                    </div>
                  )}
                  {sec.tip && (
                    <div className="p-2 rounded-lg bg-amber-50 border border-[#FBBF24]/50 text-[11px] text-amber-900">
                      💡 {sec.tip}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {effectiveTab === 'quiz' && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-end">
              <div className="px-3 py-1.5 rounded-xl bg-amber-50/80 border border-[#FBBF24]/60 flex items-baseline gap-1.5">
                <span className="text-base font-extrabold text-amber-700">
                  {quizCorrectCount}/{quizList.length}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">정답</span>
              </div>
            </div>

            {quizList.length === 0 ? (
              <p className="text-slate-400 text-center py-6">등록된 퀴즈 문항이 없습니다.</p>
            ) : (
              quizList.map((q, qi) => {
                const chosen = quizAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = chosen === q.answerIndex;

                return (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-sm space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 border border-[#FBBF24]/50 text-amber-800 font-semibold">
                        {q.rubricDomain}
                      </span>
                      {answered && (
                        <span
                          className={`text-[11px] font-bold ${
                            isCorrect ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isCorrect ? '정답 ✓' : '다시 확인해 보세요'}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-[#0F172A] leading-snug">
                      Q{qi + 1}. {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, oi) => {
                        const selected = chosen === oi;
                        const showCorrect = answered && oi === q.answerIndex;
                        return (
                          <button
                            key={oi}
                            onClick={() => onSelectQuizAnswer(q.id, oi)}
                            className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors ${
                              showCorrect
                                ? 'bg-emerald-50 border-[#2DD48F] text-emerald-800 font-semibold'
                                : selected
                                ? 'bg-rose-50 border-rose-300 text-rose-800'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#02A2EC]/60 hover:bg-white'
                            }`}
                          >
                            {oi + 1}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                        💡 {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
        {effectiveTab === 'check' && (
          <div className="space-y-3">
            {/* Compact Score Banner (mission text removed) */}
            <div
              className={`p-2.5 rounded-xl border ${
                validation.hasShortCircuit
                  ? 'bg-rose-50 border-rose-200'
                  : validation.isValid
                  ? 'bg-emerald-50/80 border-[#2DD48F]/60'
                  : 'bg-white border-[#BAE6FD] shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">회로 완성도</span>
                <span
                  className={`text-base font-extrabold font-mono ${
                    validation.hasShortCircuit
                      ? 'text-rose-600'
                      : validation.isValid
                      ? 'text-emerald-600'
                      : 'text-[#0284C7]'
                  }`}
                >
                  {validation.score}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                <div
                  className={`h-full transition-all duration-300 ${
                    validation.hasShortCircuit
                      ? 'bg-rose-500'
                      : validation.isValid
                      ? 'bg-[#2DD48F]'
                      : 'bg-[#02A2EC]'
                  }`}
                  style={{ width: `${validation.score}%` }}
                />
              </div>
            </div>

            {/* Short-circuit, Warnings (e.g. led-overcurrent), or Success Alerts */}
            {validation.issues
              .filter(
                (i) =>
                  i.severity === 'error' ||
                  i.severity === 'success' ||
                  (i.severity === 'warning' && !i.id.startsWith('rule-'))
              )
              .map((issue) => (
                <div
                  key={issue.id}
                  title={issue.detail}
                  className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold flex items-start gap-1.5 ${
                    issue.severity === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : issue.severity === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-emerald-50 border-[#2DD48F]/60 text-emerald-700'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 leading-snug">
                    <div>{issue.title}</div>
                    {issue.severity === 'warning' && issue.detail && (
                      <div className="text-[10px] font-normal opacity-90 mt-0.5">{issue.detail}</div>
                    )}
                  </div>
                </div>
              ))}

            {/* Live Code-to-Circuit Pin Verification (Compact 1-Line Badges) */}
            {codeMatch.diagnostics.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold text-[#0369A1]">코드 ↔ 핀 대조</h4>
                  {codeMatch.allMatched && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 border border-[#2DD48F]/60 text-emerald-700 font-bold">
                      일치 ✓
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  {codeMatch.diagnostics.map((d) => (
                    <div
                      key={d.id}
                      title={d.detail}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] space-y-1 ${
                        d.status === 'ok'
                          ? 'bg-emerald-50/70 border-[#2DD48F]/50 text-emerald-900'
                          : d.status === 'warning'
                          ? 'bg-amber-50 border-[#FBBF24]/60 text-amber-900'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200/80 text-[#0F172A] shrink-0">
                            {d.pin}
                          </span>
                          <span className="text-slate-400 shrink-0">→</span>
                          <span className="font-medium truncate">
                            {d.connectedPartLabel || d.connectedTo || '미연결'}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            d.status === 'ok'
                              ? 'bg-emerald-100 text-emerald-700'
                              : d.status === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {d.status === 'ok' ? '✓' : d.message}
                        </span>
                      </div>
                      {d.status !== 'ok' && (
                        <p className="text-[10px] leading-snug opacity-85">
                          {d.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Compact Electrical Checklist (No mission tags or long hints) */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold text-[#0369A1]">필수 연결</h4>
              <div className="space-y-1">
                {validation.ruleStatuses.map(({ rule, passed }) => {
                  const cleanLabel = rule.description
                    .replace(/^\[[^\]]+\]\s*/g, '')
                    .replace(/아두이노\s*/g, '')
                    .replace(/\s*저항/g, '');
                  const segments = cleanLabel.split(/\s*→\s*/);

                  return (
                    <div
                      key={rule.id}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                        passed
                          ? 'bg-emerald-50/70 border-[#2DD48F]/50 text-emerald-900'
                          : 'bg-white border-[#BAE6FD] text-slate-700'
                      }`}
                    >
                      {passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <div className="flex flex-wrap items-center gap-1 min-w-0 font-medium">
                        {segments.map((seg, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && <span className="text-slate-400">→</span>}
                            <span
                              className={
                                /^(D\d+|A\d+|5V|GND|220Ω)$/.test(seg.trim())
                                  ? 'font-mono font-bold px-1 py-0.2 rounded bg-slate-100 text-[#0F172A]'
                                  : ''
                              }
                            >
                              {seg}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Recorded Previous Steps Status Summary */}
            {Object.keys(stepRecords).length > 0 && (
              <div className="space-y-1.5 pt-1">
                <h4 className="text-[11px] font-bold text-[#0369A1]">단계별 진행 기록</h4>
                <div className="space-y-1">
                  {Object.values(stepRecords)
                    .sort((a, b) => a.recordedAt - b.recordedAt)
                    .map((rec) => (
                      <div
                        key={rec.lessonId}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] space-y-0.5 ${
                          rec.status === 'completed'
                            ? 'bg-emerald-50/70 border-[#2DD48F]/50 text-emerald-900'
                            : rec.status === 'partial'
                            ? 'bg-amber-50/70 border-[#FBBF24]/50 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{rec.lessonTitle}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              rec.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-700'
                                : rec.status === 'partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {rec.status === 'completed'
                              ? '완료 ✓'
                              : rec.status === 'partial'
                              ? '일부 완료'
                              : '건너뜀'}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-80 flex items-center justify-between gap-2">
                          <span>회로 {rec.circuitScore}% ({rec.passedRules}/{rec.totalRules})</span>
                          <span className="truncate">{rec.codeNote}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {effectiveTab === 'code' && (
          <div className="flex flex-col h-full gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#0F172A] font-bold truncate">
                텍스트 코드 에디터
              </span>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                {previousStepRecords.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={showPrevCodePanel}
                    onClick={() => setShowPrevCodePanel((v) => !v)}
                    className={`relative flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      showPrevCodePanel
                        ? 'bg-[#02A2EC] border-[#0284C7] text-white shadow-sm'
                        : hasUncarriedNotice
                        ? 'bg-amber-50 hover:bg-amber-100 border-amber-400 text-amber-900'
                        : 'bg-white hover:bg-slate-50 border-[#BAE6FD] text-slate-700'
                    }`}
                    title="이전 단계에서 작성한 코드 원문을 확인하고 가져올 수 있습니다"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>이전 단계 코드</span>
                    {hasUncarriedNotice && !showPrevCodePanel && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                )}
                {lesson.id === 'mod07-my-crop-project' && (
                  <button
                    type="button"
                    aria-expanded={showProjectHint}
                    onClick={() => setShowProjectHint((v) => !v)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      showProjectHint
                        ? 'bg-amber-500 border-amber-600 text-white shadow-sm'
                        : 'bg-white hover:bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                    title="과습 조건(노란 LED) 조건문 구조 힌트 보기"
                  >
                    <Lightbulb
                      className={`w-3.5 h-3.5 ${
                        showProjectHint ? 'text-white' : 'text-amber-500'
                      }`}
                    />
                    <span>{showProjectHint ? '힌트 닫기' : '힌트 보기'}</span>
                  </button>
                )}
                {code !== baseRestoreCode && (
                  <button
                    onClick={() => onCodeChange(baseRestoreCode)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#BAE6FD] text-[11px] text-slate-600 font-medium transition-colors"
                    title="이 차시의 기본 예제 코드로 되돌립니다 (작물 조사 주석은 유지)"
                  >
                    <span>예제 복원</span>
                  </button>
                )}
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-50 border border-[#BAE6FD] text-[11px] text-slate-700 font-medium transition-colors"
                  title="외부 IDE에 붙여넣기 위해 코드 복사"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>복사</span>
                    </>
                  )}
                </button>
                <button
                  onClick={handleDownloadIno}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-[11px] text-white font-semibold transition-colors shadow-sm"
                  title="다른 IDE에서 바로 열 수 있는 코드 파일 다운로드"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>코드 다운로드</span>
                </button>
              </div>
            </div>

            {lesson.id === 'mod07-my-crop-project' && showProjectHint && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-400 ring-2 ring-amber-300/60 text-[11px] text-amber-950 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold flex items-center gap-1 text-amber-900">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>과습 변수 & 조건문 구조 힌트 (스스로 작성해 보세요!)</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const lines = code.split('\n');
                        const targetIdx = lines.findIndex(
                          (ln) => /const\s+int\s+LIMIT\b/.test(ln) || /if\s*\(\s*moisture\s*</.test(ln)
                        );
                        setFocusLine((prev) => ({
                          line: targetIdx >= 0 ? targetIdx + 1 : 1,
                          seq: (prev?.seq || 0) + 1,
                        }));
                      }}
                      className="px-1.5 py-0.5 rounded bg-white hover:bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900"
                    >
                      수정 위치로 이동
                    </button>
                    <button
                      type="button"
                      aria-label="힌트 닫기"
                      onClick={() => setShowProjectHint(false)}
                      className="p-0.5 rounded hover:bg-amber-200/70 text-amber-800"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <pre className="p-2 rounded bg-white/90 border border-amber-200 font-mono text-[10.5px] leading-relaxed text-slate-800 overflow-x-auto">{`// 1) 상단에 과습 기준 변수 추가하기
const int OVER_LIMIT = 과습기준; // 예: 70

// 2) loop() 안에서 건조 / 과습 / 적정 나누기
if (moisture < LIMIT) {
  // 건조할 때: 빨간 LED(D11) 켜기 + 급수
} else if (moisture > OVER_LIMIT) {
  // 과습할 때: 파란 LED(D9) 켜기 (펌프 끄기)
} else {
  // 적정할 때: 노란 LED(D10) 켜기
}`}</pre>
              </div>
            )}

            {showPrevCodePanel && selectedPrevRecord && (
              <div className="p-2.5 rounded-xl bg-white border border-[#02A2EC]/50 shadow-sm space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#0369A1] flex items-center gap-1">
                    <History className="w-3.5 h-3.5" />
                    <span>이전 단계 코드 보관함</span>
                  </div>
                  <button
                    type="button"
                    aria-label="이전 단계 코드 닫기"
                    onClick={() => setShowPrevCodePanel(false)}
                    className="p-0.5 rounded hover:bg-slate-100 text-slate-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {previousStepRecords.map((rec) => {
                    const active = rec.lessonId === selectedPrevRecord.lessonId;
                    const shortTitle = rec.lessonTitle.match(/모듈\s*[\d-]+/)?.[0] || rec.lessonTitle.slice(0, 12);
                    return (
                      <button
                        key={rec.lessonId}
                        type="button"
                        onClick={() => {
                          setSelectedPrevLessonId(rec.lessonId);
                          setCopiedPrevCode(false);
                        }}
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#E0F5FE] border-[#02A2EC] text-[#0284C7]'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {shortTitle}
                        {rec.codeModified ? ' · 수정됨' : ''}
                      </button>
                    );
                  })}
                </div>
                <pre className="max-h-40 overflow-auto p-2 rounded-lg bg-slate-900 text-slate-100 font-mono text-[10.5px] leading-relaxed whitespace-pre">
                  {selectedPrevRecord.codeSnapshot}
                </pre>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyPrevCode}
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                  >
                    {copiedPrevCode ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">복사됨</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>복사</span>
                      </>
                    )}
                  </button>
                  {onApplyPreviousStepCode && selectedPrevRecord.codeSnapshot && (
                    <button
                      type="button"
                      onClick={() => onApplyPreviousStepCode(selectedPrevRecord.codeSnapshot!)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold"
                    >
                      <span>내 코드로 바꾸기</span>
                    </button>
                  )}
                  {stashedNewStepCode !== null && onRestoreStashedStepCode && (
                    <button
                      type="button"
                      onClick={onRestoreStashedStepCode}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-semibold"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>새 단계 코드로 돌아가기</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {stashedNewStepCode !== null && onRestoreStashedStepCode && (
              <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-center justify-between gap-2">
                <span className="font-semibold">이전 단계 코드를 불러와 편집 중입니다.</span>
                <button
                  type="button"
                  onClick={onRestoreStashedStepCode}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-600 text-white font-bold shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>새 단계 코드로 돌아가기</span>
                </button>
              </div>
            )}

            {sim.codeErrors && sim.codeErrors.length > 0 ? (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-xs text-rose-800 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-rose-700">
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>잘못 코딩된 부분이 있습니다 ({sim.codeErrors.length}건)</span>
                </div>
                <div className="space-y-1">
                  {sim.codeErrors.map((err, idx) => (
                    <button
                      key={`${err.line}-${idx}`}
                      type="button"
                      onClick={() =>
                        setFocusLine((prev) => ({
                          line: err.line,
                          seq: (prev?.seq || 0) + 1,
                        }))
                      }
                      className="w-full text-left px-2 py-1 rounded bg-white/80 hover:bg-rose-100/80 border border-rose-200 text-[11px] flex items-start gap-1.5 transition-colors"
                    >
                      <span className="font-mono font-bold text-rose-600 shrink-0">
                        {err.line}번 줄
                      </span>
                      <span className="text-rose-900 leading-snug">{err.message}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              sim.runtimeError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {sim.runtimeError}
                </div>
              )
            )}

            {/* White IDE Code Editor (line numbers + syntax highlighting + error line highlight) */}
            <CodeEditor
              value={code}
              onChange={onCodeChange}
              minHeight={230}
              errorLines={sim.codeErrors || []}
              focusLine={focusLine}
            />

            {/* Integrated Collapsible Serial Monitor */}
            <div className="rounded-xl bg-white border border-[#BAE6FD] overflow-hidden shadow-sm shrink-0">
              <div className="px-3 py-1.5 bg-[#E6F4FE]/80 border-b border-[#BAE6FD]/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowSerialMonitor((v) => !v)}
                  className="flex items-center gap-1.5 text-[11px] font-bold text-[#0369A1]"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>시리얼 모니터</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white text-[#0284C7] border border-[#BAE6FD]">
                    {sim.serialLogs.length}
                  </span>
                  {showSerialMonitor ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </button>
                {showSerialMonitor && (
                  <button
                    type="button"
                    onClick={onClearLogs}
                    className="text-[10.5px] px-2 py-0.5 rounded bg-white hover:bg-slate-50 border border-[#BAE6FD] text-slate-600 font-medium"
                  >
                    지우기
                  </button>
                )}
              </div>
              {showSerialMonitor && (
                <div
                  ref={serialLogContainerRef}
                  className="h-32 p-2.5 bg-[#0F172A] font-mono text-[11px] text-slate-200 overflow-y-auto space-y-0.5"
                >
                  {sim.serialLogs.length === 0 ? (
                    <p className="text-slate-400">
                      [코드 실행] 버튼을 누르면 시리얼 출력이 여기에 표시됩니다.
                    </p>
                  ) : (
                    sim.serialLogs.map((log, i) => (
                      <div key={i} className="leading-snug">
                        <span className="text-slate-500 mr-2">[{log.time}]</span>
                        <span className="text-[#2DD48F]">{log.text}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Teacher Mode Controls Footer */}
      {isTeacherMode && (
        <div className="p-3 border-t border-[#BAE6FD] bg-[#E6F4FE]/85 space-y-2">
          <div className="text-[11px] font-bold text-[#0369A1]">
            선생님 수업 관리 도구
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={onOpenLessonStudio}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] border border-[#02A2EC]/30 text-[#0284C7] text-xs font-semibold"
              title="여러 수업의 이론·루브릭·퀴즈를 미리 만들고 관리합니다"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              수업 스튜디오
            </button>
            <button
              onClick={onCopyShareLink}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F]/60 text-emerald-700 text-xs font-semibold"
              title="현재 연결된 회로와 코드를 URL 링크로 만들어 학생들에게 공유합니다"
            >
              <Share2 className="w-3.5 h-3.5" />
              공유 링크 복사
            </button>
            <button
              onClick={onCaptureAnswerCircuit}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-[#FBBF24]/60 text-amber-800 text-xs font-semibold"
              title="현재 캔버스의 부품 배치, 배선, 코드를 학생용 시작(기본) 회로로 저장합니다"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              기본 회로로 저장
            </button>
            {onSaveAsAnswerCircuit && (
              <button
                onClick={onSaveAsAnswerCircuit}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-300/70 text-indigo-700 text-xs font-semibold"
                title="현재 캔버스의 부품 배치, 배선, 코드를 이 모듈의 정답 회로와 자동 채점 규칙으로 저장합니다"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                정답 회로로 저장
              </button>
            )}
            <button
              onClick={onExportLessonJson}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              JSON 내보내기
            </button>
            <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              JSON 불러오기
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then(onImportLessonJson);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}
    </aside>
  );
};
