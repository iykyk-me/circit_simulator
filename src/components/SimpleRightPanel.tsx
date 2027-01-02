import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Trash2,
  FolderOpen,
  Cpu,
  Droplets,
  ChevronDown,
  ChevronUp,
  Terminal,
  RotateCcw,
  X,
} from 'lucide-react';
import { PinGuideItem, PlacedPart, SimulationState, ValidationResult } from '../types/circuit';
import { parseIntelHex } from '../engine/stk500Uploader';
import { CodeEditor } from './CodeEditor';

const GUIDE_COLOR_PALETTE = [
  '#EF4444',
  '#EAB308',
  '#3B82F6',
  '#10B981',
  '#A855F7',
  '#F97316',
  '#14B8A6',
  '#1E293B',
];

interface SimpleRightPanelProps {
  parts: PlacedPart[];
  pinGuides: PinGuideItem[];
  focusedGuideId: string | null;
  onFocusGuide: (guideId: string | null) => void;
  validation: ValidationResult;
  code: string;
  defaultTestCode: string;
  onCodeChange: (nextCode: string) => void;
  sim: SimulationState;
  onSoilMoistureChange: (percent: number) => void;
  onClearLogs: () => void;
  isEditorMode: boolean;
  onUpdatePinGuides?: (nextGuides: PinGuideItem[]) => void;
  hexFilename?: string;
  hexContent?: string;
  onAttachHex?: (payload: { filename: string; content: string } | null) => void;
  onOpenBoardModal?: () => void;
}

