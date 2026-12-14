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
} from 'lucide-react';
import { Lesson, SimulationState, ValidationResult } from '../types/circuit';

interface RightPanelProps {
  lesson: Lesson;
  code: string;
  onCodeChange: (code: string) => void;
  validation: ValidationResult;
  sim: SimulationState;
  isTeacherMode: boolean;
  onSoilMoistureChange: (percent: number) => void;
  onClearLogs: () => void;
  onCaptureAnswerCircuit: () => void;
  onCopyShareLink: () => void;
  onExportLessonJson: () => void;
  onImportLessonJson: (jsonText: string) => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  lesson,
  code,
  onCodeChange,
  validation,
  sim,
  isTeacherMode,
  onSoilMoistureChange,
  onClearLogs,
  onCaptureAnswerCircuit,
  onCopyShareLink,
  onExportLessonJson,
  onImportLessonJson,
}) => {
  const [activeTab, setActiveTab] = useState<'check' | 'code' | 'serial'>('check');
  const [copied, setCopied] = useState(false);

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

      {/* Tabs */}
      <div className="flex border-b border-slate-800 text-xs font-medium">
        <button
          onClick={() => setActiveTab('check')}
          className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            activeTab === 'check'
              ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          회로 판별 ({validation.passedRules}/{validation.totalRules})
        </button>
        <button
          onClick={() => setActiveTab('code')}
          className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            activeTab === 'code'
              ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          예제 코드
        </button>
        <button
          onClick={() => setActiveTab('serial')}
          className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            activeTab === 'serial'
              ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          시리얼 모니터
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === 'check' && (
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

        {activeTab === 'code' && (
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

        {activeTab === 'serial' && (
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
