import React, { useState } from 'react';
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
  Award,
  FolderKanban,
  ExternalLink,
  Presentation,
  Sprout,
  Sun,
  Thermometer,
} from 'lucide-react';
import { CropProfile, Lesson, SimulationState, StudioModuleKey, ValidationResult } from '../types/circuit';
import { CodeCircuitMatchResult } from '../engine/codeCircuitMatcher';
import { toEmbedUrl } from '../engine/excelTemplate';
import { CROP_PRESETS, moisturePercentToAnalogHint } from '../data/crops';

interface RightPanelProps {
  lesson: Lesson;
  code: string;
  onCodeChange: (code: string) => void;
  validation: ValidationResult;
  codeMatch: CodeCircuitMatchResult;
  sim: SimulationState;
  isTeacherMode: boolean;
  onSoilMoistureChange: (percent: number) => void;
  onClearLogs: () => void;
  onCaptureAnswerCircuit: () => void;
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
}

export const RightPanel: React.FC<RightPanelProps> = ({
  lesson,
  code,
  onCodeChange,
  validation,
  codeMatch,
  sim,
  isTeacherMode,
  onSoilMoistureChange,
  onClearLogs,
  onCaptureAnswerCircuit,
  onCopyShareLink,
  onOpenLessonStudio,
  onExportLessonJson,
  onImportLessonJson,
  quizAnswers,
  onSelectQuizAnswer,
  crop,
  onCropChange,
  cropGrowth,
  onResetCropGrowth,
  autoEvaporate,
  onToggleAutoEvaporate,
  enabledModules,
}) => {
  const allowedTabs: StudioModuleKey[] =
    enabledModules && enabledModules.length > 0
      ? enabledModules
      : ['theory', 'check', 'code', 'crop', 'quiz', 'serial'];
  const [activeTab, setActiveTab] = useState<StudioModuleKey>('check');
  const effectiveTab = allowedTabs.includes(activeTab) ? activeTab : allowedTabs[0];
  const [copied, setCopied] = useState(false);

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

  return (
    <aside className="w-[410px] bg-slate-900 border-l border-slate-800 flex flex-col h-full shrink-0">
      {/* Interactive Smart Farm Environment Controls (Soil Moisture Slider) */}
      <div className="p-3.5 border-b border-slate-800 bg-slate-900/95">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <Droplets className="w-4 h-4" />
            <span>화분 토양 수분 시뮬레이션</span>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-sky-300 border border-slate-700">
            수분 {sim.soilMoisturePercent}% (A0: {sim.soilAnalogRaw})
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={sim.soilMoisturePercent}
          onChange={(e) => onSoilMoistureChange(Number(e.target.value))}
          className="w-full accent-sky-400 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
          <span>🏜️ 건조함 (물 필요 / 값 높음)</span>
          <span>💧 촉촉함 (충분 / 값 낮음)</span>
        </div>

        {/* Live Hardware Status Pills */}
        <div className="grid grid-cols-2 gap-1.5 mt-3">
          <div
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center border ${
              sim.ledOn
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            5mm LED: {sim.ledOn ? 'ON 🔴' : 'OFF'}
          </div>
          <div
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center border ${
              sim.buzzerOn
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            피에조 부저: {sim.buzzerOn ? '울림 🔊' : '꺼짐'}
          </div>
          <div
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center border ${
              sim.pumpRunning
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            워터펌프: {sim.pumpRunning ? '작동 중 💧' : '정지'}
          </div>
          <div
            className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center border ${
              sim.isRunning
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            USB 전원: {sim.isRunning ? '연결됨 🔌' : '대기'}
          </div>
        </div>
      </div>

      {/* Tabs (filtered by instructor's assembled modular blocks!) */}
      <div
        className="grid border-b border-slate-800 text-[10.5px] font-medium"
        style={{ gridTemplateColumns: `repeat(${allowedTabs.length}, minmax(0, 1fr))` }}
      >
        {allowedTabs.includes('theory') && (
          <button
            onClick={() => setActiveTab('theory')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'theory'
                ? 'border-sky-400 text-sky-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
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
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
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
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-3 h-3" />
            코드
          </button>
        )}
        {allowedTabs.includes('crop') && (
          <button
            onClick={() => setActiveTab('crop')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'crop'
                ? 'border-lime-400 text-lime-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sprout className="w-3 h-3" />
            작물
          </button>
        )}
        {allowedTabs.includes('quiz') && (
          <button
            onClick={() => setActiveTab('quiz')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'quiz'
                ? 'border-amber-400 text-amber-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <HelpCircle className="w-3 h-3" />
            퀴즈
          </button>
        )}
        {allowedTabs.includes('serial') && (
          <button
            onClick={() => setActiveTab('serial')}
            className={`py-2.5 flex items-center justify-center gap-0.5 border-b-2 transition-colors ${
              effectiveTab === 'serial'
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3 h-3" />
            시리얼
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {effectiveTab === 'theory' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-500/40">
              <div className="text-[10px] font-bold text-sky-400">{lesson.courseName || '피지컬 코딩 수업'}</div>
              <div className="text-sm font-bold text-white mt-0.5">{lesson.title}</div>
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{lesson.description}</p>
            </div>

            {/* Embedded PDF / PPTX / Google Slides / YouTube / Video Viewer */}
            {(lesson.theoryMedia || []).map((media) => {
              const embedSrc = toEmbedUrl(media.kind, media.url);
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
                  className="rounded-xl bg-slate-950 border border-slate-700 overflow-hidden"
                >
                  <div className="px-3 py-2 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Presentation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="font-semibold text-white truncate">{media.title}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 shrink-0">
                        {kindBadge}
                      </span>
                    </div>
                    {!media.url.startsWith('blob:') && (
                      <a
                        href={media.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 shrink-0"
                      >
                        크게 보기
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {media.kind === 'video' ? (
                    <video
                      src={media.url}
                      controls
                      className="w-full max-h-60 bg-black"
                    />
                  ) : (
                    <iframe
                      src={embedSrc}
                      title={media.title}
                      className={`w-full ${media.kind === 'youtube' ? 'aspect-video' : 'h-56 bg-white'}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  )}
                </div>
              );
            })}

            {(lesson.theory || []).length === 0 && (lesson.theoryMedia || []).length === 0 ? (
              <p className="text-slate-500 text-center py-6">등록된 수업 이론이 없습니다.</p>
            ) : (
              (lesson.theory || []).map((sec) => (
                <div
                  key={sec.id}
                  className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-1.5"
                >
                  <h4 className="font-bold text-sky-300">{sec.title}</h4>
                  <p className="text-slate-200 leading-relaxed whitespace-pre-line">{sec.body}</p>
                  {sec.tip && (
                    <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                      💡 {sec.tip}
                    </div>
                  )}
                </div>
              ))
            )}

            {(lesson.rubricCriteria || []).length > 0 && (
              <div className="space-y-2 pt-2">
                <h4 className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  이 차시의 루브릭 평가 기준 (생기부 연계)
                </h4>
                {(lesson.rubricCriteria || []).map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1 text-[11px]"
                  >
                    <div className="font-bold text-amber-200">{r.domain}</div>
                    <div className="text-emerald-300">• 상: {r.high}</div>
                    <div className="text-slate-300">• 중: {r.mid}</div>
                    <div className="text-slate-400">• 하: {r.low}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {effectiveTab === 'crop' && (() => {
          const isDry = sim.soilMoisturePercent < crop.soilMoistureMin;
          const isOverwet = sim.soilMoisturePercent > crop.soilMoistureMax;
          const isOptimal = !isDry && !isOverwet;
          const stageLabel =
            cropGrowth >= 100
              ? `🏆 ${crop.name} 수확 성공!`
              : cropGrowth >= 65
              ? '🌸 꽃/열매 단계'
              : cropGrowth >= 30
              ? '🌿 잎 성장 단계'
              : '🌱 새싹 단계';
          const recommendedThreshold = moisturePercentToAnalogHint(crop.soilMoistureMin);

          return (
            <div className="space-y-3 text-xs">
              {/* Live Plant Growth & Environment Status Card */}
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  isOptimal
                    ? 'bg-emerald-950/40 border-emerald-500/50'
                    : isDry
                    ? 'bg-amber-950/40 border-amber-500/50'
                    : 'bg-sky-950/40 border-sky-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{crop.emoji}</span>
                    <div>
                      <div className="font-bold text-white text-sm">{crop.name}</div>
                      <div className="text-[11px] text-slate-300">{stageLabel}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-xs font-bold ${
                        isOptimal ? 'text-emerald-300' : isDry ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      {isOptimal
                        ? '✨ 적정 수분 유지 중'
                        : isDry
                        ? '🏜️ 건조! 급수 필요'
                        : '🌊 과습 주의!'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      성장도 {cropGrowth}%
                    </div>
                  </div>
                </div>

                {/* Growth Progress Bar */}
                <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-700">
                  <div
                    className="h-full bg-gradient-to-r from-lime-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${cropGrowth}%` }}
                  />
                </div>

                {/* Evaporation Test Toggle */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    onClick={onToggleAutoEvaporate}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                      autoEvaporate
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Sun className={`w-3.5 h-3.5 ${autoEvaporate ? 'animate-spin' : ''}`} />
                    {autoEvaporate ? '☀️ 자동 증발 테스트 ON' : '☀️ 자동 증발 테스트 켜기'}
                  </button>
                  <button
                    onClick={onResetCropGrowth}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-slate-400"
                  >
                    초기화
                  </button>
                </div>
              </div>

              {/* Crop Selector */}
              <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-2.5">
                <div className="font-bold text-lime-300">1. 재배할 나만의 작물 선택</div>
                <select
                  value={crop.id}
                  onChange={(e) => {
                    const preset = CROP_PRESETS.find((p) => p.id === e.target.value);
                    if (preset) onCropChange({ ...preset });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-semibold"
                >
                  {CROP_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.name} (적정 수분 {p.soilMoistureMin}~{p.soilMoistureMax}%)
                    </option>
                  ))}
                </select>
                {crop.id === 'custom' && (
                  <input
                    value={crop.name}
                    onChange={(e) => onCropChange({ ...crop, name: e.target.value })}
                    placeholder="직접 조사한 작물 이름을 입력하세요 (예: 로즈마리)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                )}

                {/* Extensible Multi-Sensor Cultivation Environment Inputs */}
                <div className="font-bold text-sky-300 pt-1">
                  2. 조사한 재배 환경 조건 (센서 확장 지원)
                </div>

                {/* Soil Moisture Range (Active now!) */}
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-sky-300 flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5" />
                      적정 토양 수분 범위 (%) — 현재 연동됨
                    </span>
                    <span className="font-mono text-amber-300">
                      추천 dryThreshold ≈ {recommendedThreshold}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400">최소 수분 (% 이하 급수)</label>
                      <input
                        type="number"
                        min={5}
                        max={90}
                        value={crop.soilMoistureMin}
                        onChange={(e) =>
                          onCropChange({ ...crop, soilMoistureMin: Number(e.target.value) || 0 })
                        }
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">최대 수분 (% 이상 과습)</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={crop.soilMoistureMax}
                        onChange={(e) =>
                          onCropChange({ ...crop, soilMoistureMax: Number(e.target.value) || 100 })
                        }
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Future Expansion Sensors: Temperature & Light */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg bg-slate-950/50 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Thermometer className="w-3 h-3 text-rose-400" />
                      적정 온도 (°C · 확장)
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={crop.tempMinC}
                        onChange={(e) =>
                          onCropChange({ ...crop, tempMinC: Number(e.target.value) || 0 })
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[11px]"
                      />
                      <span className="text-slate-500">~</span>
                      <input
                        type="number"
                        value={crop.tempMaxC}
                        onChange={(e) =>
                          onCropChange({ ...crop, tempMaxC: Number(e.target.value) || 30 })
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[11px]"
                      />
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-950/50 border border-slate-800/80 space-y-1">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Sun className="w-3 h-3 text-amber-400" />
                      적정 일조량 (확장)
                    </span>
                    <select
                      value={crop.lightPreference}
                      onChange={(e) =>
                        onCropChange({
                          ...crop,
                          lightPreference: e.target.value as CropProfile['lightPreference'],
                        })
                      }
                      className="w-full px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white text-[11px]"
                    >
                      <option value="양지(강광)">양지(강광)</option>
                      <option value="반양지(중광)">반양지(중광)</option>
                      <option value="반음지(약광)">반음지(약광)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400">
                    재배 환경 조사 내용 (생기부 세특 기록에 자동 포함)
                  </label>
                  <textarea
                    rows={2}
                    value={crop.researchNotes}
                    onChange={(e) => onCropChange({ ...crop, researchNotes: e.target.value })}
                    placeholder="조사한 작물의 생육 특징과 급수 조건을 적어주세요."
                    className="w-full mt-1 p-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 resize-none"
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {effectiveTab === 'quiz' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 flex items-center justify-between">
              <div>
                <div className="font-bold text-amber-200">루브릭 형성평가 퀴즈</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  문제를 풀면 생기부 제출 기록에 자동 반영됩니다.
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold text-amber-300">
                  {quizCorrectCount}/{quizList.length}
                </div>
                <div className="text-[10px] text-slate-400">정답</div>
              </div>
            </div>

            {quizList.length === 0 ? (
              <p className="text-slate-500 text-center py-6">등록된 퀴즈 문항이 없습니다.</p>
            ) : (
              quizList.map((q, qi) => {
                const chosen = quizAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = chosen === q.answerIndex;

                return (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                        {q.rubricDomain}
                      </span>
                      {answered && (
                        <span
                          className={`text-[11px] font-bold ${
                            isCorrect ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isCorrect ? '정답 ✓' : '다시 확인해 보세요'}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-white leading-snug">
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
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 font-semibold'
                                : selected
                                ? 'bg-rose-500/20 border-rose-400 text-rose-100'
                                : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:border-slate-500'
                            }`}
                          >
                            {oi + 1}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-700 text-[11px] text-slate-300 leading-relaxed">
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
            {/* Score Banner */}
            <div
              className={`p-3 rounded-xl border ${
                validation.hasShortCircuit
                  ? 'bg-rose-950/60 border-rose-500/60'
                  : validation.isValid
                  ? 'bg-emerald-950/60 border-emerald-500/60'
                  : 'bg-slate-800/70 border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">회로 연결 완성도</span>
                <span
                  className={`text-lg font-bold ${
                    validation.hasShortCircuit
                      ? 'text-rose-400'
                      : validation.isValid
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {validation.score}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mt-2">
                <div
                  className={`h-full transition-all duration-300 ${
                    validation.hasShortCircuit
                      ? 'bg-rose-500'
                      : validation.isValid
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                  style={{ width: `${validation.score}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">{lesson.description}</p>
            </div>

            {/* Short-circuit or Success Alerts */}
            {validation.issues
              .filter((i) => i.severity === 'error' || i.severity === 'success')
              .map((issue) => (
                <div
                  key={issue.id}
                  className={`p-3 rounded-lg border text-xs ${
                    issue.severity === 'error'
                      ? 'bg-rose-950/70 border-rose-500/60 text-rose-200'
                      : 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    {issue.severity === 'error' ? (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    {issue.title}
                  </div>
                  <p className="mt-1 opacity-90 leading-relaxed">{issue.detail}</p>
                </div>
              ))}

            {/* Live Code-to-Circuit Pin Verification (no Arduino IDE required!) */}
            {codeMatch.diagnostics.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                    🔍 현재 웹 코드 ↔ 회로 핀 실시간 대조
                  </h4>
                  {codeMatch.allMatched && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      코드·회로 일치 ✓
                    </span>
                  )}
                </div>
                {codeMatch.diagnostics.map((d) => (
                  <div
                    key={d.id}
                    className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                      d.status === 'ok'
                        ? 'bg-emerald-950/30 border-emerald-700/40 text-emerald-200'
                        : d.status === 'warning'
                        ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {d.status === 'ok' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : d.status === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{d.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Checklist of Electrical Rules */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                필수 연결 체크리스트 (브레드보드 경유 자동 인식)
              </h4>
              {validation.ruleStatuses.map(({ rule, passed }) => (
                <div
                  key={rule.id}
                  className={`p-2.5 rounded-lg border text-xs transition-colors ${
                    passed
                      ? 'bg-emerald-950/30 border-emerald-700/40 text-emerald-200'
                      : 'bg-slate-800/50 border-slate-700/70 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span>{rule.description}</span>
                  </div>
                  {!passed && (
                    <p className="text-[11px] text-slate-400 mt-1 pl-6 leading-snug">{rule.hint}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {effectiveTab === 'code' && (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs text-slate-300 font-medium truncate">
                Arduino C++ 스케치
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 font-medium transition-colors"
                  title="아두이노 IDE에 붙여넣기 위해 코드 복사"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">복사됨</span>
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
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold transition-colors"
                  title="아두이노 IDE에서 바로 열 수 있는 .ino 파일 다운로드"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.ino 다운로드</span>
                </button>
              </div>
            </div>
            {sim.runtimeError && (
              <div className="mb-2 p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-xs text-rose-200">
                {sim.runtimeError}
              </div>
            )}
            <textarea
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              spellCheck={false}
              className="flex-1 min-h-[340px] w-full p-3 rounded-lg bg-slate-950 border border-slate-700 text-emerald-300 font-mono text-xs leading-relaxed focus:outline-none focus:border-emerald-500 resize-none"
            />
          </div>
        )}

        {effectiveTab === 'serial' && (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-300 font-medium">Serial Monitor (9600 baud)</span>
              <button
                onClick={onClearLogs}
                className="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                로그 지우기
              </button>
            </div>
            <div className="flex-1 min-h-[340px] p-3 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs text-slate-200 overflow-y-auto space-y-1">
              {sim.serialLogs.length === 0 ? (
                <p className="text-slate-500">
                  [코드 실행] 버튼을 누르면 아두이노 시리얼 출력이 여기에 표시됩니다.
                </p>
              ) : (
                sim.serialLogs.map((log, i) => (
                  <div key={i} className="leading-snug">
                    <span className="text-slate-500 mr-2">[{log.time}]</span>
                    <span>{log.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Teacher Mode Controls Footer */}
      {isTeacherMode && (
        <div className="p-3 border-t border-amber-500/30 bg-amber-950/20 space-y-2">
          <div className="text-[11px] font-semibold text-amber-300">
            👩‍🏫 선생님 수업 관리 도구
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={onOpenLessonStudio}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold"
              title="여러 수업의 이론·루브릭·퀴즈를 미리 만들고 관리합니다"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              수업 컨텐츠 스튜디오
            </button>
            <button
              onClick={onCopyShareLink}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-semibold"
              title="현재 연결된 회로와 코드를 URL 링크로 만들어 학생들에게 공유합니다"
            >
              <Share2 className="w-3.5 h-3.5" />
              학생용 공유 링크 복사
            </button>
            <button
              onClick={onCaptureAnswerCircuit}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-medium"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              기본 제공 회로로 저장
            </button>
            <button
              onClick={onExportLessonJson}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              수업 JSON 내보내기
            </button>
            <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-medium cursor-pointer">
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