export const SimpleRightPanel: React.FC<SimpleRightPanelProps> = ({
  parts,
  pinGuides,
  focusedGuideId,
  onFocusGuide,
  validation,
  code,
  defaultTestCode,
  onCodeChange,
  sim,
  onSoilMoistureChange,
  onClearLogs,
  isEditorMode,
  onUpdatePinGuides,
  hexFilename,
  hexContent,
  onAttachHex,
  onOpenBoardModal,
}) => {
  const [codeExpanded, setCodeExpanded] = useState(true);
  const [hexError, setHexError] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState(370);
  const [isResizing, setIsResizing] = useState(false);
  const inoInputRef = useRef<HTMLInputElement>(null);
  const hexInputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const hasSoilSensor = parts.some((p) => p.type === 'soil-moisture');

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [sim.serialLogs]);

  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e: MouseEvent) => {
      const next = Math.max(310, Math.min(620, window.innerWidth - e.clientX));
      setPanelWidth(next);
    };
    const onUp = () => setIsResizing(false);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizing]);

  const rulePassedMap = new Map<string, boolean>();
  for (const rs of validation.ruleStatuses) {
    rulePassedMap.set(rs.rule.id, rs.passed);
  }

  const totalWithRules = pinGuides.filter((g) => g.rule).length;
  const passedWithRules = pinGuides.filter((g) => g.rule && rulePassedMap.get(g.rule.id)).length;

  const handleInoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onCodeChange(text);
    setCodeExpanded(true);
  };

  const handleHexFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setHexError(null);
    try {
      const text = await file.text();
      if (!text.trimStart().startsWith(':')) {
        setHexError('올바른 Intel HEX(.hex) 파일이 아닙니다.');
        return;
      }
      parseIntelHex(text);
      onAttachHex?.({ filename: file.name, content: text });
    } catch (err) {
      setHexError(err instanceof Error ? err.message : '.hex 파일 파싱 실패');
    }
  };

  const updateGuide = (id: string, patch: Partial<PinGuideItem>) => {
    if (!onUpdatePinGuides) return;
    onUpdatePinGuides(pinGuides.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const deleteGuide = (id: string) => {
    if (!onUpdatePinGuides) return;
    if (focusedGuideId === id) onFocusGuide(null);
    onUpdatePinGuides(pinGuides.filter((g) => g.id !== id));
  };

  const addEmptyGuide = () => {
    if (!onUpdatePinGuides) return;
    const color = GUIDE_COLOR_PALETTE[pinGuides.length % GUIDE_COLOR_PALETTE.length];
    onUpdatePinGuides([
      ...pinGuides,
      {
        id: `pg-${Date.now().toString(36)}`,
        fromLabel: '아두이노 D13',
        toLabel: '부품 핀',
        note: '',
        color,
        isNew: true,
      },
    ]);
  };

  const cycleColor = (g: PinGuideItem) => {
    const idx = GUIDE_COLOR_PALETTE.indexOf(g.color);
    const next = GUIDE_COLOR_PALETTE[(idx + 1) % GUIDE_COLOR_PALETTE.length];
    updateGuide(g.id, { color: next });
  };

  return (
    <aside
      style={{ width: panelWidth }}
      className="relative h-full bg-white border-l border-slate-200 flex flex-col shrink-0 select-text"
    >
      {/* Drag Resize Handle */}
      <div
        onMouseDown={() => setIsResizing(true)}
        title="좌우로 끌어 패널 너비 조절"
        className="hidden lg:block absolute top-0 left-0 w-1.5 h-full -translate-x-0.5 cursor-col-resize hover:bg-[#02A2EC]/40 z-20 transition-colors"
      />

      {/* SECTION 1: Hero Pin Connection Guide (always visible, NO tabs!) */}
      <div className="flex-[1.2] min-h-0 flex flex-col border-b border-slate-200">
        <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2 shrink-0 bg-slate-50/70">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5">
              <span>📍 이 단계 핵심 핀 연결표</span>
              {isEditorMode && (
                <span className="text-[11px] font-bold text-indigo-600">(편집)</span>
              )}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isEditorMode
                ? '문구를 고치거나 [연결선 → 핀표 자동 생성]을 눌러 주세요.'
                : '줄을 누르면 왼쪽 회로에서 해당 핀과 선이 크게 강조됩니다.'}
            </p>
          </div>
          {!isEditorMode && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                validation.hasShortCircuit
                  ? 'bg-rose-100 text-rose-700'
                  : totalWithRules > 0 && passedWithRules === totalWithRules
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {validation.hasShortCircuit
                ? '합선 주의!'
                : totalWithRules > 0
                ? `${passedWithRules}/${totalWithRules} 연결됨`
                : `${pinGuides.length}개 항목`}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {validation.hasShortCircuit && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>5V(+)와 GND(−)가 바로 닿아 합선이 발생했어요! 선을 확인하세요.</span>
            </div>
          )}

          {pinGuides.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
              {isEditorMode
                ? '전선을 연결한 뒤 [연결선 → 핀표 자동 생성]을 누르거나 아래에서 직접 추가하세요.'
                : '등록된 핀 연결 안내가 없습니다.'}
            </div>
          ) : isEditorMode ? (
            pinGuides.map((g) => {
              const isFocused = focusedGuideId === g.id;
              return (
                <div
                  key={g.id}
                  className={`p-2.5 rounded-xl border transition-all space-y-1.5 ${
                    isFocused
                      ? 'border-[#02A2EC] bg-[#F0F9FF] ring-2 ring-[#02A2EC]/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cycleColor(g)}
                      title="색상 변경"
                      className="w-4 h-4 rounded-full border-2 border-white shadow ring-1 ring-slate-300 shrink-0 hover:scale-110 transition-transform"
                      style={{ backgroundColor: g.color }}
                    />
                    <input
                      value={g.fromLabel}
                      onFocus={() => onFocusGuide(g.id)}
                      onChange={(e) => updateGuide(g.id, { fromLabel: e.target.value })}
                      placeholder="출발 핀"
                      className="flex-1 min-w-0 px-1.5 py-1 rounded-md border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#02A2EC] text-[11px] font-bold text-slate-800 focus:outline-none"
                    />
                    <span className="text-slate-400 text-[11px] font-bold shrink-0">→</span>
                    <input
                      value={g.toLabel}
                      onFocus={() => onFocusGuide(g.id)}
                      onChange={(e) => updateGuide(g.id, { toLabel: e.target.value })}
                      placeholder="도착 핀"
                      className="flex-[1.1] min-w-0 px-1.5 py-1 rounded-md border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#02A2EC] text-[11px] font-bold text-slate-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => updateGuide(g.id, { isNew: !g.isNew })}
                      title="이번 단계 새로 추가된 핀 강조 배지"
                      className={`px-1 py-0.5 rounded text-[10px] font-extrabold border shrink-0 transition-colors ${
                        g.isNew
                          ? 'bg-amber-100 border-amber-300 text-amber-800'
                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      NEW
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGuide(g.id)}
                      title="삭제"
                      className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={g.note || ''}
                    onChange={(e) => updateGuide(g.id, { note: e.target.value })}
                    placeholder="한 줄 설명 메모 (선택 · 예: 220Ω 저항 직렬)"
                    className="w-full px-2 py-1 rounded-md border border-slate-100 bg-slate-50/70 focus:bg-white focus:border-[#02A2EC] text-[11px] text-slate-600 focus:outline-none"
                  />
                </div>
              );
            })
          ) : (
            pinGuides.map((g) => {
              const isFocused = focusedGuideId === g.id;
              const passed = g.rule ? Boolean(rulePassedMap.get(g.rule.id)) : true;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onFocusGuide(isFocused ? null : g.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex flex-col gap-1 ${
                    isFocused
                      ? 'border-[#02A2EC] bg-[#E0F5FE]/70 ring-2 ring-[#02A2EC]/25 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-[#02A2EC]/50 hover:bg-sky-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: g.color }}
                      />
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white font-mono text-xs font-extrabold whitespace-nowrap">
                        {g.fromLabel}
                      </span>
                      <span className="text-xs font-black text-[#0284C7]">→</span>
                      <span
                        className="px-2 py-0.5 rounded-md text-white text-xs font-extrabold whitespace-nowrap"
                        style={{ backgroundColor: g.color }}
                      >
                        {g.toLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {g.isNew && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-extrabold">
                          NEW
                        </span>
                      )}
                      {g.rule ? (
                        passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400" />
                        )
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      )}
                    </div>
                  </div>
                  {g.note && (
                    <div className="text-[11px] text-slate-500 pl-4 leading-snug">{g.note}</div>
                  )}
                </button>
              );
            })
          )}

          {isEditorMode && (
            <button
              type="button"
              onClick={addEmptyGuide}
              className="w-full py-2 rounded-xl border border-dashed border-[#02A2EC]/50 bg-sky-50/50 hover:bg-sky-50 text-[#0284C7] text-xs font-bold flex items-center justify-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              연결 항목 추가
            </button>
          )}
        </div>
      </div>

      {/* SECTION 2: Verification Test Code & Result */}
      <div className="flex-1 min-h-0 flex flex-col bg-slate-50/50">
        <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => setCodeExpanded((v) => !v)}
            className="flex items-center gap-1.5 text-sm font-extrabold text-[#0F172A] hover:text-[#0284C7]"
          >
            <span>⚡ 연결 확인용 테스트 코드</span>
            {codeExpanded ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div className="flex items-center gap-1.5">
            {isEditorMode && (
              <>
                <input
                  ref={inoInputRef}
                  type="file"
                  accept=".ino,.txt,.cpp,.c"
                  onChange={handleInoFile}
                  className="hidden"
                />
                <input
                  ref={hexInputRef}
                  type="file"
                  accept=".hex"
                  onChange={handleHexFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => inoInputRef.current?.click()}
                  title="PC의 .ino 테스트 코드 파일을 불러옵니다"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold"
                >
                  <FolderOpen className="w-3 h-3" />
                  .ino
                </button>
                <button
                  type="button"
                  onClick={() => hexInputRef.current?.click()}
                  title="아두이노 IDE에서 내보낸 .hex 파일을 이 모듈에 첨부해 DB에 저장합니다"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-bold"
                >
                  <Cpu className="w-3 h-3" />
                  .hex 첨부
                </button>
              </>
            )}
            {!isEditorMode && code !== defaultTestCode && (
              <button
                type="button"
                onClick={() => onCodeChange(defaultTestCode)}
                title="기본 확인 코드로 되돌리기"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                초기화
              </button>
            )}
          </div>
        </div>

        {/* Attached .hex badge (shown to both teacher and student!) */}
        {(hexFilename || hexError) && (
          <div className="px-3 pt-2 shrink-0">
            {hexError && (
              <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-center justify-between gap-2">
                <span>{hexError}</span>
                <button type="button" onClick={() => setHexError(null)}>
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {hexFilename && hexContent && (
              <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">보드용 .hex: {hexFilename}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onOpenBoardModal && (
                    <button
                      type="button"
                      onClick={onOpenBoardModal}
                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                    >
                      보드 업로드
                    </button>
                  )}
                  {isEditorMode && onAttachHex && (
                    <button
                      type="button"
                      onClick={() => onAttachHex(null)}
                      title="첨부된 .hex 제거"
                      className="p-0.5 text-emerald-700 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Soil Moisture Slider when sensor is placed */}
        {hasSoilSensor && (
          <div className="mx-3 mt-2 p-2.5 rounded-xl bg-[#E0F5FE]/70 border border-[#02A2EC]/25 shrink-0 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-[#0369A1]">
              <span className="flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5" />
                흙 수분 조절 (테스트)
              </span>
              <span className="font-mono">
                {sim.soilMoisturePercent}% (값 {sim.soilAnalogRaw})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={sim.soilMoisturePercent}
              onChange={(e) => onSoilMoistureChange(Number(e.target.value))}
              className="w-full accent-[#02A2EC]"
            />
          </div>
        )}

        {/* Code Editor */}
        {codeExpanded && (
          <div className="flex-1 min-h-[120px] m-3 mb-2 rounded-xl overflow-hidden border border-slate-300 shadow-inner">
            <CodeEditor
              value={code}
              onChange={onCodeChange}
              errorLines={sim.codeErrors || []}
            />
          </div>
        )}

        {/* Serial / Execution Output */}
        <div className="mx-3 mb-3 rounded-xl bg-white border border-slate-200 flex flex-col shrink-0 max-h-[125px]">
          <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-[#0284C7]" />
              동작 확인 결과
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`font-bold ${
                  sim.isRunning ? 'text-emerald-600' : 'text-slate-400'
                }`}
              >
                {sim.isRunning ? '● 실행 중' : '대기 중'}
              </span>
              {sim.serialLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-slate-400 hover:text-slate-700 font-semibold"
                >
                  지우기
                </button>
              )}
            </div>
          </div>
          <div
            ref={logRef}
            className="p-2.5 overflow-y-auto font-mono text-[11px] leading-relaxed text-slate-700 space-y-0.5 min-h-[48px]"
          >
            {sim.runtimeError && (
              <div className="text-rose-600 font-bold">오류: {sim.runtimeError}</div>
            )}
            {sim.serialLogs.length === 0 ? (
              <div className="text-slate-400 font-sans">
                상단 [▶ 동작 확인] 버튼을 눌러 연결한 부품이 잘 작동하는지 확인하세요.
              </div>
            ) : (
              sim.serialLogs.slice(-30).map((log, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-slate-400 shrink-0">{log.time}</span>
                  <span className="break-all">{log.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
