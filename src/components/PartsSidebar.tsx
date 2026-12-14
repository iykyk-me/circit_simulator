import React, { useRef, useState } from 'react';
import { Plus, Upload, Cpu, Layers, CheckCircle2 } from 'lucide-react';
import { PartDefinition } from '../types/circuit';
import { BUILTIN_PARTS, LED_PART_TYPES } from '../parts/catalog';
import { parseFzpzFile } from '../parts/fzpzImporter';

const LED_COLOR_OPTIONS = [
  { type: 'led-red', label: '🔴 빨강 (Red)' },
  { type: 'led-yellow', label: '🟡 노랑 (Yellow)' },
  { type: 'led-green', label: '🟢 초록 (Green)' },
  { type: 'led-blue', label: '🔵 파랑 (Blue)' },
  { type: 'led-white', label: '⚪ 하양 (White)' },
];

interface PartsSidebarProps {
  availablePartTypes: string[];
  customParts: PartDefinition[];
  isTeacherMode: boolean;
  onAddPart: (partType: string) => void;
  onImportFzpz: (part: PartDefinition) => void;
  onToggleAvailablePart: (partType: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  board: '보드',
  sensor: '센서',
  actuator: '구동/출력',
  power: '전원',
  basic: '기초 부품',
  fritzing: 'Fritzing 가져옴',
};

export const PartsSidebar: React.FC<PartsSidebarProps> = ({
  availablePartTypes,
  customParts,
  isTeacherMode,
  onAddPart,
  onImportFzpz,
  onToggleAvailablePart,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [selectedLedType, setSelectedLedType] = useState<string>('led-red');

  const allParts = [...BUILTIN_PARTS, ...customParts];
  const rawDisplayed = isTeacherMode
    ? allParts
    : allParts.filter((p) => availablePartTypes.includes(p.type) || p.isFritzingImported);

  // Collapse the 5 LED color variants into a single LED card (anchored at 'led-red')
  const hasAnyLed = rawDisplayed.some((p) => LED_PART_TYPES.includes(p.type));
  const displayedParts = rawDisplayed.filter((p) => {
    if (!LED_PART_TYPES.includes(p.type)) return true;
    return p.type === 'led-red';
  });
  // Fallback if led-red wasn't in availablePartTypes but another LED color was
  if (hasAnyLed && !displayedParts.some((p) => p.type === 'led-red')) {
    const firstLed = rawDisplayed.find((p) => LED_PART_TYPES.includes(p.type));
    if (firstLed) displayedParts.push(firstLed);
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const partDef = await parseFzpzFile(file);
      onImportFzpz(partDef);
      setImportSuccess(`"${partDef.name}" 부품 추가됨 (핀 ${partDef.pins.length}개)`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '파일을 읽을 수 없습니다.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full shrink-0">
      <div className="p-3.5 border-b border-slate-800">
        <div className="flex items-center gap-2 text-slate-100 font-semibold text-sm">
          <Cpu className="w-4 h-4 text-emerald-400" />
          <span>Fritzing 부품함</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          {isTeacherMode
            ? '수업에 제공할 부품을 체크하거나 캔버스에 추가하세요.'
            : '부품을 클릭하면 회로 작업판에 추가됩니다.'}
        </p>
      </div>

      {/* Parts List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {displayedParts.map((part) => {
          const isLedGroup = LED_PART_TYPES.includes(part.type);
          const effectiveType = isLedGroup ? selectedLedType : part.type;
          const isEnabled = isLedGroup
            ? LED_PART_TYPES.some((t) => availablePartTypes.includes(t))
            : availablePartTypes.includes(part.type);

          return (
            <div
              key={isLedGroup ? 'led-group' : part.type}
              className="group rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 hover:border-emerald-500/50 p-2.5 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {isLedGroup ? '5mm LED (색상 선택)' : part.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-700 text-slate-300">
                      {CATEGORY_LABELS[part.category] || part.category}
                    </span>
                    {(isLedGroup || part.kitQty) && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                        키트 ×{isLedGroup ? 5 : part.kitQty}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400">핀 {part.pins.length}개</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isTeacherMode && (
                    <button
                      onClick={() => onToggleAvailablePart(effectiveType)}
                      title={isEnabled ? '학생에게 숨기기' : '학생에게 제공'}
                      className={`p-1 rounded text-xs ${
                        isEnabled
                          ? 'text-emerald-400 bg-emerald-500/10'
                          : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => onAddPart(effectiveType)}
                    title="캔버스에 부품 추가"
                    className="p-1.5 rounded-md bg-emerald-600/20 text-emerald-300 hover:bg-emerald-500 hover:text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {isLedGroup ? (
                <div className="mt-2">
                  <select
                    value={selectedLedType}
                    onChange={(e) => setSelectedLedType(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 hover:border-emerald-500/60 text-slate-100 text-[11px] rounded-md px-2 py-1 focus:outline-none focus:border-emerald-400"
                  >
                    {LED_COLOR_OPTIONS.map((opt) => (
                      <option key={opt.type} value={opt.type}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 mt-1.5 leading-snug line-clamp-2">
                  {part.description}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Real Fritzing .fzpz Importer */}
      <div className="p-3 border-t border-slate-800 bg-slate-900/95">
        <input
          ref={fileInputRef}
          type="file"
          accept=".fzpz,.zip"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-dashed border-slate-600 hover:border-emerald-400 text-xs font-medium text-slate-200 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-emerald-400" />
          <span>Fritzing (.fzpz) 부품 불러오기</span>
        </button>
        <p className="text-[10px] text-slate-500 mt-1.5 flex items-center gap-1">
          <Layers className="w-3 h-3 shrink-0" />
          실제 Fritzing 부품 파일을 올려 바로 사용 가능
        </p>
        {importError && <p className="text-[11px] text-rose-400 mt-1.5">{importError}</p>}
        {importSuccess && <p className="text-[11px] text-emerald-400 mt-1.5">{importSuccess}</p>}
      </div>
    </aside>
  );
};
