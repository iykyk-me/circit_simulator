import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Trash2,
  Undo2,
  Redo2,
  Sparkles,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  Minus,
  Plus,
  ImageDown,
} from 'lucide-react';
import { PartDefinition, PlacedPart, SimulationState, Wire } from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import { FritzingPartSvg } from '../parts/FritzingPartSvg';
import {
  computeBreadboardSnapDelta,
  findBreadboardPlugLinks,
  getTransformedPinPos,
} from '../engine/geometry';
import { exportCircuitToPng } from '../engine/exportPng';

export const WIRE_COLORS = [
  { name: '빨강 (5V/+)', hex: '#EF4444' },
  { name: '검정 (GND/-)', hex: '#1E293B' },
  { name: '노랑 (신호)', hex: '#F59E0B' },
  { name: '초록 (디지털)', hex: '#22C55E' },
  { name: '파랑 (통신)', hex: '#3B82F6' },
  { name: '주황 (전원)', hex: '#F97316' },
  { name: '보라 (보조)', hex: '#A855F7' },
];

interface CircuitCanvasProps {
  parts: PlacedPart[];
  wires: Wire[];
  customParts: PartDefinition[];
  sim: SimulationState;
  wireColor: string;
  onWireColorChange: (color: string) => void;
  onMovePart: (partId: string, x: number, y: number) => void;
  onMoveParts: (moves: Array<{ id: string; x: number; y: number }>) => void;
  onUpdatePart: (partId: string, patch: Partial<PlacedPart>) => void;
  onDeletePart: (partId: string) => void;
  onAddWire: (wire: Omit<Wire, 'id'>) => void;
  onUpdateWire: (wireId: string, patch: Partial<Wire>, recordHistory?: boolean) => void;
  onDeleteWire: (wireId: string) => void;
  onClearWires: () => void;
  onCommitHistory: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAutoWireAnswer?: () => void;
  showAutoWire?: boolean;
}

interface PendingWire {
  fromPartId: string;
  fromPinId: string;
  x1: number;
  y1: number;
}

