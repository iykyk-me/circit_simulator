import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Cpu,
  Layers,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Search,
  Box,
  Radio,
  Cog,
  Puzzle,
  PanelLeftClose,
} from 'lucide-react';
import { ModuleType, PartDefinition, PlacedPart } from '../types/circuit';
import { BUILTIN_PARTS, LED_PART_TYPES } from '../parts/catalog';
import { parseFzpzFile } from '../parts/fzpzImporter';

const LED_COLOR_OPTIONS = [
  { type: 'led-red', label: '🔴 빨강 (Red)' },
  { type: 'led-yellow', label: '🟡 노랑 (Yellow)' },
  { type: 'led-green', label: '🟢 초록 (Green)' },
  { type: 'led-blue', label: '🔵 파랑 (Blue)' },
  { type: 'led-white', label: '⚪ 하양 (White)' },
];

type GroupKey = 'board' | 'basic' | 'sensor' | 'actuator' | 'custom';

interface GroupMeta {
  key: GroupKey;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const PART_GROUPS: GroupMeta[] = [
  { key: 'board', label: '보드', icon: Cpu },
  { key: 'basic', label: '기초 부품', icon: Box },
  { key: 'sensor', label: '센서', icon: Radio },
  { key: 'actuator', label: '액추에이터', icon: Cog },
  { key: 'custom', label: '커스텀 부품', icon: Puzzle },
];

function mapPartToGroup(part: PartDefinition): GroupKey {
  if (part.isFritzingImported || part.category === 'fritzing') return 'custom';
  if (part.category === 'board') return 'board';
  if (part.category === 'sensor') return 'sensor';
  if (part.category === 'actuator') return 'actuator';
  return 'basic'; // basic, power
}

interface PartsSidebarProps {
  availablePartTypes: string[];
  customParts: PartDefinition[];
  isTeacherMode: boolean;
  onAddPart: (partType: string, options?: { resistanceOhms?: number }) => void;
  onImportFzpz: (part: PartDefinition) => void;
  onToggleAvailablePart: (partType: string) => void;
  parts?: PlacedPart[];
  moduleType?: ModuleType;
  onToggleCollapse?: () => void;
}

export const PartsSidebar: React.FC<PartsSidebarProps> = ({
  availablePartTypes,
  customParts,
  isTeacherMode,
  onAddPart,
  onImportFzpz,
  onToggleAvailablePart,
  parts = [],
  moduleType,
  onToggleCollapse,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [selectedLedType, setSelectedLedType] = useState<string>('led-red');
  const [resistorValue, setResistorValue] = useState<string>('220');
  const [resistorUnit, setResistorUnit] = useState<'ohm' | 'kohm'>('ohm');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    board: true,
    basic: true,
    sensor: true,
    actuator: true,
    custom: true,
  });

  const allParts = useMemo(() => [...BUILTIN_PARTS, ...customParts], [customParts]);

  const partCountsByType = useMemo(() => {
    const counts: Record<string, number> = {};
    let ledTotal = 0;
    for (const p of parts) {
      counts[p.type] = (counts[p.type] || 0) + 1;
      if (LED_PART_TYPES.includes(p.type)) {
        ledTotal += 1;
      }
    }
    return { counts, ledTotal };
  }, [parts]);

  const isUnlimitedMode = isTeacherMode || moduleType === 'free-lab';

