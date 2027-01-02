import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Maximize2,
  PanelLeftOpen,
  CheckCircle2,
  Wrench,
  Eye,
  X,
} from 'lucide-react';
import { PartDefinition, PinGuideItem, PlacedPart, SimulationState, Wire } from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import { FritzingPartSvg } from '../parts/FritzingPartSvg';
import {
  computeBreadboardSnapDelta,
  findBreadboardPlugLinks,
  getTransformedPinPos,
} from '../engine/geometry';
import { exportCircuitToPng } from '../engine/exportPng';

const LOGICAL_BOARD_W = 1180;
const LOGICAL_BOARD_H = 760;
const CANVAS_PAD_X = 1100;
const CANVAS_PAD_Y = 600;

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
  isTeacherMode?: boolean;
  initialPartsCount?: number;
  onRequestExpandParts?: () => void;
  isPartsCollapsed?: boolean;
  /** 'view': student read-only + focus, 'practice': wire-only practice, 'edit': full instructor editing */
  interactionMode?: 'view' | 'practice' | 'edit';
  pinGuides?: PinGuideItem[];
  focusedGuideId?: string | null;
  onFocusGuide?: (guideId: string | null) => void;
  showKeyPinLabels?: boolean;
  onTogglePracticeMode?: () => void;
  onResetToAnswer?: () => void;
  teacherQuickBar?: React.ReactNode;
  autoFitKey?: string;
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
  isTeacherMode = false,
  initialPartsCount,
  onRequestExpandParts,
  isPartsCollapsed = false,
  interactionMode = 'edit',
  pinGuides = [],
  focusedGuideId = null,
  onFocusGuide,
  showKeyPinLabels = false,
  onTogglePracticeMode,
  onResetToAnswer,
  teacherQuickBar,
  autoFitKey,
}) => {
  const isViewMode = interactionMode === 'view';
  const isPracticeMode = interactionMode === 'practice';
  const isEditMode = interactionMode === 'edit';
  const canEditParts = isEditMode;
  const canEditWires = isEditMode || isPracticeMode;
  const containerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const lastAutoFitKeyRef = useRef<string>('');
  const suppressNextWireClickRef = useRef<boolean>(false);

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
  const [showAutoWireConfirm, setShowAutoWireConfirm] = useState<boolean>(false);
  const [hoveredPin, setHoveredPin] = useState<{
    partId: string;
    pinId: string;
    partLabel: string;
    pinLabel: string;
    busId?: string;
    x: number;
    y: number;
  } | null>(null);

  const blurActiveTextInput = () => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return;
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      active.blur();
    }
  };

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) || null,
    [parts, selectedPartId]
  );

  const selectedWire = useMemo(
    () => wires.find((w) => w.id === selectedWireId) || null,
    [wires, selectedWireId]
  );

  const pendingSourceMeta = useMemo(() => {
    if (!pendingWire) return null;
    const part = parts.find((p) => p.id === pendingWire.fromPartId);
    if (!part) return null;
    const def = getPartDefinition(part.type, customParts);
    const pin = def?.pins.find((p) => p.id === pendingWire.fromPinId);
    return {
      partLabel: part.label,
      pinLabel: pin?.label || pendingWire.fromPinId,
    };
  }, [pendingWire, parts, customParts]);

  const handleRequestDeletePart = useCallback(
    (part: PlacedPart) => {
      if (
        !isTeacherMode &&
        (part.type === 'arduino-uno' || part.type === 'breadboard-half')
      ) {
        const confirmed = window.confirm(
          `'${part.label}' 보드를 삭제하면 연결된 배선도 함께 지워집니다. 삭제할까요?`
        );
        if (!confirmed) return;
      }
      onDeletePart(part.id);
      setSelectedPartId((prev) => (prev === part.id ? null : prev));
    },
    [isTeacherMode, onDeletePart]
  );

  // Keyboard shortcuts: disabled for parts/wires in view mode; wire-only in practice mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setPendingWire(null);
        setShowAutoWireConfirm(false);
        if (focusedGuideId && onFocusGuide) onFocusGuide(null);
      } else if (canEditParts && (e.key === 'r' || e.key === 'R') && selectedPart) {
        e.preventDefault();
        const nextRot = ((selectedPart.rotation ?? 0) + 90) % 360;
        onUpdatePart(selectedPart.id, { rotation: nextRot });
      } else if (canEditParts && (e.key === 'f' || e.key === 'F') && selectedPart) {
        e.preventDefault();
        onUpdatePart(selectedPart.id, { flipX: !selectedPart.flipX });
      } else if (canEditWires && (e.key === 'Delete' || e.key === 'Backspace') && selectedWire) {
        e.preventDefault();
        onDeleteWire(selectedWire.id);
        setSelectedWireId(null);
      } else if (canEditParts && (e.key === 'Delete' || e.key === 'Backspace') && selectedPart) {
        e.preventDefault();
        handleRequestDeletePart(selectedPart);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canEditParts,
    canEditWires,
    focusedGuideId,
    onFocusGuide,
    selectedPart,
    selectedWire,
    onUpdatePart,
    onDeleteWire,
    onDeletePart,
    handleRequestDeletePart,
  ]);

  // Clear pending wire/selection when switching into view mode
  useEffect(() => {
    if (isViewMode) {
      setPendingWire(null);
      setSelectedPartId(null);
      setSelectedWireId(null);
    } else if (isPracticeMode) {
      setSelectedPartId(null);
    }
  }, [isViewMode, isPracticeMode]);

  const focusedGuide = useMemo(
    () => (focusedGuideId ? pinGuides.find((g) => g.id === focusedGuideId) || null : null),
    [focusedGuideId, pinGuides]
  );

  const focusedWireIdSet = useMemo(() => {
    const s = new Set<string>();
    if (!focusedGuide) return s;
    for (const id of focusedGuide.wireIds || []) s.add(id);
    if (s.size === 0 && focusedGuide.highlightPins && focusedGuide.highlightPins.length > 0) {
      const pinKeys = new Set(focusedGuide.highlightPins.map((p) => `${p.partId}::${p.pinId}`));
      for (const w of wires) {
        if (pinKeys.has(`${w.fromPartId}::${w.fromPinId}`) || pinKeys.has(`${w.toPartId}::${w.toPinId}`)) {
          s.add(w.id);
        }
      }
    }
    return s;
  }, [focusedGuide, wires]);

  const focusedPinKeySet = useMemo(() => {
    const s = new Set<string>();
    if (!focusedGuide) return s;
    for (const p of focusedGuide.highlightPins || []) {
      s.add(`${p.partId}::${p.pinId}`);
    }
    return s;
  }, [focusedGuide]);

  const hasBentWires = useMemo(
    () => wires.some((w) => w.midX !== undefined || w.midY !== undefined),
    [wires]
  );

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
    const boardRect = boardRef.current?.getBoundingClientRect();
    if (boardRect) {
      return {
        x: (clientX - boardRect.left) / zoom,
        y: (clientY - boardRect.top) / zoom,
      };
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left + (containerRef.current?.scrollLeft || 0) - CANVAS_PAD_X) / zoom,
      y: (clientY - rect.top + (containerRef.current?.scrollTop || 0) - CANVAS_PAD_Y) / zoom,
    };
  };

  const applyZoom = (nextZoomRaw: number, anchorClient?: { x: number; y: number }) => {
    const clamped = Math.min(2.5, Math.max(0.5, Math.round(nextZoomRaw * 100) / 100));
    const el = containerRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const offsetX = anchorClient ? anchorClient.x - rect.left : el.clientWidth / 2;
      const offsetY = anchorClient ? anchorClient.y - rect.top : el.clientHeight / 2;
      const worldX = (el.scrollLeft + offsetX - CANVAS_PAD_X) / zoom;
      const worldY = (el.scrollTop + offsetY - CANVAS_PAD_Y) / zoom;
      setZoom(clamped);
      requestAnimationFrame(() => {
        if (!containerRef.current) return;
        containerRef.current.scrollLeft = Math.max(0, worldX * clamped + CANVAS_PAD_X - offsetX);
        containerRef.current.scrollTop = Math.max(0, worldY * clamped + CANVAS_PAD_Y - offsetY);
      });
    } else {
      setZoom(clamped);
    }
  };

  const handleFitToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (parts.length === 0) {
      setZoom(1);
      el.scrollLeft = Math.max(0, Math.round(CANVAS_PAD_X + LOGICAL_BOARD_W / 2 - el.clientWidth / 2));
      el.scrollTop = Math.max(0, Math.round(CANVAS_PAD_Y + LOGICAL_BOARD_H / 2 - el.clientHeight / 2));
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const part of parts) {
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      const scale = part.scale ?? 1;
      const rad = ((part.rotation ?? 0) * Math.PI) / 180;
      const cx = part.x + def.width / 2;
      const cy = part.y + def.height / 2;
      const halfW = (def.width * scale) / 2;
      const halfH = (def.height * scale) / 2;
      const absCos = Math.abs(Math.cos(rad));
      const absSin = Math.abs(Math.sin(rad));
      const extX = halfW * absCos + halfH * absSin;
      const extY = halfW * absSin + halfH * absCos;

      minX = Math.min(minX, cx - extX);
      minY = Math.min(minY, cy - extY);
      maxX = Math.max(maxX, cx + extX);
      maxY = Math.max(maxY, cy + extY);

      // Include FC-28 fork probe (extends right) & 2-wire lead (extends top)
      if (part.type === 'soil-moisture') {
        maxX = Math.max(maxX, cx + extX + 62 * scale);
        minY = Math.min(minY, cy - extY - 24 * scale);
      }
    }

    for (const wire of wires) {
      if (wire.midX !== undefined && wire.midY !== undefined) {
        minX = Math.min(minX, wire.midX);
        minY = Math.min(minY, wire.midY);
        maxX = Math.max(maxX, wire.midX);
        maxY = Math.max(maxY, wire.midY);
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return;

    const padding = 52;
    const boxW = Math.max(160, maxX - minX + padding * 2);
    const boxH = Math.max(160, maxY - minY + padding * 2);
    const viewW = el.clientWidth;
    const viewH = el.clientHeight;
    if (viewW <= 0 || viewH <= 0) return;

    const rawZoom = Math.min(viewW / boxW, viewH / boxH);
    const nextZoom = Math.min(1.35, Math.max(0.55, Math.round(rawZoom * 100) / 100));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    setZoom(nextZoom);
    requestAnimationFrame(() => {
      if (!containerRef.current) return;
      const vw = containerRef.current.clientWidth;
      const vh = containerRef.current.clientHeight;
      containerRef.current.scrollLeft = Math.max(
        0,
        Math.round(CANVAS_PAD_X + centerX * nextZoom - vw / 2)
      );
      containerRef.current.scrollTop = Math.max(
        0,
        Math.round(CANVAS_PAD_Y + centerY * nextZoom - vh / 2)
      );
    });
  }, [parts, wires, customParts]);

  // Auto-center circuit once on initial load and whenever switching steps
  useEffect(() => {
    if (!autoFitKey || parts.length === 0) return;
    if (lastAutoFitKeyRef.current === autoFitKey) return;
    lastAutoFitKeyRef.current = autoFitKey;
    const id = requestAnimationFrame(() => handleFitToScreen());
    return () => cancelAnimationFrame(id);
  }, [autoFitKey, parts.length, handleFitToScreen]);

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
          if (canEditWires) onCommitHistory();
          suppressNextWireClickRef.current = true;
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
    if (!canEditWires) {
      // In student View Mode, clicking a pin focuses the pin guide referencing it!
      if (onFocusGuide) {
        const match = pinGuides.find((g) =>
          (g.highlightPins || []).some((p) => p.partId === partId && p.pinId === pinId)
        );
        if (match) {
          onFocusGuide(focusedGuideId === match.id ? null : match.id);
        }
      }
      return;
    }
    setSelectedWireId(null);
    setSelectedPartId(null);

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

  const handleClickAutoWire = () => {
    if (!onAutoWireAnswer) return;
    const hasPartCountDiff =
      initialPartsCount !== undefined && parts.length !== initialPartsCount;
    if (wires.length > 0 || hasPartCountDiff) {
      setShowAutoWireConfirm(true);
      return;
    }
    setPendingWire(null);
    setSelectedWireId(null);
    setSelectedPartId(null);
    onAutoWireAnswer();
  };

  const handleConfirmAutoWire = () => {
    if (!onAutoWireAnswer) return;
    setShowAutoWireConfirm(false);
    setPendingWire(null);
    setSelectedWireId(null);
    setSelectedPartId(null);
    onAutoWireAnswer();
  };

  // Compute floating big key-pin badges from pinGuides
  const keyPinBadges = useMemo(() => {
    if (!showKeyPinLabels && !focusedGuide) return [];
    const seen = new Set<string>();
    const badges: Array<{
      key: string;
      partId: string;
      pinId: string;
      x: number;
      y: number;
      tag: string;
      color: string;
      isFocused: boolean;
      guideId: string;
    }> = [];

    // Prefer focused guide first so its color/tag always wins
    const orderedGuides = focusedGuide
      ? [focusedGuide, ...pinGuides.filter((g) => g.id !== focusedGuide.id)]
      : pinGuides;

    for (const g of orderedGuides) {
      const isFocusedGuide = focusedGuide?.id === g.id;
      if (!showKeyPinLabels && !isFocusedGuide) continue;
      if (focusedGuide && !isFocusedGuide) continue;

      for (const hp of g.highlightPins || []) {
        const key = `${hp.partId}::${hp.pinId}`;
        if (seen.has(key)) continue;
        const part = parts.find((p) => p.id === hp.partId);
        if (!part) continue;
        // Skip breadboard rail pins unless this guide is actively focused (keeps board uncluttered)
        if (part.type === 'breadboard-half' && !isFocusedGuide) continue;
        const pos = pinPositionMap.get(key);
        if (!pos) continue;
        seen.add(key);

        let ox = 0;
        let oy = -20;
        if (part.type === 'arduino-uno') {
          const isBottom = hp.pinId === '5V' || hp.pinId === '3V3' || hp.pinId === 'VIN' || hp.pinId.startsWith('GND1') || hp.pinId.startsWith('GND2') || hp.pinId.startsWith('A');
          oy = isBottom ? 22 : -22;
        } else if (part.type === 'breadboard-half') {
          oy = hp.pinId.startsWith('T_') ? -18 : 18;
        } else if (LED_PART_TYPES.includes(part.type)) {
          oy = 22;
          ox = hp.pinId === 'ANODE' ? 12 : -12;
        } else if (part.type === 'soil-moisture') {
          oy = 22;
        } else if (part.type === 'l9110s-driver') {
          oy = hp.pinId.startsWith('MA_') || hp.pinId.startsWith('MB_') ? -22 : 22;
        } else if (part.type === 'buzzer') {
          oy = 24;
        } else if (part.type === 'water-pump') {
          oy = hp.pinId === 'POS' ? -18 : 18;
          ox = 18;
        }

        badges.push({
          key,
          partId: hp.partId,
          pinId: hp.pinId,
          x: pos.x + ox,
          y: pos.y + oy,
          tag: hp.tag,
          color: hp.color || g.color || '#0284C7',
          isFocused: isFocusedGuide,
          guideId: g.id,
        });
      }
    }

    // Simple collision-avoidance so adjacent pins (e.g. 5V & GND, D9/D10/D11/D12, D5/D6) never cover each other!
    const estW = (tag: string, focused: boolean) => Math.max(36, tag.length * 7.2 + (focused ? 24 : 18));
    const estH = 22;
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const b of badges) {
      const w = estW(b.tag, b.isFocused);
      const h = estH;
      const baseX = b.x;
      const baseY = b.y;
      const prefersBelow = b.y > 160;
      const offsets: Array<[number, number]> = [
        [0, 0],
        [0, prefersBelow ? 22 : -22],
        [-30, 0],
        [30, 0],
        [-30, prefersBelow ? 22 : -22],
        [30, prefersBelow ? 22 : -22],
        [0, prefersBelow ? 44 : -44],
        [-58, 0],
        [58, 0],
      ];
      for (const [dx, dy] of offsets) {
        const cx = baseX + dx;
        const cy = baseY + dy;
        const hit = placed.some(
          (p) => Math.abs(cx - p.x) < (w + p.w) / 2 + 4 && Math.abs(cy - p.y) < (h + p.h) / 2 + 3
        );
        if (!hit) {
          b.x = cx;
          b.y = cy;
          break;
        }
      }
      placed.push({ x: b.x, y: b.y, w, h });
    }

    return badges;
  }, [showKeyPinLabels, focusedGuide, pinGuides, parts, pinPositionMap]);

  return (
    <div className="flex flex-col flex-1 h-full overflow-hidden bg-slate-100">
      {/* Canvas Toolbar — adapted cleanly by interactionMode */}
      <div className="h-10 flex items-center justify-between px-2.5 2xl:px-3 bg-white border-b border-slate-200 text-slate-700 text-xs shrink-0 gap-1.5 2xl:gap-2 flex-nowrap overflow-x-auto">
        {isViewMode ? (
          <>
            <div className="flex items-center gap-2 shrink-0 flex-nowrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                정답 회로 표시 중
              </span>
              {onTogglePracticeMode && (
                <button
                  type="button"
                  onClick={onTogglePracticeMode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 hover:bg-sky-100 text-[#0284C7] border border-[#02A2EC]/30 font-bold whitespace-nowrap transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  배선 연습
                </button>
              )}
              {focusedGuide && onFocusGuide && (
                <button
                  type="button"
                  onClick={() => onFocusGuide(null)}
                  className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold whitespace-nowrap"
                >
                  전체 선 보기
                </button>
              )}
              {hasBentWires && (
                <button
                  type="button"
                  onClick={() => {
                    wires.forEach((w) => {
                      if (w.midX !== undefined || w.midY !== undefined) {
                        onUpdateWire(w.id, { midX: undefined, midY: undefined }, false);
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  전선 원래대로
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              <span className="hidden md:inline text-slate-400 text-[11px] whitespace-nowrap">
                드래그 = 화면 이동 · 휠 = 확대/축소 · 전선 클릭 = 핀 강조 · 전선 끌기 = 선 휘기
              </span>
              <button
                type="button"
                onClick={handleFitToScreen}
                title="전체 부품이 한눈에 보이도록 화면 맞춤"
                aria-label="화면 맞춤"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-50 hover:bg-slate-200 border border-slate-200 text-slate-700 font-semibold whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                화면 맞춤
              </button>
              <button
                type="button"
                onClick={() => exportCircuitToPng(parts, wires, customParts)}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#E0F5FE] text-[#0284C7] border border-[#02A2EC]/30 hover:bg-[#BAE6FD] font-semibold whitespace-nowrap"
                title="현재 회로도를 고화질 PNG 이미지로 저장합니다"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PNG</span>
              </button>
            </div>
          </>
        ) : (
        <>
        <div className="flex items-center gap-1.5 2xl:gap-2.5 shrink-0 flex-nowrap">
          {isPracticeMode && onTogglePracticeMode && (
            <button
              type="button"
              onClick={onTogglePracticeMode}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              정답 보기 복귀
            </button>
          )}
          {isPartsCollapsed && onRequestExpandParts && (
            <button
              type="button"
              onClick={onRequestExpandParts}
              title="부품함 열기"
              aria-label="부품함 열기"
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#E0F5FE] text-[#0284C7] border border-[#02A2EC]/30 hover:bg-[#BAE6FD] font-semibold whitespace-nowrap shrink-0"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">부품함 열기</span>
            </button>
          )}
          <span className="font-semibold text-slate-600 whitespace-nowrap shrink-0">
            <span className="hidden 2xl:inline">선 색상:</span>
            <span className="2xl:hidden">선:</span>
          </span>
          <div className="flex items-center gap-1 2xl:gap-1.5 shrink-0">
            {WIRE_COLORS.map((c) => {
              const isActive = selectedWire ? selectedWire.color === c.hex : wireColor === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  aria-label={`점퍼선 색상: ${c.name}`}
                  aria-pressed={wireColor === c.hex}
                  onClick={() => handleColorPick(c.hex)}
                  className={`w-4 h-4 2xl:w-5 2xl:h-5 rounded-full border-2 transition-transform shrink-0 ${
                    isActive
                      ? 'scale-125 border-slate-900 ring-2 ring-[#02A2EC]'
                      : 'border-slate-300 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
          {isPracticeMode ? (
            <span className="hidden xl:inline text-sky-700 font-semibold whitespace-nowrap shrink-0">
              부품 위치 고정 · 전선만 직접 연습
            </span>
          ) : (
            <span className="hidden 2xl:inline text-slate-400 ml-1 whitespace-nowrap shrink-0">
              💡 전선 우클릭 = 즉시 삭제 · 드래그 = 경로 이동
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 2xl:gap-2 shrink-0 flex-nowrap">
          {/* Undo / Redo Buttons */}
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="뒤로 가기 / 실행 취소 (Ctrl+Z)"
              className="flex items-center gap-1 px-2 py-1 hover:bg-slate-200 text-slate-700 disabled:opacity-35 disabled:hover:bg-transparent font-medium border-r border-slate-200 whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">뒤로</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="앞으로 가기 / 다시 실행 (Ctrl+Y)"
              className="flex items-center gap-1 px-2 py-1 hover:bg-slate-200 text-slate-700 disabled:opacity-35 disabled:hover:bg-transparent font-medium whitespace-nowrap"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">앞으로</span>
            </button>
          </div>

          {isPracticeMode && onResetToAnswer && (
            <button
              type="button"
              onClick={onResetToAnswer}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 font-semibold whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              정답 채우기
            </button>
          )}

          {showAutoWire && onAutoWireAnswer && (
            <button
              type="button"
              onClick={handleClickAutoWire}
              className="flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-[#FBBF24]/60 hover:bg-amber-100 font-medium whitespace-nowrap shrink-0"
              title="정답 회로 배선을 자동으로 연결합니다"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">정답 배선 보기</span>
              <span className="2xl:hidden">정답 배선</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportCircuitToPng(parts, wires, customParts)}
            className="flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-md bg-[#E0F5FE] text-[#0284C7] border border-[#02A2EC]/30 hover:bg-[#BAE6FD] font-medium whitespace-nowrap shrink-0"
            title="현재 회로도를 고화질 PNG 이미지로 저장합니다"
          >
            <ImageDown className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">PNG 저장</span>
            <span className="2xl:hidden">PNG</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingWire(null);
              setSelectedWireId(null);
              onClearWires();
            }}
            title="캔버스의 모든 점퍼선 배선을 지웁니다"
            className="flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            배선 초기화
          </button>
        </div>
        </>
        )}
      </div>

      {/* Instructor Quick Bar Slot (only in edit mode) */}
      {isEditMode && teacherQuickBar}

      {/* Prominent Focus Callout Banner when a pin connection is selected */}
      {focusedGuide && (
        <div className="px-3.5 py-2 bg-[#E0F5FE] border-b border-[#02A2EC]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span
              className="w-3 h-3 rounded-full shrink-0 ring-4 ring-white/80 shadow-sm"
              style={{ backgroundColor: focusedGuide.color }}
            />
            <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs sm:text-sm font-extrabold whitespace-nowrap">
              {focusedGuide.fromLabel}
            </span>
            <span className="text-sm font-black text-[#0284C7] shrink-0">━━▶</span>
            <span
              className="px-2.5 py-0.5 rounded-lg text-white text-xs sm:text-sm font-extrabold whitespace-nowrap shadow-sm"
              style={{ backgroundColor: focusedGuide.color }}
            >
              {focusedGuide.toLabel}
            </span>
            {focusedGuide.note && (
              <span className="text-xs font-semibold text-slate-600 truncate max-w-[360px]">
                ({focusedGuide.note})
              </span>
            )}
          </div>
          {onFocusGuide && (
            <button
              type="button"
              onClick={() => onFocusGuide(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              선택 해제
            </button>
          )}
        </div>
      )}

      {/* Canvas Viewport Wrapper (anchors floating HUDs & modals independent of scroll) */}
      <div
        className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
        onContextMenu={(e) => {
          if (pendingWire) {
            e.preventDefault();
            setPendingWire(null);
          }
        }}
      >
        {/* Floating Banner: Pending Wire Connection Mode (z-36) */}
        {pendingWire && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-[36] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/90 backdrop-blur-md text-white text-xs shadow-lg border border-emerald-400/50 max-w-[calc(100%-24px)] whitespace-nowrap"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            {pendingSourceMeta && (
              <>
                <span className="font-semibold text-emerald-300 truncate max-w-[200px]">
                  {pendingSourceMeta.partLabel} · {pendingSourceMeta.pinLabel}
                </span>
                <span className="text-slate-400 shrink-0">→</span>
              </>
            )}
            <span className="text-slate-100 shrink-0">
              연결할 도착 핀을 클릭하세요 (취소: ESC / 우클릭)
            </span>
            <button
              type="button"
              onClick={() => setPendingWire(null)}
              className="ml-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-rose-500 text-white font-semibold transition-colors shrink-0"
            >
              취소 ×
            </button>
          </div>
        )}

        {/* Floating Pill HUD: Selected Wire Controls (z-35) */}
        {!pendingWire && selectedWire && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-[35] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-sky-300 shadow-lg text-xs text-sky-950 max-w-[calc(100%-24px)] whitespace-nowrap"
          >
            <span
              className="w-3 h-3 rounded-full border border-slate-900/30 shrink-0"
              style={{ backgroundColor: selectedWire.color }}
            />
            <span className="font-semibold">선택한 전선</span>
            {selectedWire.midX !== undefined && (
              <button
                type="button"
                onClick={() =>
                  onUpdateWire(selectedWire.id, { midX: undefined, midY: undefined }, true)
                }
                title="전선 곡선 초기화"
                className="px-2 py-0.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-medium"
              >
                선 펴기
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onDeleteWire(selectedWire.id);
                setSelectedWireId(null);
              }}
              title="선택한 전선 삭제 (Delete / Backspace)"
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </button>
          </div>
        )}

        {/* Floating Pill HUD: Selected Part Controls (z-35) */}
        {!pendingWire && selectedPart && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-[35] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-[#02A2EC]/45 shadow-lg text-xs text-[#0F172A] max-w-[calc(100%-24px)] overflow-x-auto whitespace-nowrap"
          >
            <span className="font-bold text-[#0369A1] max-w-[130px] truncate">
              {selectedPart.label}
            </span>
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
                <div className="flex items-center gap-1 rounded-full bg-white border border-[#02A2EC]/40 px-2 py-0.5">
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
                    className="w-14 px-1 text-[11px] font-mono font-bold text-[#0F172A] bg-transparent focus:outline-none"
                  />
                  <select
                    value={isKilo ? 'kohm' : 'ohm'}
                    onChange={(e) => {
                      const nextUnit = e.target.value as 'ohm' | 'kohm';
                      applyOhms(nextUnit === 'kohm' ? displayVal * 1000 : displayVal);
                    }}
                    title="저항 단위 선택 (Ω / kΩ)"
                    className="text-[11px] font-mono font-bold text-[#0284C7] bg-[#F0F9FF] rounded-full px-1.5 py-0.5 focus:outline-none cursor-pointer"
                  >
                    <option value="ohm">Ω</option>
                    <option value="kohm">kΩ</option>
                  </select>
                </div>
              );
            })()}
            <button
              type="button"
              onClick={() =>
                onUpdatePart(selectedPart.id, {
                  rotation: ((selectedPart.rotation ?? 0) + 90) % 360,
                })
              }
              title="부품 90° 회전 (단축키 R)"
              className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white hover:bg-sky-50 border border-[#02A2EC]/30 font-medium"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {selectedPart.rotation ?? 0}°
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdatePart(selectedPart.id, {
                  flipX: !selectedPart.flipX,
                })
              }
              title="부품 좌우 반전 — 핀 위치 좌우 바꾸기 (단축키 F)"
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium transition-colors ${
                selectedPart.flipX
                  ? 'bg-[#02A2EC] text-white border-[#0284C7]'
                  : 'bg-white hover:bg-sky-50 border-[#02A2EC]/30'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              반전
            </button>
            <div className="flex items-center rounded-full bg-white border border-[#02A2EC]/30 overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  onUpdatePart(selectedPart.id, {
                    scale: Math.max(
                      0.6,
                      Math.round(((selectedPart.scale ?? 1) - 0.15) * 100) / 100
                    ),
                  })
                }
                title="선택한 부품 축소"
                className="p-1 hover:bg-sky-50"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onUpdatePart(selectedPart.id, { scale: 1 })}
                title="부품 크기 100% 초기화"
                className="px-1.5 py-0.5 text-[11px] font-mono font-semibold hover:bg-sky-50 border-x border-[#02A2EC]/30"
              >
                {Math.round((selectedPart.scale ?? 1) * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdatePart(selectedPart.id, {
                    scale: Math.min(
                      2.0,
                      Math.round(((selectedPart.scale ?? 1) + 0.15) * 100) / 100
                    ),
                  })
                }
                title="선택한 부품 확대"
                className="p-1 hover:bg-sky-50"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleRequestDeletePart(selectedPart)}
              title="선택한 부품 삭제 (Delete / Backspace)"
              className="p-1 rounded-full bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* In-App Confirm Modal for Auto-Wire Answer */}
        {showAutoWireConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="autowire-confirm-title"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setShowAutoWireConfirm(false)}
            className="absolute inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 space-y-3 text-xs text-[#0F172A]"
            >
              <div className="flex items-center gap-2 font-bold text-sm text-amber-800">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span id="autowire-confirm-title">정답 배선 보기</span>
              </div>
              <p className="text-slate-600 leading-relaxed break-keep">
                현재 배선과 추가 부품이 기본 정답 회로로 교체됩니다. 적용할까요? (적용 후 Ctrl+Z로 되돌릴 수 있습니다)
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAutoWireConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAutoWire}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-sm transition-colors"
                >
                  정답 배선 적용
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Fritzing Breadboard Workspace */}
        <div
          ref={containerRef}
          className={`relative flex-1 overflow-auto fritzing-grid select-none ${
            panning ? 'cursor-grabbing' : 'cursor-default'
          }`}
          onWheel={handleWheel}
          onMouseDown={(e) => {
            if (e.button === 2 && pendingWire) return;
            blurActiveTextInput();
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
        {/* Outer scroll-size wrapper with generous surrounding padding so any circuit can be centered */}
        <div
          style={{
            width: LOGICAL_BOARD_W * zoom + CANVAS_PAD_X * 2,
            height: LOGICAL_BOARD_H * zoom + CANVAS_PAD_Y * 2,
            position: 'relative',
          }}
        >
          {/* Inner logical Fritzing coordinate board */}
          <div
            ref={boardRef}
            style={{
              position: 'absolute',
              left: CANVAS_PAD_X,
              top: CANVAS_PAD_Y,
              width: LOGICAL_BOARD_W,
              height: LOGICAL_BOARD_H,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
            }}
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
                    if (!canEditParts) return; // Let canvas panning work everywhere when parts are locked!
                    if (pendingWire) return;
                    if (e.button === 2) return;
                    e.stopPropagation();
                    blurActiveTextInput();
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
                  onClick={(e) => {
                    if (!canEditParts) return;
                    e.stopPropagation();
                  }}
                  className={`absolute rounded-lg transition-shadow ${
                    canEditParts ? 'cursor-grab active:cursor-grabbing' : 'cursor-grab'
                  } ${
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
                const isFocusedWire = Boolean(focusedGuide) && focusedWireIdSet.has(wire.id);
                const isDimmedWire = Boolean(focusedGuide) && !isFocusedWire;

                return (
                  <g
                    key={wire.id}
                    style={{ opacity: isDimmedWire ? 0.16 : 1, transition: 'opacity 180ms ease' }}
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
                        if (!canEditWires) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (pendingWire) {
                          setPendingWire(null);
                          return;
                        }
                        onDeleteWire(wire.id);
                        if (selectedWireId === wire.id) setSelectedWireId(null);
                      }}
                      onMouseDown={(e) => {
                        if (e.button === 2) return;
                        if (pendingWire) return;
                        e.stopPropagation();
                        blurActiveTextInput();
                        suppressNextWireClickRef.current = false;
                        if (canEditWires) {
                          setSelectedWireId(wire.id);
                          setSelectedPartId(null);
                        }
                        const pt = getRelativePoint(e.clientX, e.clientY);
                        setDraggingWire({ id: wire.id, startX: pt.x, startY: pt.y, moved: false });
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressNextWireClickRef.current) {
                          suppressNextWireClickRef.current = false;
                          return;
                        }
                        if (!canEditWires) {
                          // Find matching guide and toggle focus!
                          if (onFocusGuide) {
                            const match = pinGuides.find(
                              (g) =>
                                (g.wireIds || []).includes(wire.id) ||
                                (g.highlightPins || []).some(
                                  (hp) =>
                                    (hp.partId === wire.fromPartId && hp.pinId === wire.fromPinId) ||
                                    (hp.partId === wire.toPartId && hp.pinId === wire.toPinId)
                                )
                            );
                            if (match) {
                              onFocusGuide(focusedGuideId === match.id ? null : match.id);
                            }
                          }
                          return;
                        }
                        setSelectedWireId(wire.id);
                        setSelectedPartId(null);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onUpdateWire(wire.id, { midX: undefined, midY: undefined }, canEditWires);
                      }}
                    />
                    {/* Focus glow halo */}
                    {isFocusedWire && (
                      <path
                        d={d}
                        fill="none"
                        stroke={wire.color}
                        strokeWidth="13"
                        strokeLinecap="round"
                        opacity="0.3"
                      />
                    )}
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
                    {!isSelected && !isFocusedWire && isHovered && (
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
                      strokeWidth={isFocusedWire ? 7 : 5.5}
                      strokeLinecap="round"
                      transform="translate(0, 2)"
                    />
                    {/* Actual Fritzing Jumper Wire */}
                    <path
                      d={d}
                      fill="none"
                      stroke={wire.color}
                      strokeWidth={isFocusedWire ? 5.5 : 3.8}
                      strokeLinecap="round"
                      className={isFocusedWire ? 'wire-focus-dash' : undefined}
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
                          blurActiveTextInput();
                          suppressNextWireClickRef.current = true;
                          if (canEditWires) {
                            setSelectedWireId(wire.id);
                            setSelectedPartId(null);
                            onCommitHistory();
                          }
                          const pt = getRelativePoint(e.clientX, e.clientY);
                          setDraggingWire({ id: wire.id, startX: pt.x, startY: pt.y, moved: true });
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onUpdateWire(wire.id, { midX: undefined, midY: undefined }, canEditWires);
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

              {/* Pulse rings around focused pins */}
              {focusedGuide &&
                (focusedGuide.highlightPins || []).map((hp) => {
                  const pos = pinPositionMap.get(`${hp.partId}::${hp.pinId}`);
                  if (!pos) return null;
                  const c = hp.color || focusedGuide.color || '#0284C7';
                  return (
                    <g key={`pulse-${hp.partId}-${hp.pinId}`}>
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="13"
                        fill={c}
                        fillOpacity="0.16"
                        stroke={c}
                        strokeWidth="3"
                        className="pin-pulse-ring"
                      />
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="5.5"
                        fill={c}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
            </svg>

            {/* LAYER 32: Key Pin Big Floating Badges */}
            {keyPinBadges.length > 0 && (
              <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 32 }}>
                {keyPinBadges.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onFocusGuide) {
                        onFocusGuide(focusedGuideId === b.guideId ? null : b.guideId);
                      }
                    }}
                    style={{
                      left: b.x,
                      top: b.y,
                      transform: 'translate(-50%, -50%)',
                      backgroundColor: b.color,
                      zIndex: b.isFocused ? 38 : 32,
                    }}
                    className={`absolute pointer-events-auto rounded-md text-white font-extrabold border-2 border-white shadow-md whitespace-nowrap transition-transform cursor-pointer ${
                      b.isFocused
                        ? 'px-2.5 py-0.5 text-xs scale-110 ring-2 ring-slate-900/20'
                        : 'px-2 py-0.5 text-[11px] hover:scale-110'
                    }`}
                  >
                    {b.tag}
                  </button>
                ))}
              </div>
            )}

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
                    aria-label={`${part.label} · ${pin.label}`}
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
                        : focusedPinKeySet.has(`${part.id}::${pin.id}`)
                        ? 'bg-white ring-4 ring-[#02A2EC] scale-125'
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
            {canEditWires && selectedWire && draggingWire?.id !== selectedWire.id && (() => {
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

        {/* Always-visible Floating Bottom-Right Zoom Controls */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 z-[36] flex items-center rounded-xl bg-white/95 backdrop-blur border border-slate-200 shadow-lg overflow-hidden text-xs"
        >
          <button
            type="button"
            onClick={() => applyZoom(zoom - 0.15)}
            title="회로 축소"
            aria-label="회로 축소"
            className="p-2 hover:bg-slate-100 text-slate-700"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => applyZoom(1)}
            title="100% 원래 크기"
            className="px-2.5 py-2 font-mono font-bold text-slate-800 hover:bg-slate-100 border-x border-slate-200 min-w-[54px] text-center"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => applyZoom(zoom + 0.15)}
            title="회로 확대"
            aria-label="회로 확대"
            className="p-2 hover:bg-slate-100 text-slate-700"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            title="전체 회로 화면 맞춤"
            className="flex items-center gap-1 px-2.5 py-2 hover:bg-sky-50 text-[#0284C7] font-bold border-l border-slate-200 whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            화면 맞춤
          </button>
        </div>
      </div>
    </div>
  );
};