/** Checks whether canvas point (px, py) lies inside a part's actual visual body (circular for buzzer, dome-only for LED) */
function isPointInsidePartBody(
  px: number,
  py: number,
  part: PlacedPart,
  def: PartDefinition
): boolean {
  const scale = part.scale ?? 1;
  const rotation = part.rotation ?? 0;
  const cx = part.x + def.width / 2;
  const cy = part.y + def.height / 2;
  const dx = px - cx;
  const dy = py - cy;
  const rad = (-rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = (dx * cos - dy * sin) / scale + def.width / 2;
  const localY = (dx * sin + dy * cos) / scale + def.height / 2;

  // Round piezo buzzer: use a slightly inset circle so corner breadboard holes in the same column stay wireable!
  if (part.type === 'buzzer') {
    const r = Math.min(def.width, def.height) / 2 - 7;
    return Math.hypot(localX - def.width / 2, localY - def.height / 2) <= r;
  }

  // 5mm LED: only the upper dome blocks holes; the space around the thin metal legs stays wireable!
  if (LED_PART_TYPES.includes(part.type)) {
    return (
      localX >= 3 &&
      localX <= def.width - 3 &&
      localY >= 2 &&
      localY <= def.height * 0.62
    );
  }

  return localX >= 4 && localX <= def.width - 4 && localY >= 4 && localY <= def.height - 4;
}

/** Layering order so breadboard is ALWAYS behind placed components */
function getPartZIndex(type: string, isSelected: boolean): number {
  if (type === 'breadboard-half') return 1;
  if (type === 'arduino-uno') return isSelected ? 7 : 5;
  if (type === 'resistor-220' || type === 'buzzer' || LED_PART_TYPES.includes(type)) {
    return isSelected ? 17 : 15;
  }
  return isSelected ? 12 : 10;
}

/** Computes midpoint handle and quadratic Bezier path passing through that midpoint */
function computeWireGeometry(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  midX?: number,
  midY?: number
): { path: string; hx: number; hy: number } {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const defaultSag = Math.min(55, Math.max(16, dist * 0.16));
  const hx = midX !== undefined ? midX : (x1 + x2) / 2;
  const hy = midY !== undefined ? midY : (y1 + y2) / 2 - defaultSag;
  // Control point so quadratic Bezier passes through (hx, hy) at t=0.5
  const cx = 2 * hx - 0.5 * (x1 + x2);
  const cy = 2 * hy - 0.5 * (y1 + y2);
  return {
    path: `M ${x1} ${y1} Q ${cx} ${cy}, ${x2} ${y2}`,
    hx,
    hy,
  };
}

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({
  parts,
  wires,
  customParts,
  sim,
  wireColor,
  onWireColorChange,
  onMovePart,
  onMoveParts,
  onUpdatePart,
  onDeletePart,
  onAddWire,
  onUpdateWire,
  onDeleteWire,
  onClearWires,
  onCommitHistory,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAutoWireAnswer,
  showAutoWire,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [draggingPart, setDraggingPart] = useState<{
    id: string;
    startPartX: number;
    startPartY: number;
    offsetX: number;
    offsetY: number;
    hasMoved: boolean;
    /** Parts plugged into this breadboard that should ride along when dragging the breadboard */
    attachedParts: Array<{ id: string; startX: number; startY: number }>;
  } | null>(null);

  const [draggingWire, setDraggingWire] = useState<{
    id: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);

  const [pendingWire, setPendingWire] = useState<PendingWire | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredPin, setHoveredPin] = useState<{
    partId: string;
    pinId: string;
    partLabel: string;
    pinLabel: string;
    busId?: string;
    x: number;
    y: number;
  } | null>(null);

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) || null,
    [parts, selectedPartId]
  );

  const selectedWire = useMemo(
    () => wires.find((w) => w.id === selectedWireId) || null,
    [wires, selectedWireId]
  );

  // Keyboard shortcuts: 'R' to rotate selected part, 'Delete'/'Backspace' to delete selected wire, 'Escape' to cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setPendingWire(null);
      } else if ((e.key === 'r' || e.key === 'R') && selectedPart) {
        e.preventDefault();
        const nextRot = ((selectedPart.rotation ?? 0) + 90) % 360;
        onUpdatePart(selectedPart.id, { rotation: nextRot });
      } else if ((e.key === 'f' || e.key === 'F') && selectedPart) {
        e.preventDefault();
        onUpdatePart(selectedPart.id, { flipX: !selectedPart.flipX });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedWire) {
        e.preventDefault();
        onDeleteWire(selectedWire.id);
        setSelectedWireId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPart, selectedWire, onUpdatePart, onDeleteWire]);

  // Parts that have at least one connected wire (hide their floating caption label so wires stay clean)
  const wiredPartIds = useMemo(() => {
    const set = new Set<string>();
    for (const w of wires) {
      set.add(w.fromPartId);
      set.add(w.toPartId);
    }
    return set;
  }, [wires]);

  // Compute which component pins & parts are currently plugged into breadboard holes
  const { pluggedHoleKeys, pluggedPartIds } = useMemo(() => {
    const links = findBreadboardPlugLinks(parts, customParts);
    const holeSet = new Set<string>();
    const partSet = new Set<string>();
    for (const l of links) {
      holeSet.add(`${l.breadboardId}::${l.holePinId}`);
      holeSet.add(`${l.partId}::${l.pinId}`);
      partSet.add(l.partId);
    }
    return { pluggedHoleKeys: holeSet, pluggedPartIds: partSet };
  }, [parts, customParts]);

  const pinPositionMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const part of parts) {
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      for (const pin of def.pins) {
        map.set(`${part.id}::${pin.id}`, getTransformedPinPos(part, def, pin.x, pin.y));
      }
    }
    return map;
  }, [parts, customParts]);

  // Flatten all interactive pins ordered so breadboard holes are underneath component pins
  // Breadboard holes covered by another component's body are disabled so the component can be selected/dragged cleanly!
  const orderedPins = useMemo(() => {
    const coverParts: Array<{ part: PlacedPart; def: PartDefinition }> = [];
    for (const p of parts) {
      if (p.type === 'breadboard-half') continue;
      const d = getPartDefinition(p.type, customParts);
      if (d) coverParts.push({ part: p, def: d });
    }

    const list: Array<{
      part: PlacedPart;
      pin: PartDefinition['pins'][number];
      absX: number;
      absY: number;
      isBreadboardHole: boolean;
      layerOrder: number;
    }> = [];

    for (const part of parts) {
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      const baseLayer = getPartZIndex(part.type, part.id === selectedPartId);
      const isBB = part.type === 'breadboard-half';

      for (const pin of def.pins) {
        const pos = getTransformedPinPos(part, def, pin.x, pin.y);
        if (
          isBB &&
          coverParts.some(({ part: cp, def: cdef }) =>
            isPointInsidePartBody(pos.x, pos.y, cp, cdef)
          )
        ) {
          continue;
        }
        list.push({
          part,
          pin,
          absX: pos.x,
          absY: pos.y,
          isBreadboardHole: pin.role === 'breadboard',
          layerOrder: baseLayer,
        });
      }
    }
    list.sort((a, b) => a.layerOrder - b.layerOrder);
    return list;
  }, [parts, customParts, selectedPartId]);

  const getRelativePoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left + (containerRef.current?.scrollLeft || 0)) / zoom,
      y: (clientY - rect.top + (containerRef.current?.scrollTop || 0)) / zoom,
    };
  };

  const applyZoom = (nextZoomRaw: number, anchorClient?: { x: number; y: number }) => {
    const clamped = Math.min(2.5, Math.max(0.5, Math.round(nextZoomRaw * 100) / 100));
    const el = containerRef.current;
    if (el && anchorClient) {
      const rect = el.getBoundingClientRect();
      const offsetX = anchorClient.x - rect.left;
      const offsetY = anchorClient.y - rect.top;
      const worldX = (el.scrollLeft + offsetX) / zoom;
      const worldY = (el.scrollTop + offsetY) / zoom;
      setZoom(clamped);
      requestAnimationFrame(() => {
        if (!containerRef.current) return;
        containerRef.current.scrollLeft = worldX * clamped - offsetX;
        containerRef.current.scrollTop = worldY * clamped - offsetY;
      });
    } else {
      setZoom(clamped);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    applyZoom(zoom * factor, { x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (panning && containerRef.current) {
      const dx = e.clientX - panning.startX;
      const dy = e.clientY - panning.startY;
      containerRef.current.scrollLeft = panning.scrollLeft - dx;
      containerRef.current.scrollTop = panning.scrollTop - dy;
      return;
    }

    const pt = getRelativePoint(e.clientX, e.clientY);
    setMousePos(pt);

    if (draggingWire) {
      const movedEnough =
        draggingWire.moved || Math.hypot(pt.x - draggingWire.startX, pt.y - draggingWire.startY) > 4;
      if (movedEnough) {
        if (!draggingWire.moved) {
          onCommitHistory();
          setDraggingWire({ ...draggingWire, moved: true });
        }
        onUpdateWire(draggingWire.id, {
          midX: Math.round(pt.x),
          midY: Math.round(pt.y),
        });
      }
      return;
    }

    if (draggingPart) {
      const nextX = Math.max(8, Math.round((pt.x - draggingPart.offsetX) / 4) * 4);
      const nextY = Math.max(8, Math.round((pt.y - draggingPart.offsetY) / 4) * 4);
      const dx = nextX - draggingPart.startPartX;
      const dy = nextY - draggingPart.startPartY;

      if (!draggingPart.hasMoved && (dx !== 0 || dy !== 0)) {
        onCommitHistory();
        setDraggingPart({ ...draggingPart, hasMoved: true });
      }

      if (draggingPart.attachedParts.length > 0) {
        onMoveParts([
          { id: draggingPart.id, x: nextX, y: nextY },
          ...draggingPart.attachedParts.map((ap) => ({
            id: ap.id,
            x: ap.startX + dx,
            y: ap.startY + dy,
          })),
        ]);
      } else {
        onMovePart(draggingPart.id, nextX, nextY);
      }
    }
  };

  const handleMouseUp = () => {
    if (panning) setPanning(null);
    if (draggingPart) {
      // Magnetic snap to breadboard hole when dropped over the breadboard (Fritzing-style!)
      const movedPart = parts.find((p) => p.id === draggingPart.id);
      if (movedPart) {
        const snap = computeBreadboardSnapDelta(movedPart, parts, customParts, 14);
        if (snap) {
          onMovePart(
            movedPart.id,
            Math.round((movedPart.x + snap.dx) * 10) / 10,
            Math.round((movedPart.y + snap.dy) * 10) / 10
          );
        }
      }
      setDraggingPart(null);
    }
    if (draggingWire) setDraggingWire(null);
  };

  const handlePinClick = (
    e: React.MouseEvent,
    partId: string,
    pinId: string,
    absX: number,
    absY: number
  ) => {
    e.stopPropagation();
    setSelectedWireId(null);

    if (!pendingWire) {
      setPendingWire({ fromPartId: partId, fromPinId: pinId, x1: absX, y1: absY });
      return;
    }

    if (pendingWire.fromPartId === partId && pendingWire.fromPinId === pinId) {
      setPendingWire(null);
      return;
    }

    onAddWire({
      fromPartId: pendingWire.fromPartId,
      fromPinId: pendingWire.fromPinId,
      toPartId: partId,
      toPinId: pinId,
      color: wireColor,
    });
    setPendingWire(null);
  };

  const handleColorPick = (hex: string) => {
    onWireColorChange(hex);
    // If a wire is currently selected, also update its color immediately!
    if (selectedWire) {
      onUpdateWire(selectedWire.id, { color: hex }, true);
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full overflow-hidden bg-slate-100">
      {/* Canvas Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 text-slate-700 text-xs shrink-0 gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-slate-600">
            {selectedWire ? '선택한 선 색상:' : '점퍼선 색상:'}
          </span>
          <div className="flex items-center gap-1.5">
            {WIRE_COLORS.map((c) => {
              const isActive = selectedWire ? selectedWire.color === c.hex : wireColor === c.hex;
              return (
                <button
                  key={c.hex}
                  title={c.name}
                  onClick={() => handleColorPick(c.hex)}
                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                    isActive
                      ? 'scale-125 border-slate-900 ring-2 ring-[#02A2EC]'
                      : 'border-slate-300 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
          <span className="hidden 2xl:inline text-slate-400 ml-1">
            💡 전선 우클릭 = 즉시 삭제 · 드래그 = 경로 이동
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Undo / Redo Buttons */}
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 overflow-hidden">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              title="뒤로 가기 / 실행 취소 (Ctrl+Z)"
              className="flex items-center gap-1 px-2 py-1.5 hover:bg-slate-200 text-slate-700 disabled:opacity-35 disabled:hover:bg-transparent font-medium border-r border-slate-200"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">뒤로</span>
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              title="앞으로 가기 / 다시 실행 (Ctrl+Y)"
              className="flex items-center gap-1 px-2 py-1.5 hover:bg-slate-200 text-slate-700 disabled:opacity-35 disabled:hover:bg-transparent font-medium"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">앞으로</span>
            </button>
          </div>

          {/* Canvas Zoom Controls */}
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 overflow-hidden">
            <button
              onClick={() => applyZoom(zoom - 0.15)}
              title="화면 축소 (마우스 휠 아래로)"
              className="p-1.5 hover:bg-slate-200 text-slate-700"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => applyZoom(1)}
              title="100% 원래 크기로"
              className="px-2 py-1 text-[11px] font-mono font-semibold text-slate-700 hover:bg-slate-200 min-w-[46px] text-center border-x border-slate-200"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => applyZoom(zoom + 0.15)}
              title="화면 확대 (마우스 휠 위로)"
              className="p-1.5 hover:bg-slate-200 text-slate-700"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoom !== 1 && (
              <button
                onClick={() => applyZoom(1)}
                title="화면 배율 초기화"
                className="p-1.5 hover:bg-slate-200 text-slate-500 border-l border-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Selected Wire Controls */}
          {selectedWire && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900">
              <span className="font-semibold">선택한 전선</span>
              {selectedWire.midX !== undefined && (
                <button
                  onClick={() => onUpdateWire(selectedWire.id, { midX: undefined, midY: undefined }, true)}
                  title="전선 곡선 초기화"
                  className="px-1.5 py-1 rounded bg-white hover:bg-sky-100 border border-sky-200 text-[11px]"
                >
                  선 펴기
                </button>
              )}
              <button
                onClick={() => {
                  onDeleteWire(selectedWire.id);
                  setSelectedWireId(null);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                삭제
              </button>
            </div>
          )}

          {/* Selected Part Controls (Rotate + Scale + Resistor Value + Delete) */}
          {selectedPart && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#E0F5FE] border border-[#02A2EC]/40 text-[#0F172A]">
              <span className="font-semibold max-w-[100px] truncate">{selectedPart.label}</span>
              {selectedPart.type === 'resistor-220' && (() => {
                const currentOhms = selectedPart.resistanceOhms ?? 220;
                const isKilo = currentOhms >= 1000;
                const displayVal = isKilo
                  ? Number((currentOhms / 1000).toFixed(2))
                  : Number(currentOhms.toFixed(1));
                const applyOhms = (nextOhms: number) => {
                  const safe = Math.max(1, nextOhms);
                  const lbl =
                    safe >= 1000
                      ? `저항 ${Number((safe / 1000).toFixed(2))}kΩ`
                      : `저항 ${Number(safe.toFixed(1))}Ω`;
                  onUpdatePart(selectedPart.id, { resistanceOhms: safe, label: lbl });
                };
                return (
                  <div className="flex items-center gap-1 rounded bg-white border border-[#02A2EC]/40 px-1 py-0.5">
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={displayVal}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isFinite(v) || v <= 0) return;
                        applyOhms(isKilo ? v * 1000 : v);
                      }}
                      title="저항값 숫자 입력"
                      className="w-14 px-1 text-[11px] font-mono font-bold text-[#0F172A] focus:outline-none"
                    />
                    <select
                      value={isKilo ? 'kohm' : 'ohm'}
                      onChange={(e) => {
                        const nextUnit = e.target.value as 'ohm' | 'kohm';
                        applyOhms(nextUnit === 'kohm' ? displayVal * 1000 : displayVal);
                      }}
                      title="저항 단위 선택 (Ω / kΩ)"
                      className="text-[11px] font-mono font-bold text-[#0284C7] bg-[#F0F9FF] rounded px-1 py-0.5 focus:outline-none cursor-pointer"
                    >
                      <option value="ohm">Ω</option>
                      <option value="kohm">kΩ</option>
                    </select>
                  </div>
                );
              })()}
              <button
                onClick={() =>
                  onUpdatePart(selectedPart.id, {
                    rotation: ((selectedPart.rotation ?? 0) + 90) % 360,
                  })
                }
                title="부품 90° 회전 (단축키 R)"
                className="flex items-center gap-1 px-1.5 py-1 rounded bg-white hover:bg-sky-50 border border-[#02A2EC]/30 font-medium"
              >
                <RotateCw className="w-3.5 h-3.5" />
                {selectedPart.rotation ?? 0}°
              </button>
              <button
                onClick={() =>
                  onUpdatePart(selectedPart.id, {
                    flipX: !selectedPart.flipX,
                  })
                }
                title="부품 좌우 반전 — 핀 위치 좌우 바꾸기 (단축키 F)"
                className={`flex items-center gap-1 px-1.5 py-1 rounded border font-medium transition-colors ${
                  selectedPart.flipX
                    ? 'bg-[#02A2EC] text-white border-[#0284C7]'
                    : 'bg-white hover:bg-sky-50 border-[#02A2EC]/30'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                반전
              </button>
              <div className="flex items-center rounded bg-white border border-[#02A2EC]/30 overflow-hidden">
                <button
                  onClick={() =>
                    onUpdatePart(selectedPart.id, {
                      scale: Math.max(0.6, Math.round(((selectedPart.scale ?? 1) - 0.15) * 100) / 100),
                    })
                  }
                  title="선택한 부품 축소"
                  className="p-1 hover:bg-sky-50"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  onClick={() => onUpdatePart(selectedPart.id, { scale: 1 })}
                  title="부품 크기 100% 초기화"
                  className="px-1.5 py-0.5 text-[11px] font-mono font-semibold hover:bg-sky-50 border-x border-[#02A2EC]/30"
                >
                  {Math.round((selectedPart.scale ?? 1) * 100)}%
                </button>
                <button
                  onClick={() =>
                    onUpdatePart(selectedPart.id, {
                      scale: Math.min(2.0, Math.round(((selectedPart.scale ?? 1) + 0.15) * 100) / 100),
                    })
                  }
                  title="선택한 부품 확대"
                  className="p-1 hover:bg-sky-50"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
              <button
                onClick={() => {
                  onDeletePart(selectedPart.id);
                  setSelectedPartId(null);
                }}
                title="선택한 부품 삭제"
                className="p-1 rounded bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showAutoWire && onAutoWireAnswer && (
            <button
              onClick={onAutoWireAnswer}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-[#FBBF24]/60 hover:bg-amber-100 font-medium whitespace-nowrap"
              title="정답 회로 배선을 자동으로 연결합니다"
            >
              <Sparkles className="w-3.5 h-3.5" />
              정답 배선 보기
            </button>
          )}
          <button
            onClick={() => exportCircuitToPng(parts, wires, customParts)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E0F5FE] text-[#0284C7] border border-[#02A2EC]/30 hover:bg-[#BAE6FD] font-medium whitespace-nowrap"
            title="현재 회로도를 고화질 PNG 이미지로 저장합니다"
          >
            <ImageDown className="w-3.5 h-3.5" />
            PNG 저장
          </button>
          <button
            onClick={() => {
              setPendingWire(null);
              setSelectedWireId(null);
              onClearWires();
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            배선 초기화
          </button>
        </div>
      </div>

      {/* Main Fritzing Breadboard Workspace */}
      <div
        ref={containerRef}
        className={`relative flex-1 overflow-auto fritzing-grid select-none ${
          panning ? 'cursor-grabbing' : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onMouseDown={(e) => {
          // Clicking empty canvas clears active selection/wire immediately on mousedown
          // (avoids accidental deselection when toolbar height shifts between mousedown & mouseup)
          setPendingWire(null);
          setSelectedWireId(null);
          setSelectedPartId(null);
          if ((e.button === 0 || e.button === 1) && containerRef.current) {
            setPanning({
              startX: e.clientX,
              startY: e.clientY,
              scrollLeft: containerRef.current.scrollLeft,
              scrollTop: containerRef.current.scrollTop,
            });
          }
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* Outer scroll-size wrapper scaled to zoom */}
        <div
          style={{
            width: 1180 * zoom,
            height: 760 * zoom,
            position: 'relative',
          }}
        >
          {/* Inner logical Fritzing coordinate board */}
          <div
            style={{
              width: 1180,
              height: 760,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="relative"
          >
            {/* LAYER 1~17: Placed Fritzing Parts (Breadboard always z=1, components z=5..17) */}
            {parts.map((part) => {
              const def = getPartDefinition(part.type, customParts);
              if (!def) return null;
              const isSelected = selectedPartId === part.id;
              const partScale = part.scale ?? 1;
              const partRot = part.rotation ?? 0;
              const partFlip = Boolean(part.flipX);
              const zIndex = getPartZIndex(part.type, isSelected);

              return (
                <div
                  key={part.id}
                  style={{
                    left: part.x,
                    top: part.y,
                    width: def.width,
                    height: def.height,
                    zIndex,
                    transform: `rotate(${partRot}deg) scale(${partFlip ? -partScale : partScale}, ${partScale})`,
                    transformOrigin: 'center center',
                  }}
                  onMouseDown={(e) => {
                    if (pendingWire) return;
                    e.stopPropagation();
                    setSelectedPartId(part.id);
                    setSelectedWireId(null);
                    const pt = getRelativePoint(e.clientX, e.clientY);

                    // If dragging a breadboard, carry all parts currently plugged into it!
                    let attachedParts: Array<{ id: string; startX: number; startY: number }> = [];
                    if (part.type === 'breadboard-half') {
                      const links = findBreadboardPlugLinks(parts, customParts);
                      const pluggedIds = new Set(
                        links.filter((l) => l.breadboardId === part.id).map((l) => l.partId)
                      );
                      attachedParts = parts
                        .filter((p) => pluggedIds.has(p.id))
                        .map((p) => ({ id: p.id, startX: p.x, startY: p.y }));
                    }

                    setDraggingPart({
                      id: part.id,
                      startPartX: part.x,
                      startPartY: part.y,
                      offsetX: pt.x - part.x,
                      offsetY: pt.y - part.y,
                      hasMoved: false,
                      attachedParts,
                    });
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute cursor-grab active:cursor-grabbing rounded-lg transition-shadow ${
                    isSelected ? 'ring-2 ring-[#02A2EC] ring-offset-2 ring-offset-slate-100' : ''
                  }`}
                >
                  {/* Part Caption Tag (hidden once connected to a wire OR plugged into the breadboard!) */}
                  {!wiredPartIds.has(part.id) && !pluggedPartIds.has(part.id) && (
                    <div
                      style={{ transform: partFlip ? 'scaleX(-1)' : undefined }}
                      className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-slate-800/80 text-white text-[10px] font-medium whitespace-nowrap pointer-events-none"
                    >
                      {part.label}
                    </div>
                  )}

                  {/* Fritzing Vector Graphic */}
                  <FritzingPartSvg
                    partId={part.id}
                    def={def}
                    sim={sim}
                    resistanceOhms={part.resistanceOhms}
                  />
                </div>
              );
            })}

            {/* LAYER 20: SVG Wire Overlay (draggable midpoints + color selectable) */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
              style={{ zIndex: 20 }}
            >
              {wires.map((wire) => {
                const p1 = pinPositionMap.get(`${wire.fromPartId}::${wire.fromPinId}`);
                const p2 = pinPositionMap.get(`${wire.toPartId}::${wire.toPinId}`);
                if (!p1 || !p2) return null;
                const { path: d, hx, hy } = computeWireGeometry(
                  p1.x,
                  p1.y,
                  p2.x,
                  p2.y,
                  wire.midX,
                  wire.midY
                );
                const isSelected = selectedWireId === wire.id;
                const isHovered = hoveredWireId === wire.id;
                const isDraggingThis = draggingWire?.id === wire.id;
                const showHandle = isSelected || isHovered || isDraggingThis;

                return (
                  <g
                    key={wire.id}
                    onMouseEnter={() => setHoveredWireId(wire.id)}
                    onMouseLeave={() => setHoveredWireId((prev) => (prev === wire.id ? null : prev))}
                  >
                    {/* Invisible wider hit target for selecting, right-click deleting, & dragging the wire */}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="18"
                      className="pointer-events-auto cursor-pointer"
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onDeleteWire(wire.id);
                        if (selectedWireId === wire.id) setSelectedWireId(null);
                      }}
                      onMouseDown={(e) => {
                        if (e.button === 2) return;
                        e.stopPropagation();
                        setSelectedWireId(wire.id);
                        setSelectedPartId(null);
                        const pt = getRelativePoint(e.clientX, e.clientY);
                        setDraggingWire({ id: wire.id, startX: pt.x, startY: pt.y, moved: false });
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWireId(wire.id);
                        setSelectedPartId(null);
                      }}
                    />
                    {/* Selection halo */}
                    {isSelected && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#02A2EC"
                        strokeWidth="10"
                        strokeLinecap="round"
                        opacity="0.45"
                      />
                    )}
                    {/* Hover highlight */}
                    {!isSelected && isHovered && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="8"
                        strokeLinecap="round"
                        opacity="0.4"
                      />
                    )}
                    {/* Subtle drop shadow */}
                    <path
                      d={d}
                      fill="none"
                      stroke="rgba(15,23,42,0.28)"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      transform="translate(0, 2)"
                    />
                    {/* Actual Fritzing Jumper Wire */}
                    <path
                      d={d}
                      fill="none"
                      stroke={wire.color}
                      strokeWidth="3.8"
                      strokeLinecap="round"
                    />
                    {/* End plugs (pointer-events-none so pins underneath stay clickable!) */}
                    <circle
                      cx={p1.x}
                      cy={p1.y}
                      r="3.8"
                      fill={wire.color}
                      stroke="#0F172A"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={p2.x}
                      cy={p2.y}
                      r="3.8"
                      fill={wire.color}
                      stroke="#0F172A"
                      strokeWidth="1.2"
                    />
                    {/* Draggable Midpoint Handle */}
                    {showHandle && (
                      <circle
                        cx={hx}
                        cy={hy}
                        r={isDraggingThis ? 7.5 : 6}
                        fill="#FFFFFF"
                        stroke={wire.color}
                        strokeWidth="2.5"
                        className="pointer-events-auto cursor-move drop-shadow"
                        onMouseDown={(e) => {
                          if (e.button === 2) return;
                          e.stopPropagation();
                          setSelectedWireId(wire.id);
                          setSelectedPartId(null);
                          onCommitHistory();
                          const pt = getRelativePoint(e.clientX, e.clientY);
                          setDraggingWire({ id: wire.id, startX: pt.x, startY: pt.y, moved: true });
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onUpdateWire(wire.id, { midX: undefined, midY: undefined }, true);
                        }}
                      />
                    )}
                  </g>
                );
              })}

              {/* In-progress wire being drawn */}
              {pendingWire && (
                <path
                  d={computeWireGeometry(pendingWire.x1, pendingWire.y1, mousePos.x, mousePos.y).path}
                  fill="none"
                  stroke={wireColor}
                  strokeWidth="3.5"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
              )}
            </svg>

            {/* LAYER 30: Dedicated Interactive Pin Hit-Targets (always clickable above breadboard & wires!) */}
            <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 30 }}>
              {orderedPins.map(({ part, pin, absX, absY, isBreadboardHole }) => {
                const isPendingSource =
                  pendingWire?.fromPartId === part.id && pendingWire?.fromPinId === pin.id;
                const isSameBreadboardBus =
                  Boolean(pin.busId) &&
                  hoveredPin?.partId === part.id &&
                  hoveredPin?.busId === pin.busId;
                const isPluggedIntoBreadboard = pluggedHoleKeys.has(`${part.id}::${pin.id}`);
                const size = isBreadboardHole ? 8.5 : 11;

                return (
                  <button
                    key={`${part.id}::${pin.id}`}
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => handlePinClick(e, part.id, pin.id, absX, absY)}
                    onMouseEnter={() =>
                      setHoveredPin({
                        partId: part.id,
                        pinId: pin.id,
                        partLabel: part.label,
                        pinLabel: isPluggedIntoBreadboard
                          ? `${pin.label} (브레드보드 꽂힘 ✓)`
                          : pin.label,
                        busId: pin.busId,
                        x: absX,
                        y: absY,
                      })
                    }
                    onMouseLeave={() => setHoveredPin(null)}
                    style={{
                      left: absX - size / 2,
                      top: absY - size / 2,
                      width: size,
                      height: size,
                    }}
                    className={`absolute pointer-events-auto rounded-full flex items-center justify-center transition-all ${
                      isPendingSource
                        ? 'bg-emerald-400 ring-4 ring-emerald-400/50 scale-125'
                        : isSameBreadboardBus
                        ? 'bg-emerald-400/80 ring-2 ring-emerald-500 scale-105'
                        : isPluggedIntoBreadboard
                        ? 'bg-emerald-500/90 ring-2 ring-emerald-300 shadow-sm'
                        : isBreadboardHole
                        ? 'bg-transparent hover:bg-emerald-400/85 hover:ring-2 hover:ring-emerald-600'
                        : 'bg-amber-300/45 hover:bg-emerald-400 hover:scale-125 border border-slate-900/70'
                    }`}
                  />
                );
              })}
            </div>

            {/* LAYER 35: Selected Wire Floating X Delete Button (above pins so breadboard holes never activate!) */}
            {selectedWire && draggingWire?.id !== selectedWire.id && (() => {
              const p1 = pinPositionMap.get(`${selectedWire.fromPartId}::${selectedWire.fromPinId}`);
              const p2 = pinPositionMap.get(`${selectedWire.toPartId}::${selectedWire.toPinId}`);
              if (!p1 || !p2) return null;
              const { hx, hy } = computeWireGeometry(
                p1.x,
                p1.y,
                p2.x,
                p2.y,
                selectedWire.midX,
                selectedWire.midY
              );
              return (
                <button
                  type="button"
                  title="이 전선 삭제"
                  style={{
                    left: hx + 18 - 11,
                    top: hy - 18 - 11,
                    width: 22,
                    height: 22,
                    zIndex: 35,
                  }}
                  onMouseEnter={() => setHoveredPin(null)}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingWire(null);
                    onDeleteWire(selectedWire.id);
                    setSelectedWireId(null);
                  }}
                  className="absolute rounded-full bg-rose-500 hover:bg-rose-600 text-white border-2 border-white shadow-md flex items-center justify-center text-xs font-bold leading-none transition-transform hover:scale-110"
                >
                  ×
                </button>
              );
            })()}

            {/* LAYER 40: Pin Hover Tooltip */}
            {hoveredPin && (
              <div
                style={{
                  left: hoveredPin.x + 12,
                  top: hoveredPin.y - 30,
                  zIndex: 40,
                }}
                className="absolute px-2.5 py-1 rounded-md bg-slate-900 text-white text-xs shadow-lg pointer-events-none whitespace-nowrap border border-slate-700"
              >
                <span className="text-slate-400">{hoveredPin.partLabel} · </span>
                <span className="font-semibold text-emerald-300">{hoveredPin.pinLabel}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