  const displayedParts = useMemo(() => {
    const rawDisplayed = isTeacherMode
      ? allParts
      : allParts.filter((p) => availablePartTypes.includes(p.type) || p.isFritzingImported);

    // Collapse the 5 LED color variants into a single LED card (anchored at 'led-red')
    const hasAnyLed = rawDisplayed.some((p) => LED_PART_TYPES.includes(p.type));
    const collapsed = rawDisplayed.filter((p) => {
      if (!LED_PART_TYPES.includes(p.type)) return true;
      return p.type === 'led-red';
    });
    if (hasAnyLed && !collapsed.some((p) => p.type === 'led-red')) {
      const firstLed = rawDisplayed.find((p) => LED_PART_TYPES.includes(p.type));
      if (firstLed) collapsed.push(firstLed);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return collapsed;
    return collapsed.filter((p) => {
      const isLedGroup = LED_PART_TYPES.includes(p.type);
      const targetText = `${isLedGroup ? '5mm led 색상 선택' : p.name} ${p.englishName || ''} ${p.description || ''}`.toLowerCase();
      return targetText.includes(q);
    });
  }, [allParts, availablePartTypes, isTeacherMode, searchQuery]);

  const groupedParts = useMemo(() => {
    const buckets: Record<GroupKey, PartDefinition[]> = {
      board: [],
      basic: [],
      sensor: [],
      actuator: [],
      custom: [],
    };
    displayedParts.forEach((p) => {
      buckets[mapPartToGroup(p)].push(p);
    });
    return buckets;
  }, [displayedParts]);

  const visibleGroups = PART_GROUPS.filter((g) => {
    if (g.key === 'custom') return groupedParts.custom.length > 0;
    if (searchQuery.trim()) return groupedParts[g.key].length > 0;
    return isTeacherMode || groupedParts[g.key].length > 0;
  });

  const allExpanded = visibleGroups.length > 0 && visibleGroups.every((g) => openGroups[g.key]);

  const toggleAllGroups = () => {
    const nextVal = !allExpanded;
    setOpenGroups({
      board: nextVal,
      basic: nextVal,
      sensor: nextVal,
      actuator: nextVal,
      custom: nextVal,
    });
  };

  const toggleGroup = (key: GroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const partDef = await parseFzpzFile(file);
      onImportFzpz(partDef);
      setOpenGroups((prev) => ({ ...prev, custom: true }));
      setImportSuccess(`"${partDef.name}" 부품 추가됨 (핀 ${partDef.pins.length}개)`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '파일을 읽을 수 없습니다.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <aside className="w-64 bg-[#E6F4FE] border-r border-[#BAE6FD] flex flex-col h-full shrink-0">
      {/* Header + Search */}
      <div className="p-3 border-b border-[#BAE6FD] bg-[#DDF0FD] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#0369A1] font-bold text-sm">
            <Cpu className="w-4 h-4 text-[#0284C7]" />
            <span>부품함</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleAllGroups}
              className="text-[11px] font-semibold text-[#0284C7] hover:text-[#0369A1] px-1.5 py-0.5 rounded hover:bg-white/60 transition-colors"
            >
              {allExpanded ? '모두 접기' : '모두 펼치기'}
            </button>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="부품함 접기"
                aria-label="부품함 접기"
                className="p-1 rounded-md text-[#0284C7] hover:text-[#0369A1] hover:bg-white/70 transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="부품 검색..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-[#BAE6FD] text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#02A2EC]"
          />
        </div>
      </div>

      {/* Categorized Accordion Parts List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {visibleGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#0369A1]/70">
            일치하는 부품이 없습니다.
          </div>
        ) : (
          visibleGroups.map((group) => {
            const Icon = group.icon;
            const items = groupedParts[group.key];
            const isOpen = Boolean(searchQuery.trim()) || openGroups[group.key];

            return (
              <div
                key={group.key}
                className="rounded-xl bg-white/85 border border-[#BAE6FD] overflow-hidden shadow-sm"
              >
                {/* Category Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 bg-white hover:bg-[#F0F9FF] transition-colors text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#E0F5FE] text-[#0284C7] flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] truncate">
                      {group.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-[#E6F4FE] text-[#0369A1]">
                      {items.length}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[#0284C7]" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {/* Category Items */}
                {isOpen && (
                  <div className="p-2 pt-1.5 space-y-1.5 border-t border-[#E0F2FE] bg-[#F8FCFF]">
                    {items.length === 0 ? (
                      <div className="py-2 text-center text-[11px] text-slate-400">
                        등록된 부품이 없습니다.
                      </div>
                    ) : (
                      items.map((part) => {
                        const isLedGroup = LED_PART_TYPES.includes(part.type);
                        const isResistor = part.type === 'resistor-220';
                        const effectiveType = isLedGroup ? selectedLedType : part.type;
                        const isEnabled = isLedGroup
                          ? LED_PART_TYPES.some((t) => availablePartTypes.includes(t))
                          : availablePartTypes.includes(part.type);

                        const maxQty = isLedGroup ? 5 : part.kitQty ?? 1;
                        const placedCount = isLedGroup
                          ? partCountsByType.ledTotal
                          : partCountsByType.counts[part.type] || 0;

                        const isUnoLimitReached =
                          isUnlimitedMode && part.type === 'arduino-uno' && placedCount >= 1;
                        const isKitLimitReached = !isUnlimitedMode && placedCount >= maxQty;
                        const isAddDisabled = isUnoLimitReached || isKitLimitReached;

                        const addButtonTitle = isUnoLimitReached
                          ? '아두이노 Uno는 1개만 배치할 수 있습니다'
                          : isKitLimitReached
                          ? `키트 제공 수량(${maxQty}개)을 모두 배치했습니다`
                          : '캔버스에 부품 추가';

                        const handleClickAdd = () => {
                          if (isAddDisabled) return;
                          if (isResistor) {
                            const parsed = parseFloat(resistorValue);
                            const safeVal = Number.isFinite(parsed) && parsed > 0 ? parsed : 220;
                            const ohms = resistorUnit === 'kohm' ? safeVal * 1000 : safeVal;
                            onAddPart(effectiveType, { resistanceOhms: ohms });
                            return;
                          }
                          onAddPart(effectiveType);
                        };

                        return (
                          <div
                            key={isLedGroup ? 'led-group' : part.type}
                            className="rounded-lg bg-white hover:bg-[#F0F9FF] border border-[#BAE6FD]/80 hover:border-[#02A2EC] p-2 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0F172A] truncate">
                                  {isLedGroup ? '5mm LED (색상 선택)' : part.name}
                                </div>
                                <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                                  {!isUnlimitedMode ? (
                                    <span
                                      className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                                        isKitLimitReached
                                          ? 'bg-slate-100 text-slate-500'
                                          : 'bg-[#E0F5FE] text-[#0284C7]'
                                      }`}
                                    >
                                      키트 {placedCount}/{maxQty}
                                    </span>
                                  ) : placedCount > maxQty ? (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200/80 font-semibold">
                                      배치 {placedCount}개 (기본 키트 ×{maxQty})
                                    </span>
                                  ) : (
                                    (isLedGroup || part.kitQty) && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#E0F5FE] text-[#0284C7] font-semibold">
                                        키트 ×{maxQty}
                                      </span>
                                    )
                                  )}
                                  <span className="text-[10px] text-slate-400">
                                    핀 {part.pins.length}개
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {isTeacherMode && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleAvailablePart(effectiveType)}
                                    title={isEnabled ? '학생에게 숨기기' : '학생에게 제공'}
                                    className={`p-1 rounded-md text-xs transition-colors ${
                                      isEnabled
                                        ? 'text-emerald-600 bg-emerald-50'
                                        : 'text-slate-300 hover:text-slate-500'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isAddDisabled}
                                  onClick={handleClickAdd}
                                  title={addButtonTitle}
                                  className={`p-1.5 rounded-lg transition-colors ${
                                    isAddDisabled
                                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'bg-[#02A2EC] text-white hover:bg-[#0284C7] shadow-sm'
                                  }`}
                                >
                                  <Plus className="w-3 h-3 stroke-[2.5]" />
                                </button>
                              </div>
                            </div>

                            {isLedGroup ? (
                              <div className="mt-1.5">
                                <select
                                  value={selectedLedType}
                                  onChange={(e) => setSelectedLedType(e.target.value)}
                                  className="w-full bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#02A2EC] text-[#0F172A] text-[11px] font-medium rounded-md px-2 py-1 focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                                >
                                  {LED_COLOR_OPTIONS.map((opt) => (
                                    <option key={opt.type} value={opt.type}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : isResistor ? (
                              <div className="mt-1.5 flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  step="any"
                                  value={resistorValue}
                                  onChange={(e) => setResistorValue(e.target.value)}
                                  placeholder="220"
                                  className="flex-1 min-w-0 bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#02A2EC] text-[#0F172A] font-mono text-[11px] font-semibold rounded-md px-2 py-1 focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                                />
                                <select
                                  value={resistorUnit}
                                  onChange={(e) =>
                                    setResistorUnit(e.target.value as 'ohm' | 'kohm')
                                  }
                                  className="w-16 bg-[#F0F9FF] border border-[#BAE6FD] hover:border-[#02A2EC] text-[#0F172A] font-mono text-[11px] font-semibold rounded-md px-1.5 py-1 focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                                >
                                  <option value="ohm">Ω</option>
                                  <option value="kohm">kΩ</option>
                                </select>
                              </div>
                            ) : (
                              <p className="text-[10.5px] text-slate-500 mt-1 leading-snug line-clamp-2">
                                {part.description}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Real Fritzing .fzpz Importer */}
      <div className="p-3 border-t border-[#BAE6FD] bg-[#DDF0FD]/80">
        <input
          ref={fileInputRef}
          type="file"
          accept=".fzpz,.zip"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-[#F8FCFF] border border-dashed border-[#7DD3FC] hover:border-[#02A2EC] text-xs font-semibold text-[#0369A1] shadow-sm transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-[#02A2EC]" />
          <span>커스텀 부품 (.fzpz) 불러오기</span>
        </button>
        <p className="text-[10px] text-[#0369A1]/75 mt-1.5 flex items-center gap-1">
          <Layers className="w-3 h-3 shrink-0" />
          부품 파일을 올려 바로 사용할 수 있습니다.
        </p>
        {importError && <p className="text-[11px] text-rose-600 mt-1.5">{importError}</p>}
        {importSuccess && <p className="text-[11px] text-emerald-700 mt-1.5">{importSuccess}</p>}
      </div>
    </aside>
  );
};
