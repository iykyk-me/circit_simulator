import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  ArrowLeft,
  ArrowRight,
  Usb,
  FileText,
  Eye,
  Link2,
  Save,
  Plus,
  Package,
  Copy,
  Sparkles,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Info,
  Pin,
  PinOff,
  GraduationCap,
} from 'lucide-react';
import {
  CircuitCourse,
  CircuitModule,
  PartDefinition,
  PinGuideItem,
  PlacedPart,
  SimulationState,
  Wire,
} from './types/circuit';
import { buildDefaultCatalog, createEmptyModule } from './data/defaultCourses';
import { getPartDefinition } from './parts/catalog';
import { buildNetlist, evaluateHardwareState, validateCircuit } from './engine/netlist';
import {
  ArduinoSketchError,
  compileArduinoSketch,
  diagnoseRuntimeError,
  normalizeArduinoPin,
} from './engine/arduinoRuntime';
import {
  cloneCourseWithModules,
  cloneModuleAsTemplate,
  cloneModuleForCourse,
  deleteCourseFromStore,
  deleteModuleFromStore,
  exportCatalogJson,
  extractPinGuidesFromCircuit,
  fetchPublishedCatalog,
  fetchTeacherCatalog,
  generateId,
  loadLocalStore,
  parseCatalogJson,
  saveCourseBundleToStore,
  saveCourseToStore,
  saveLocalStore,
  saveModuleToStore,
  StoreMutationResult,
} from './engine/circuitStore';
import { isSafePdfUrl, sanitizePdfUrl } from './engine/security';
import { BridgeStatus, PicoSerialBridge } from './engine/webSerialBridge';
import {
  getSavedTeacherAuth,
  saveTeacherAuth,
  TeacherAuthSession,
} from './engine/supabaseClassroom';
import { PicoLogo } from './components/PicoLogo';
import { CircuitCanvas, WIRE_COLORS } from './components/CircuitCanvas';
import { SimpleRightPanel } from './components/SimpleRightPanel';
import { PartsSidebar } from './components/PartsSidebar';
import { HardwareBridgeModal } from './components/HardwareBridgeModal';
import { TeacherLoginModal } from './components/TeacherLoginModal';
import { TeacherHomePage } from './components/TeacherHomePage';

type ViewMode = 'student' | 'teacher-home' | 'teacher-editor';

function moistureToAnalog(percent: number): number {
  return Math.round(950 - (percent / 100) * 700);
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 8);
}

function isTeacherRoute(): boolean {
  const path = window.location.pathname;
  const hash = window.location.hash;
  const params = new URLSearchParams(window.location.search);
  return path === '/teacher' || hash === '#teacher' || params.get('role') === 'teacher';
}

function getCourseIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('course');
}

function createInitialSim(): SimulationState {
  return {
    isRunning: false,
    soilMoisturePercent: 35,
    soilAnalogRaw: moistureToAnalog(35),
    temperatureC: 24,
    airHumidityPercent: 55,
    digitalOutputs: {},
    pinModes: {},
    relayActive: false,
    pumpRunning: false,
    ledOn: false,
    ledStates: {},
    ledBrightness: {},
    ledOvercurrent: {},
    buzzerOn: false,
    lcdLines: ['                ', '                '],
    serialLogs: [],
    runtimeError: null,
    codeErrors: [],
  };
}

function findOpenCanvasSpot(
  existingParts: PlacedPart[],
  def: PartDefinition,
  customParts: PartDefinition[]
): { x: number; y: number } {
  const boxes = existingParts.map((p) => {
    const d = getPartDefinition(p.type, customParts);
    return { x: p.x, y: p.y, w: d?.width ?? 60, h: d?.height ?? 60 };
  });
  for (let y = 50; y <= 500; y += 44) {
    for (let x = 390; x <= 680; x += 44) {
      const overlaps = boxes.some(
        (b) =>
          !(x + def.width + 12 <= b.x || b.x + b.w + 12 <= x || y + def.height + 12 <= b.y || b.y + b.h + 12 <= y)
      );
      if (!overlaps) return { x, y };
    }
  }
  return { x: 420 + (existingParts.length % 4) * 24, y: 120 + (existingParts.length % 4) * 24 };
}

function slugifyCourseId(title: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return ascii ? `${ascii}-${Date.now().toString(36).slice(-4)}` : generateId('course');
}

export function App() {
  // Auth & Routing
  const [teacherAuth, setTeacherAuth] = useState<TeacherAuthSession | null>(() => getSavedTeacherAuth());
  const [teacherLoginOpen, setTeacherLoginOpen] = useState<boolean>(() => isTeacherRoute() && !getSavedTeacherAuth());
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    isTeacherRoute() && getSavedTeacherAuth() ? 'teacher-home' : 'student'
  );
  const [isStudentPreviewInEditor, setIsStudentPreviewInEditor] = useState(false);

  // Catalog State (Modules stored independently for DB 1-row-per-module design)
  const initialLocal = useMemo(() => loadLocalStore(), []);
  const [courses, setCourses] = useState<CircuitCourse[]>(initialLocal.courses);
  const [modules, setModules] = useState<CircuitModule[]>(initialLocal.modules);
  const [dataSource, setDataSource] = useState<'supabase' | 'local'>('local');

  // Active Course / Module
  const [activeCourseId, setActiveCourseId] = useState<string>(() => {
    const req = getCourseIdFromUrl();
    if (req && initialLocal.courses.some((c) => c.id === req)) return req;
    return initialLocal.courses[0]?.id || 'smartfarm';
  });
  const [activeModuleId, setActiveModuleId] = useState<string>(() => {
    const req = getCourseIdFromUrl();
    const course =
      (req && initialLocal.courses.find((c) => c.id === req)) || initialLocal.courses[0];
    return course?.moduleIds[0] || initialLocal.modules[0]?.id || '';
  });
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);

  // Active Canvas Working Copy
  const [parts, setParts] = useState<PlacedPart[]>([]);
  const [wires, setWires] = useState<Wire[]>([]);
  const [customParts, setCustomParts] = useState<PartDefinition[]>([]);
  const [pinGuides, setPinGuides] = useState<PinGuideItem[]>([]);
  const [code, setCode] = useState<string>('');
  const [wireColor, setWireColor] = useState<string>(WIRE_COLORS[0].hex);

  // Student UI helpers
  const [showKeyPinLabels, setShowKeyPinLabels] = useState<boolean>(true);
  const [focusedGuideId, setFocusedGuideId] = useState<string | null>(null);
  const [isPracticeMode, setIsPracticeMode] = useState<boolean>(false);
  const [isPartsCollapsed, setIsPartsCollapsed] = useState<boolean>(false);

  // Modals & Popovers
  const [hardwareModalOpen, setHardwareModalOpen] = useState(false);
  const [pdfModalUrl, setPdfModalUrl] = useState<string | null>(null);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [showPdfEditor, setShowPdfEditor] = useState(false);
  const [pdfInputDraft, setPdfInputDraft] = useState('');
  const [isSavingDb, setIsSavingDb] = useState(false);
  const [editingModuleTitle, setEditingModuleTitle] = useState(false);

  // Undo / Redo History
  const [past, setPast] = useState<Array<{ parts: PlacedPart[]; wires: Wire[] }>>([]);
  const [future, setFuture] = useState<Array<{ parts: PlacedPart[]; wires: Wire[] }>>([]);

  // Toast
  const [toast, setToast] = useState<{
    message: string;
    kind: 'success' | 'warning' | 'error' | 'info';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback(
    (message: string, kind: 'success' | 'warning' | 'error' | 'info' = 'info', ms = 3000) => {
      setToast({ message, kind });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), ms);
    },
    []
  );

  // Simulation & Hardware Bridge
  const [sim, setSim] = useState<SimulationState>(createInitialSim);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('disconnected');
  const [bridgeMessage, setBridgeMessage] = useState<string>('');
  const [syncRealHardware, setSyncRealHardware] = useState<boolean>(true);
  const syncRealHardwareRef = useRef(syncRealHardware);
  syncRealHardwareRef.current = syncRealHardware;

  const partsRef = useRef(parts);
  partsRef.current = parts;
  const wiresRef = useRef(wires);
  wiresRef.current = wires;
  const customPartsRef = useRef(customParts);
  customPartsRef.current = customParts;
  const pinGuidesRef = useRef(pinGuides);
  pinGuidesRef.current = pinGuides;
  const soilMoistureRef = useRef(sim.soilMoisturePercent);
  soilMoistureRef.current = sim.soilMoisturePercent;
  const digitalOutputsRef = useRef<Record<string, boolean>>({});
  const pinModesRef = useRef<Record<string, 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'>>({});
  const serialLineBufferRef = useRef('');
  const lcdBufferRef = useRef<[string, string]>(['                ', '                ']);
  const lcdCursorRef = useRef({ col: 0, row: 0 });
  const runIdRef = useRef(0);
  const stopSimulationRef = useRef<() => void>(() => {});
  const bridgeRef = useRef<PicoSerialBridge | null>(null);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  if (!bridgeRef.current) {
    bridgeRef.current = new PicoSerialBridge(
      (st, msg) => {
        setBridgeStatus(st);
        if (msg !== undefined) setBridgeMessage(msg);
      },
      () => {
        stopSimulationRef.current();
        showToastRef.current('아두이노 보드 연결이 끊어졌습니다. USB 케이블을 확인해 주세요.', 'warning', 4500);
      }
    );
  }

  // Persist local cache whenever catalog changes
  useEffect(() => {
    saveLocalStore(courses, modules);
  }, [courses, modules]);

  // Ensure catalog never stays empty (re-seed outside render phase)
  useEffect(() => {
    if (courses.length === 0) {
      const seeded = buildDefaultCatalog();
      setCourses(seeded.courses);
      setModules(seeded.modules);
      loadedModuleIdRef.current = '';
    }
  }, [courses.length]);

  const handleStoreResult = useCallback(
    (res: StoreMutationResult, successMsg?: string, kind: 'success' | 'info' = 'success'): boolean => {
      if (res.refreshedSession) {
        setTeacherAuth(res.refreshedSession);
      }
      if (res.authExpired) {
        saveTeacherAuth(null);
        setTeacherAuth(null);
        setTeacherLoginOpen(true);
        showToast(res.error || '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.', 'error', 4500);
        return false;
      }
      if (!res.ok) {
        showToast(res.error || 'DB 작업에 실패했습니다.', 'error', 4000);
        return false;
      }
      if (successMsg) {
        showToast(successMsg, kind);
      }
      return true;
    },
    [showToast]
  );

  // Initial HTTP catalog load (stateless GET — no WebSocket!)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (isTeacherRoute() && teacherAuth) {
        const res = await fetchTeacherCatalog(teacherAuth);
        if (cancelled) return;
        if (res.refreshedSession) setTeacherAuth(res.refreshedSession);
        if (res.authExpired) {
          saveTeacherAuth(null);
          setTeacherAuth(null);
          setTeacherLoginOpen(true);
          showToast('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.', 'error', 4500);
          return;
        }
        if (res.source === 'supabase') {
          loadedModuleIdRef.current = '';
        }
        setCourses(res.courses);
        setModules(res.modules);
        setDataSource(res.source);
      } else if (!isTeacherRoute()) {
        const res = await fetchPublishedCatalog();
        if (cancelled) return;
        if (res.courses.length > 0) {
          if (res.source === 'supabase') {
            loadedModuleIdRef.current = '';
          }
          setCourses(res.courses);
          setModules((prev) => {
            if (res.source === 'supabase') return res.modules;
            return prev.length > 0 ? prev : res.modules;
          });
          setDataSource(res.source);
          const req = getCourseIdFromUrl();
          const chosen = (req && res.courses.find((c) => c.id === req)) || res.courses[0];
          if (chosen) {
            setActiveCourseId(chosen.id);
            if (chosen.moduleIds[0]) setActiveModuleId(chosen.moduleIds[0]);
          }
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derived active course & ordered modules
  const publishedCourses = useMemo(() => courses.filter((c) => c.isPublished), [courses]);
  const activeCourse = useMemo(
    () => courses.find((c) => c.id === activeCourseId) || publishedCourses[0] || courses[0] || null,
    [courses, publishedCourses, activeCourseId]
  );

  const courseModules = useMemo(() => {
    if (!activeCourse) return [];
    return activeCourse.moduleIds
      .map((id) => modules.find((m) => m.id === id))
      .filter((m): m is CircuitModule => Boolean(m));
  }, [activeCourse, modules]);

  const activeModule = useMemo(() => {
    if (viewMode === 'teacher-editor' && editingTemplateId) {
      return modules.find((m) => m.id === editingTemplateId) || null;
    }
    return (
      courseModules.find((m) => m.id === activeModuleId) ||
      courseModules[0] ||
      modules.find((m) => m.id === activeModuleId) ||
      null
    );
  }, [viewMode, editingTemplateId, courseModules, activeModuleId, modules]);

  const activeModuleIndex = useMemo(
    () => (activeModule ? courseModules.findIndex((m) => m.id === activeModule.id) : -1),
    [courseModules, activeModule]
  );

  const isEditorActive = viewMode === 'teacher-editor' && !isStudentPreviewInEditor;

  // Load module contents into working state whenever switching active module
  const loadedModuleIdRef = useRef<string>('');
  const [loadedModuleKey, setLoadedModuleKey] = useState<string>('');
  useEffect(() => {
    if (!activeModule) return;
    if (loadedModuleIdRef.current === activeModule.id) return;
    loadedModuleIdRef.current = activeModule.id;

    stopSimulationRef.current();
    setParts(JSON.parse(JSON.stringify(activeModule.parts)));
    setWires(JSON.parse(JSON.stringify(activeModule.wires)));
    setCustomParts(JSON.parse(JSON.stringify(activeModule.customParts || [])));
    setPinGuides(JSON.parse(JSON.stringify(activeModule.pinGuides || [])));
    setCode(activeModule.testCode || '');
    setFocusedGuideId(null);
    setIsPracticeMode(false);
    setPast([]);
    setFuture([]);
    setEditingModuleTitle(false);
    setLoadedModuleKey(`${activeModule.id}:${activeModule.updatedAt || ''}`);
    setSim((prev) => ({ ...createInitialSim(), soilMoisturePercent: prev.soilMoisturePercent, soilAnalogRaw: prev.soilAnalogRaw }));
  }, [activeModule]);

  // Validation rules collected from pinGuides
  const validationRules = useMemo(
    () => pinGuides.map((g) => g.rule).filter((r): r is NonNullable<typeof r> => Boolean(r)),
    [pinGuides]
  );

  const validation = useMemo(
    () => validateCircuit(parts, wires, validationRules, customParts),
    [parts, wires, validationRules, customParts]
  );

  // Sync live hardware outputs during simulation
  const syncHardwareOutputs = useCallback(() => {
    const ctx = buildNetlist(partsRef.current, wiresRef.current, customPartsRef.current);
    const val = validateCircuit(
      partsRef.current,
      wiresRef.current,
      pinGuidesRef.current.map((g) => g.rule).filter((r): r is NonNullable<typeof r> => Boolean(r)),
      customPartsRef.current
    );
    const hw = evaluateHardwareState(ctx, digitalOutputsRef.current, val.hasShortCircuit);
    setSim((prev) => ({
      ...prev,
      digitalOutputs: { ...digitalOutputsRef.current },
      pinModes: { ...pinModesRef.current },
      relayActive: hw.relayActive,
      pumpRunning: hw.pumpRunning,
      ledOn: hw.ledOn,
      ledStates: hw.ledStates,
      ledBrightness: hw.ledBrightness,
      ledOvercurrent: hw.ledOvercurrent,
      buzzerOn: hw.buzzerOn,
      lcdLines: [...lcdBufferRef.current] as [string, string],
    }));
  }, []);

  const stopSimulation = useCallback(() => {
    runIdRef.current += 1;
    digitalOutputsRef.current = {};
    serialLineBufferRef.current = '';
    setSim((prev) => ({
      ...prev,
      isRunning: false,
      digitalOutputs: {},
      relayActive: false,
      pumpRunning: false,
      ledOn: false,
      ledStates: {},
      buzzerOn: false,
    }));
    if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
      for (const pin of [5, 6, 9, 10, 11, 12, 13]) {
        void bridgeRef.current.digitalWrite(pin, false);
      }
    }
  }, []);
  stopSimulationRef.current = stopSimulation;

  const startSimulation = useCallback(() => {
    stopSimulation();
    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;

    const val = validateCircuit(
      partsRef.current,
      wiresRef.current,
      pinGuidesRef.current.map((g) => g.rule).filter((r): r is NonNullable<typeof r> => Boolean(r)),
      customPartsRef.current
    );
    if (val.hasShortCircuit) {
      setSim((prev) => ({
        ...prev,
        runtimeError: '5V(+)와 GND(−) 합선이 감지되어 실행을 중단했습니다. 배선을 확인해 주세요.',
        isRunning: false,
      }));
      return;
    }

    const pendingLogs: Array<{ time: string; text: string }> = [];
    const flushLogs = () => {
      if (pendingLogs.length === 0) return;
      const batch = [...pendingLogs];
      pendingLogs.length = 0;
      setSim((prev) => ({
        ...prev,
        serialLogs: [...prev.serialLogs, ...batch].slice(-60),
      }));
    };

    const sleepCancelable = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        const clamped = Math.max(50, Math.min(5000, Number(ms) || 100));
        window.setTimeout(() => {
          if (runIdRef.current !== myRunId) reject(new Error('__STOPPED__'));
          else resolve();
        }, clamped);
      });

    const api = {
      pinMode: (pin: number | string, mode: string) => {
        const key = normalizeArduinoPin(pin);
        const normMode =
          mode === 'OUTPUT' ? 'OUTPUT' : mode === 'INPUT_PULLUP' ? 'INPUT_PULLUP' : 'INPUT';
        pinModesRef.current[key] = normMode;
        if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
          const pinNum = parseInt(key.replace(/^D/, ''), 10);
          if (!Number.isNaN(pinNum)) void bridgeRef.current.pinMode(pinNum, normMode);
        }
      },
      digitalWrite: (pin: number | string, value: number | boolean) => {
        const key = normalizeArduinoPin(pin);
        digitalOutputsRef.current[key] = Boolean(value);
        syncHardwareOutputs();
        if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
          const pinNum = parseInt(key.replace(/^D/, ''), 10);
          if (!Number.isNaN(pinNum)) void bridgeRef.current.digitalWrite(pinNum, Boolean(value));
        }
      },
      analogWrite: (pin: number | string, value: number) => {
        const key = normalizeArduinoPin(pin);
        digitalOutputsRef.current[key] = Number(value) > 0;
        syncHardwareOutputs();
        if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
          const pinNum = parseInt(key.replace(/^D/, ''), 10);
          if (!Number.isNaN(pinNum)) void bridgeRef.current.analogWrite(pinNum, Number(value));
        }
      },
      digitalRead: (pin: number | string) => (digitalOutputsRef.current[normalizeArduinoPin(pin)] ? 1 : 0),
      analogRead: (pin: number | string) => {
        const key = normalizeArduinoPin(pin);
        if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
          const idx = parseInt(key.replace(/^A/, ''), 10);
          if (!Number.isNaN(idx) && idx >= 0 && idx <= 5) {
            void bridgeRef.current.analogRead(idx);
            const cached = bridgeRef.current.analogCache[`A${idx}`];
            if (cached !== undefined) return cached;
          }
        }
        const ctx = buildNetlist(partsRef.current, wiresRef.current, customPartsRef.current);
        const hw = evaluateHardwareState(ctx, digitalOutputsRef.current, false);
        if (hw.soilSensorPowered && hw.soilSensorPin === key) {
          return moistureToAnalog(soilMoistureRef.current);
        }
        return 0;
      },
      delay: async (ms: number) => {
        flushLogs();
        syncHardwareOutputs();
        await sleepCancelable(ms);
      },
      serialPrint: (text: string, newline: boolean) => {
        if (newline) {
          pendingLogs.push({
            time: nowTimeStr(),
            text: serialLineBufferRef.current + text,
          });
          serialLineBufferRef.current = '';
        } else {
          serialLineBufferRef.current += text;
        }
      },
      lcdClear: () => {
        lcdBufferRef.current = ['                ', '                '];
        lcdCursorRef.current = { col: 0, row: 0 };
      },
      lcdSetCursor: (col: number, row: number) => {
        lcdCursorRef.current = {
          col: Math.max(0, Math.min(15, col)),
          row: Math.max(0, Math.min(1, row)),
        };
      },
      lcdPrint: (text: string) => {
        const { col, row } = lcdCursorRef.current;
        const line = lcdBufferRef.current[row].padEnd(16, ' ');
        lcdBufferRef.current[row] = (line.slice(0, col) + text + line.slice(col + text.length)).slice(0, 16);
        lcdCursorRef.current.col = Math.min(16, col + text.length);
      },
    };

    try {
      const compiled = compileArduinoSketch(code, api);
      setSim((prev) => ({
        ...prev,
        isRunning: true,
        runtimeError: null,
        codeErrors: [],
        serialLogs: [],
      }));

      (async () => {
        try {
          await compiled.runSetup();
          flushLogs();
          syncHardwareOutputs();
          while (runIdRef.current === myRunId) {
            const loopStart = Date.now();
            await compiled.runLoop();
            flushLogs();
            syncHardwareOutputs();
            if (Date.now() - loopStart < 250) {
              await sleepCancelable(500);
            }
          }
        } catch (err) {
          if (err instanceof Error && err.message === '__STOPPED__') return;
          if (runIdRef.current !== myRunId) return;
          const diag = diagnoseRuntimeError(code, err);
          setSim((prev) => ({
            ...prev,
            runtimeError: `${diag.line}번 줄: ${diag.message}`,
            codeErrors: [diag],
            isRunning: false,
          }));
        }
      })();
    } catch (err) {
      if (err instanceof ArduinoSketchError) {
        const first = err.diagnostics[0];
        setSim((prev) => ({
          ...prev,
          runtimeError: first ? `${first.line}번 줄: ${first.message}` : err.message,
          codeErrors: err.diagnostics,
          isRunning: false,
        }));
      } else {
        setSim((prev) => ({
          ...prev,
          runtimeError: err instanceof Error ? err.message : '코드 실행 오류',
          isRunning: false,
        }));
      }
    }
  }, [code, stopSimulation, syncHardwareOutputs]);

  // History helpers
  const commitHistory = useCallback(() => {
    setPast((prev) => [
      ...prev.slice(-30),
      {
        parts: JSON.parse(JSON.stringify(partsRef.current)),
        wires: JSON.parse(JSON.stringify(wiresRef.current)),
      },
    ]);
    setFuture([]);
  }, []);

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFuture((f) => [
        { parts: JSON.parse(JSON.stringify(partsRef.current)), wires: JSON.parse(JSON.stringify(wiresRef.current)) },
        ...f.slice(0, 30),
      ]);
      setParts(last.parts);
      setWires(last.wires);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [
        ...p.slice(-30),
        { parts: JSON.parse(JSON.stringify(partsRef.current)), wires: JSON.parse(JSON.stringify(wiresRef.current)) },
      ]);
      setParts(next.parts);
      setWires(next.wires);
      return prev.slice(1);
    });
  }, []);

  // Commit current working state back into the active module object in memory
  const flushCurrentModuleIntoList = useCallback(
    (baseModules: CircuitModule[]): CircuitModule[] => {
      if (!activeModule) return baseModules;
      const updated: CircuitModule = {
        ...activeModule,
        parts: JSON.parse(JSON.stringify(partsRef.current)),
        wires: JSON.parse(JSON.stringify(wiresRef.current)),
        pinGuides: JSON.parse(JSON.stringify(pinGuidesRef.current)),
        customParts: JSON.parse(JSON.stringify(customPartsRef.current)),
        testCode: code,
        updatedAt: new Date().toISOString(),
      };
      return baseModules.map((m) => (m.id === updated.id ? updated : m));
    },
    [activeModule, code]
  );

  // Persist current module edits when switching steps inside Teacher Editor
  const switchModule = useCallback(
    (nextModuleId: string) => {
      if (!nextModuleId || nextModuleId === activeModule?.id) return;
      if (viewMode === 'teacher-editor' && activeModule) {
        setModules((prev) => flushCurrentModuleIntoList(prev));
      }
      loadedModuleIdRef.current = '';
      setEditingTemplateId(null);
      setActiveModuleId(nextModuleId);
    },
    [viewMode, activeModule, flushCurrentModuleIntoList]
  );

  // Canvas mutation handlers
  const handleMovePart = (partId: string, x: number, y: number) => {
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, x, y } : p)));
  };
  const handleMoveParts = (moves: Array<{ id: string; x: number; y: number }>) => {
    const map = new Map(moves.map((m) => [m.id, m]));
    setParts((prev) =>
      prev.map((p) => {
        const mv = map.get(p.id);
        return mv ? { ...p, x: mv.x, y: mv.y } : p;
      })
    );
  };
  const handleUpdatePart = (partId: string, patch: Partial<PlacedPart>) => {
    commitHistory();
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, ...patch } : p)));
  };
  const handleDeletePart = (partId: string) => {
    commitHistory();
    setParts((prev) => prev.filter((p) => p.id !== partId));
    setWires((prev) => prev.filter((w) => w.fromPartId !== partId && w.toPartId !== partId));
  };
  const handleAddWire = (wire: Omit<Wire, 'id'>) => {
    commitHistory();
    setWires((prev) => [...prev, { ...wire, id: generateId('w') }]);
  };
  const handleUpdateWire = (wireId: string, patch: Partial<Wire>, recordHistory = false) => {
    if (recordHistory) commitHistory();
    setWires((prev) => prev.map((w) => (w.id === wireId ? { ...w, ...patch } : w)));
  };
  const handleDeleteWire = (wireId: string) => {
    commitHistory();
    setWires((prev) => prev.filter((w) => w.id !== wireId));
  };
  const handleClearWires = () => {
    if (wires.length === 0) return;
    commitHistory();
    setWires([]);
  };

  const handleAddPart = (partType: string, options?: { resistanceOhms?: number }) => {
    const def = getPartDefinition(partType, customParts);
    if (!def) return;
    commitHistory();
    const spot = findOpenCanvasSpot(parts, def, customParts);
    const count = parts.filter((p) => p.type === partType).length;
    const newPart: PlacedPart = {
      id: `${partType}-${Date.now().toString(36).slice(-4)}`,
      type: partType,
      label: options?.resistanceOhms
        ? options.resistanceOhms >= 1000
          ? `저항 ${options.resistanceOhms / 1000}kΩ`
          : `저항 ${options.resistanceOhms}Ω`
        : count > 0
        ? `${def.name.split('(')[0].trim()} ${count + 1}`
        : def.name.split('(')[0].trim(),
      x: spot.x,
      y: spot.y,
      resistanceOhms: options?.resistanceOhms,
    };
    setParts((prev) => [...prev, newPart]);
  };

  const handleImportFzpz = (part: PartDefinition) => {
    setCustomParts((prev) => {
      if (prev.some((p) => p.type === part.type)) return prev;
      return [...prev, part];
    });
    showToast(`커스텀 부품 '${part.name}'이(가) 추가되었습니다.`, 'success');
  };

  // Toggle student Practice Mode (wire-only practice; OFF restores exact answer wires)
  const handleTogglePracticeMode = () => {
    if (!activeModule) return;
    if (isPracticeMode) {
      setIsPracticeMode(false);
      setWires(JSON.parse(JSON.stringify(activeModule.wires)));
      setParts(JSON.parse(JSON.stringify(activeModule.parts)));
      setPast([]);
      setFuture([]);
      showToast('원래 정답 회로로 복귀했습니다.', 'info', 2000);
    } else {
      setIsPracticeMode(true);
      setFocusedGuideId(null);
      setPast([]);
      setFuture([]);
      showToast('배선 연습 모드: 선을 빼거나 다시 꽂아 보세요!', 'info', 2500);
    }
  };

  const handleResetToAnswer = () => {
    if (!activeModule) return;
    commitHistory();
    setWires(JSON.parse(JSON.stringify(activeModule.wires)));
    showToast('정답 배선을 다시 채웠습니다.', 'success', 1800);
  };

  // Routing helpers
  const goToStudentView = (courseId?: string) => {
    stopSimulation();
    if (courseId) {
      setActiveCourseId(courseId);
      const c = courses.find((x) => x.id === courseId);
      if (c?.moduleIds[0]) {
        loadedModuleIdRef.current = '';
        setActiveModuleId(c.moduleIds[0]);
      }
      window.history.replaceState({}, '', `/?course=${encodeURIComponent(courseId)}`);
    } else {
      window.history.replaceState({}, '', '/');
    }
    setEditingTemplateId(null);
    setIsStudentPreviewInEditor(false);
    setViewMode('student');
  };

  const goToTeacherHome = () => {
    stopSimulation();
    if (viewMode === 'teacher-editor' && activeModule) {
      setModules((prev) => flushCurrentModuleIntoList(prev));
    }
    setEditingTemplateId(null);
    setIsStudentPreviewInEditor(false);
    window.history.replaceState({}, '', '/teacher');
    if (!teacherAuth) {
      setTeacherLoginOpen(true);
    } else {
      setViewMode('teacher-home');
    }
  };

  const handleTeacherLoggedIn = async (session: TeacherAuthSession) => {
    setTeacherAuth(session);
    const res = await fetchTeacherCatalog(session);
    if (res.refreshedSession) setTeacherAuth(res.refreshedSession);
    if (res.authExpired) {
      saveTeacherAuth(null);
      setTeacherAuth(null);
      setTeacherLoginOpen(true);
      showToast('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.', 'error', 4500);
      return;
    }
    if (res.source === 'supabase') {
      loadedModuleIdRef.current = '';
    }
    setCourses(res.courses);
    setModules(res.modules);
    setDataSource(res.source);
    window.history.replaceState({}, '', '/teacher');
    setViewMode('teacher-home');
    showToast(`강사 로그인 완료 (${res.source === 'supabase' ? 'Supabase DB' : '로컬 저장 모드'})`, 'success');
  };

  const handleLogout = () => {
    saveTeacherAuth(null);
    setTeacherAuth(null);
    goToStudentView();
    showToast('로그아웃되었습니다.', 'info');
  };

  // Teacher CRUD actions
  const handleCreateCourse = async (title: string, description: string) => {
    const courseId = slugifyCourseId(title);
    const firstMod = createEmptyModule(courseId, false, '1. 전원 연결');
    const newCourse: CircuitCourse = {
      id: courseId,
      title,
      description,
      moduleIds: [firstMod.id],
      isPublished: true,
      updatedAt: new Date().toISOString(),
    };
    setCourses((prev) => [newCourse, ...prev]);
    setModules((prev) => [...prev, firstMod]);
    setActiveCourseId(courseId);
    loadedModuleIdRef.current = '';
    setActiveModuleId(firstMod.id);
    setEditingTemplateId(null);
    setIsStudentPreviewInEditor(false);
    setViewMode('teacher-editor');
    const res = await saveCourseBundleToStore(teacherAuth, newCourse, [firstMod]);
    handleStoreResult(
      res,
      res.mode === 'supabase'
        ? `'${title}' 수업이 DB에 생성되었습니다.`
        : `'${title}' 수업이 생성되었습니다 (로컬 저장).`
    );
  };

  const handleEditCourse = (courseId: string) => {
    const c = courses.find((x) => x.id === courseId);
    if (!c) return;
    setActiveCourseId(courseId);
    setEditingTemplateId(null);
    loadedModuleIdRef.current = '';
    setActiveModuleId(c.moduleIds[0] || '');
    setIsStudentPreviewInEditor(false);
    setViewMode('teacher-editor');
  };

  const handleDuplicateCourse = async (courseId: string) => {
    const src = courses.find((c) => c.id === courseId);
    if (!src) return;
    const { course, modules: cloned } = cloneCourseWithModules(src, modules);
    setCourses((prev) => [course, ...prev]);
    setModules((prev) => [...prev, ...cloned]);
    const res = await saveCourseBundleToStore(teacherAuth, course, cloned);
    handleStoreResult(res, `'${course.title}' 수업을 복제했습니다.`);
  };

  const handleDeleteCourse = async (courseId: string) => {
    const prevCourses = courses;
    const prevModules = modules;
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    setModules((prev) => prev.filter((m) => m.courseId !== courseId));
    const res = await deleteCourseFromStore(teacherAuth, courseId);
    if (!handleStoreResult(res, '수업을 삭제했습니다.', 'info')) {
      setCourses(prevCourses);
      setModules(prevModules);
    }
  };

  const handleTogglePublishCourse = async (courseId: string) => {
    const current = courses.find((c) => c.id === courseId);
    if (!current) return;
    const updated: CircuitCourse = {
      ...current,
      isPublished: !current.isPublished,
      updatedAt: new Date().toISOString(),
    };
    setCourses((prev) => prev.map((c) => (c.id === courseId ? updated : c)));
    const res = await saveCourseToStore(teacherAuth, updated);
    if (
      !handleStoreResult(
        res,
        updated.isPublished
          ? '수업이 공개되었습니다.'
          : '수업이 작성 중(비공개)으로 바뀌었습니다.',
        'info'
      )
    ) {
      setCourses((prev) => prev.map((c) => (c.id === courseId ? current : c)));
    }
  };

  const handleCopyStudentLink = async (courseId: string) => {
    const url = `${window.location.origin}/?course=${encodeURIComponent(courseId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`학생 링크가 복사되었습니다: /?course=${courseId}`, 'success');
    } catch {
      window.prompt('아래 학생 링크를 복사하세요:', url);
    }
  };

  // Template library CRUD
  const handleCreateTemplate = async (title: string) => {
    const tpl = createEmptyModule(null, true, title);
    setModules((prev) => [...prev, tpl]);
    loadedModuleIdRef.current = '';
    setEditingTemplateId(tpl.id);
    setIsStudentPreviewInEditor(false);
    setViewMode('teacher-editor');
    const res = await saveModuleToStore(teacherAuth, tpl);
    handleStoreResult(res);
  };

  const handleEditTemplate = (templateId: string) => {
    loadedModuleIdRef.current = '';
    setEditingTemplateId(templateId);
    setIsStudentPreviewInEditor(false);
    setViewMode('teacher-editor');
  };

  const handleDeleteTemplate = async (templateId: string) => {
    const prevModules = modules;
    setModules((prev) => prev.filter((m) => m.id !== templateId));
    const res = await deleteModuleFromStore(teacherAuth, templateId);
    if (!handleStoreResult(res, '보관함 모듈을 삭제했습니다.', 'info')) {
      setModules(prevModules);
    }
  };

  // Save active course or template to DB
  const handleSaveEditorToDb = async () => {
    if (!activeModule) return;
    setIsSavingDb(true);
    try {
      const updatedMod: CircuitModule = {
        ...activeModule,
        parts: JSON.parse(JSON.stringify(partsRef.current)),
        wires: JSON.parse(JSON.stringify(wiresRef.current)),
        pinGuides: JSON.parse(JSON.stringify(pinGuidesRef.current)),
        customParts: JSON.parse(JSON.stringify(customPartsRef.current)),
        testCode: code,
        updatedAt: new Date().toISOString(),
      };
      const nextModules = modules.map((m) => (m.id === updatedMod.id ? updatedMod : m));
      setModules(nextModules);

      if (editingTemplateId) {
        const res = await saveModuleToStore(teacherAuth, updatedMod);
        if (
          !handleStoreResult(
            res,
            res.mode === 'supabase'
              ? '보관함 모듈이 Supabase DB에 저장되었습니다.'
              : '보관함 모듈이 저장되었습니다 (로컬).'
          )
        ) {
          return;
        }
      } else if (activeCourse) {
        const ownedMods = activeCourse.moduleIds
          .map((id) => nextModules.find((m) => m.id === id))
          .filter((m): m is CircuitModule => Boolean(m));
        const res = await saveCourseBundleToStore(teacherAuth, activeCourse, ownedMods);
        if (
          !handleStoreResult(
            res,
            res.mode === 'supabase'
              ? `'${activeCourse.title}' 수업과 모듈 ${ownedMods.length}개가 DB에 저장되었습니다.`
              : `'${activeCourse.title}' 변경 사항이 저장되었습니다 (로컬).`
          )
        ) {
          return;
        }
      }
      saveLocalStore(courses, nextModules);
    } finally {
      setIsSavingDb(false);
    }
  };

  // Teacher Editor Step Actions
  const handleAddBlankStep = () => {
    if (!activeCourse) return;
    const savedPrev = flushCurrentModuleIntoList(modules);
    const nextNum = activeCourse.moduleIds.length + 1;
    const newMod = createEmptyModule(activeCourse.id, false, `${nextNum}. 새 단계`);
    setModules([...savedPrev, newMod]);
    setCourses((prev) =>
      prev.map((c) =>
        c.id === activeCourse.id ? { ...c, moduleIds: [...c.moduleIds, newMod.id] } : c
      )
    );
    loadedModuleIdRef.current = '';
    setActiveModuleId(newMod.id);
    showToast(`${nextNum}단계가 추가되었습니다.`, 'success', 2000);
  };

  // Copy-on-Add from Shared Template Library!
  const handleImportTemplateIntoCourse = (template: CircuitModule) => {
    if (!activeCourse) return;
    const savedPrev = flushCurrentModuleIntoList(modules);
    const cloned = cloneModuleForCourse(template, activeCourse.id);
    const nextNum = activeCourse.moduleIds.length + 1;
    cloned.title = `${nextNum}. ${template.title}`;
    setModules([...savedPrev, cloned]);
    setCourses((prev) =>
      prev.map((c) =>
        c.id === activeCourse.id ? { ...c, moduleIds: [...c.moduleIds, cloned.id] } : c
      )
    );
    loadedModuleIdRef.current = '';
    setActiveModuleId(cloned.id);
    setShowLibraryPicker(false);
    showToast(
      `'${template.title}' 모듈을 독립 사본으로 불러왔습니다. 핀을 바꿔도 원본과 다른 수업은 안전합니다!`,
      'success',
      4000
    );
  };

  const handleDeleteCurrentStep = async (stepId: string) => {
    if (!activeCourse || activeCourse.moduleIds.length <= 1) {
      showToast('수업에는 최소 1개의 단계가 필요합니다.', 'warning');
      return;
    }
    const target = modules.find((m) => m.id === stepId);
    if (!window.confirm(`'${target?.title || '단계'}'를 이 수업에서 삭제할까요?`)) return;
    const prevCourses = courses;
    const prevModules = modules;
    const nextIds = activeCourse.moduleIds.filter((id) => id !== stepId);
    const updatedCourse: CircuitCourse = {
      ...activeCourse,
      moduleIds: nextIds,
      updatedAt: new Date().toISOString(),
    };
    setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? updatedCourse : c)));
    setModules((prev) => prev.filter((m) => m.id !== stepId));
    if (activeModule?.id === stepId) {
      loadedModuleIdRef.current = '';
      setActiveModuleId(nextIds[0] || '');
    }
    const delRes = await deleteModuleFromStore(teacherAuth, stepId);
    if (!handleStoreResult(delRes)) {
      setCourses(prevCourses);
      setModules(prevModules);
      return;
    }
    const activeAuth = delRes.refreshedSession || teacherAuth;
    const saveRes = await saveCourseToStore(activeAuth, updatedCourse);
    handleStoreResult(saveRes, `'${target?.title || '단계'}'를 삭제했습니다.`, 'info');
  };

  const handleReorderStep = (stepId: string, dir: -1 | 1) => {
    if (!activeCourse) return;
    const idx = activeCourse.moduleIds.indexOf(stepId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= activeCourse.moduleIds.length) return;
    const nextIds = [...activeCourse.moduleIds];
    [nextIds[idx], nextIds[swapIdx]] = [nextIds[swapIdx], nextIds[idx]];
    setCourses((prev) =>
      prev.map((c) => (c.id === activeCourse.id ? { ...c, moduleIds: nextIds } : c))
    );
  };

  // Teacher Quick Bar Actions (inside Canvas)
  const handleCopyPrevStepCircuit = () => {
    if (!activeCourse || activeModuleIndex <= 0) {
      showToast('복사할 이전 단계가 없습니다.', 'warning');
      return;
    }
    const prevMod = courseModules[activeModuleIndex - 1];
    if (!prevMod) return;
    commitHistory();
    setParts(JSON.parse(JSON.stringify(prevMod.parts)));
    setWires(JSON.parse(JSON.stringify(prevMod.wires)));
    setCustomParts(JSON.parse(JSON.stringify(prevMod.customParts || [])));
    showToast(`이전 단계('${prevMod.title}') 회로를 복사했습니다. 새 부품을 이어 붙이세요!`, 'success');
  };

  const handleAutoExtractPinGuides = () => {
    const prevMod = activeModuleIndex > 0 ? courseModules[activeModuleIndex - 1] : undefined;
    const extracted = extractPinGuidesFromCircuit(parts, wires, customParts, prevMod?.wires);
    setPinGuides(extracted);
    setFocusedGuideId(extracted[0]?.id || null);
    showToast(`연결선에서 핵심 핀 연결표 ${extracted.length}개 항목을 자동 생성했습니다.`, 'success');
  };

  const handleSaveCurrentToLibrary = async () => {
    if (!activeModule) return;
    const defaultName = activeModule.title.replace(/^\d+\.\s*/, '');
    const name = window.prompt('공용 모듈 보관함에 저장할 이름:', defaultName);
    if (!name || !name.trim()) return;
    const snapshot: CircuitModule = {
      ...activeModule,
      parts: JSON.parse(JSON.stringify(partsRef.current)),
      wires: JSON.parse(JSON.stringify(wiresRef.current)),
      pinGuides: JSON.parse(JSON.stringify(pinGuidesRef.current)),
      customParts: JSON.parse(JSON.stringify(customPartsRef.current)),
      testCode: code,
    };
    const tpl = cloneModuleAsTemplate(snapshot, name.trim());
    setModules((prev) => [...prev, tpl]);
    const res = await saveModuleToStore(teacherAuth, tpl);
    handleStoreResult(res, `'${tpl.title}' 모듈을 공용 보관함에 저장했습니다.`);
  };

  const handleAttachHex = (payload: { filename: string; content: string } | null) => {
    if (!activeModule) return;
    setModules((prev) =>
      prev.map((m) =>
        m.id === activeModule.id
          ? {
              ...m,
              hexFilename: payload?.filename || undefined,
              hexContent: payload?.content || undefined,
            }
          : m
      )
    );
    showToast(
      payload ? `보드용 '${payload.filename}' 첨부됨 · [DB 저장]을 눌러 확정하세요.` : '첨부된 .hex 파일을 제거했습니다.',
      'info'
    );
  };

  const handleUpdateCourseTitle = (title: string) => {
    if (!activeCourse) return;
    setCourses((prev) =>
      prev.map((c) => (c.id === activeCourse.id ? { ...c, title } : c))
    );
  };

  const handleUpdateModuleTitle = (title: string) => {
    if (!activeModule) return;
    setModules((prev) => prev.map((m) => (m.id === activeModule.id ? { ...m, title } : m)));
  };

  const handleSavePdfUrl = () => {
    if (!activeModule) return;
    const nextUrl = pdfInputDraft.trim();
    if (nextUrl && !isSafePdfUrl(nextUrl)) {
      showToast(
        '조립 가이드 PDF는 내부 경로(/guides/...) 또는 https:// 주소만 입력할 수 있습니다.',
        'error',
        4000
      );
      return;
    }
    setModules((prev) =>
      prev.map((m) =>
        m.id === activeModule.id ? { ...m, guidePdfUrl: nextUrl || undefined } : m
      )
    );
    setShowPdfEditor(false);
    showToast(nextUrl ? '조립 가이드 PDF가 연결되었습니다.' : '조립 가이드 PDF 연결을 해제했습니다.', 'success');
  };

  // JSON Backup / Restore
  const handleImportJson = (text: string) => {
    const parsed = parseCatalogJson(text);
    if (!parsed) {
      showToast('올바른 피코 클래스 백업 JSON 파일이 아닙니다.', 'error');
      return;
    }
    setCourses(parsed.courses);
    setModules(parsed.modules);
    saveLocalStore(parsed.courses, parsed.modules);
    showToast(`수업 ${parsed.courses.length}개, 모듈 ${parsed.modules.length}개를 불러왔습니다.`, 'success');
  };

  // Render Teacher Home Page
  if (viewMode === 'teacher-home' && teacherAuth) {
    return (
      <>
        <TeacherHomePage
          courses={courses}
          modules={modules}
          dataSource={dataSource}
          teacherLabel={teacherAuth.email}
          onCreateCourse={handleCreateCourse}
          onEditCourse={handleEditCourse}
          onDuplicateCourse={handleDuplicateCourse}
          onDeleteCourse={handleDeleteCourse}
          onTogglePublishCourse={handleTogglePublishCourse}
          onCopyStudentLink={handleCopyStudentLink}
          onCreateTemplate={handleCreateTemplate}
          onEditTemplate={handleEditTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onExportJson={() => exportCatalogJson(courses, modules)}
          onImportJson={handleImportJson}
          onGoToStudentView={() => goToStudentView()}
          onLogout={handleLogout}
        />
        {toast && <ToastBanner toast={toast} />}
      </>
    );
  }

  const templateList = modules.filter((m) => m.isTemplate);
  const currentGuidePdf = sanitizePdfUrl(activeModule?.guidePdfUrl) || '';
  const safePdfModalUrl = sanitizePdfUrl(pdfModalUrl);
  const moduleHex =
    activeModule?.hexFilename && activeModule?.hexContent
      ? {
          filename: activeModule.hexFilename,
          content: activeModule.hexContent,
          moduleTitle: activeModule.title,
        }
      : null;

  const teacherQuickBar = (
    <div className="px-3 py-1.5 bg-indigo-50/90 border-b border-indigo-200/70 flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
      <button
        type="button"
        onClick={handleCopyPrevStepCircuit}
        disabled={Boolean(editingTemplateId) || activeModuleIndex <= 0}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-200 text-slate-700 font-bold"
      >
        <Copy className="w-3.5 h-3.5" />
        이전 단계 회로 복사
      </button>
      <button
        type="button"
        onClick={handleAutoExtractPinGuides}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm"
      >
        <Sparkles className="w-3.5 h-3.5" />
        연결선 → 핀표 자동 생성
      </button>
      {!editingTemplateId && (
        <button
          type="button"
          onClick={handleSaveCurrentToLibrary}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 font-bold"
        >
          <Package className="w-3.5 h-3.5 text-amber-500" />
          보관함에 저장
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setPdfInputDraft(currentGuidePdf);
          setShowPdfEditor(true);
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 font-bold"
      >
        <FileText className="w-3.5 h-3.5 text-[#0284C7]" />
        조립 PDF{currentGuidePdf ? ' ✓' : ''}
      </button>
    </div>
  );

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#F0F9FF] text-[#0F172A]">
      {/* TOP BAR: Student (Sky Blue) vs Teacher Editor (Dark Navy) */}
      {viewMode === 'teacher-editor' && !isStudentPreviewInEditor ? (
        <header className="h-14 px-3 lg:px-4 bg-[#0F172A] text-white border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={goToTeacherHome}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              수업 목록
            </button>
            {editingTemplateId ? (
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-[#0F172A] text-[10px] font-extrabold shrink-0">
                  보관함 템플릿
                </span>
                <input
                  value={activeModule?.title || ''}
                  onChange={(e) => handleUpdateModuleTitle(e.target.value)}
                  className="bg-slate-800/80 border border-slate-700 focus:border-[#02A2EC] rounded-lg px-2.5 py-1 text-sm font-extrabold text-white focus:outline-none max-w-[220px]"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <input
                  value={activeCourse?.title || ''}
                  onChange={(e) => handleUpdateCourseTitle(e.target.value)}
                  title="수업 제목 수정"
                  className="bg-transparent hover:bg-slate-800/70 focus:bg-slate-800 border border-transparent focus:border-[#02A2EC] rounded-lg px-2 py-1 text-sm font-extrabold text-white focus:outline-none max-w-[220px] truncate"
                />
                <span className="hidden md:inline px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-bold shrink-0">
                  강사 편집 중
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!sim.isRunning ? (
              <button
                type="button"
                onClick={startSimulation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2DD48F] hover:bg-[#22C581] text-[#0F172A] font-extrabold text-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                동작 확인
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSimulation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-extrabold text-xs"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                정지
              </button>
            )}
            <button
              type="button"
              onClick={() => setHardwareModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold"
            >
              <Usb className="w-3.5 h-3.5" />
              보드 연결
            </button>
            <button
              type="button"
              onClick={() => setIsStudentPreviewInEditor(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">학생 미리보기</span>
            </button>
            {!editingTemplateId && activeCourse && (
              <button
                type="button"
                onClick={() => handleCopyStudentLink(activeCourse.id)}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold"
              >
                <Link2 className="w-3.5 h-3.5" />
                링크 복사
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveEditorToDb}
              disabled={isSavingDb}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] disabled:opacity-60 text-white font-extrabold text-xs shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              {isSavingDb ? '저장 중...' : 'DB 저장'}
            </button>
          </div>
        </header>
      ) : (
        <header className="min-h-14 py-1.5 px-3 lg:px-4 bg-[#0294DC] border-b border-[#0284C7] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 shrink-0 z-30 shadow-sm text-white">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {isStudentPreviewInEditor && (
              <button
                type="button"
                onClick={() => setIsStudentPreviewInEditor(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                편집으로 복귀
              </button>
            )}
            <div className="flex items-center gap-2 pr-2 border-r border-white/25 shrink-0">
              <PicoLogo className="w-8 h-8 shrink-0" />
              <div className="leading-tight hidden sm:block">
                <div className="text-sm font-extrabold">피코 클래스</div>
                {publishedCourses.length > 1 ? (
                  <select
                    value={activeCourse?.id || ''}
                    onChange={(e) => {
                      const nextCourse = publishedCourses.find((c) => c.id === e.target.value);
                      if (!nextCourse) return;
                      setActiveCourseId(nextCourse.id);
                      loadedModuleIdRef.current = '';
                      setActiveModuleId(nextCourse.moduleIds[0] || '');
                      window.history.replaceState({}, '', `/?course=${encodeURIComponent(nextCourse.id)}`);
                    }}
                    className="bg-transparent text-[11px] font-semibold text-sky-100 focus:outline-none cursor-pointer"
                  >
                    {publishedCourses.map((c) => (
                      <option key={c.id} value={c.id} className="text-slate-900">
                        {c.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] text-sky-100 truncate max-w-[140px]">
                    {activeCourse?.title || '스마트팜 키트'}
                  </div>
                )}
              </div>
            </div>

            {/* Free Forward/Backward Step Navigation (NO locks!) */}
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                disabled={activeModuleIndex <= 0}
                onClick={() => activeModuleIndex > 0 && switchModule(courseModules[activeModuleIndex - 1].id)}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 text-xs font-bold whitespace-nowrap"
              >
                ← 이전
              </button>
              <select
                value={activeModule?.id || ''}
                aria-label="단계 선택"
                onChange={(e) => switchModule(e.target.value)}
                className="max-w-[190px] sm:max-w-[250px] truncate bg-[#0369A1] hover:bg-[#075985] border border-white/30 text-white text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none cursor-pointer"
              >
                {courseModules.map((m) => (
                  <option key={m.id} value={m.id} className="bg-white text-slate-900">
                    {m.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={activeModuleIndex < 0 || activeModuleIndex >= courseModules.length - 1}
                onClick={() =>
                  activeModuleIndex >= 0 &&
                  activeModuleIndex < courseModules.length - 1 &&
                  switchModule(courseModules[activeModuleIndex + 1].id)
                }
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 text-xs font-bold whitespace-nowrap"
              >
                다음 →
              </button>
            </div>
          </div>

          {/* Right Student Controls */}
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {!sim.isRunning ? (
              <button
                type="button"
                onClick={startSimulation}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2DD48F] hover:bg-[#22C581] text-[#0F172A] font-extrabold text-xs shadow-sm whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                동작 확인
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSimulation}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-extrabold text-xs shadow-sm whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                정지
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowKeyPinLabels((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap ${
                showKeyPinLabels
                  ? 'bg-[#FBBF24] border-amber-300 text-[#0F172A] shadow-sm'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              {showKeyPinLabels ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">핵심 핀 크게: {showKeyPinLabels ? 'ON' : 'OFF'}</span>
              <span className="sm:hidden">핀 {showKeyPinLabels ? 'ON' : 'OFF'}</span>
            </button>

            {currentGuidePdf && (
              <button
                type="button"
                onClick={() => setPdfModalUrl(currentGuidePdf)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden md:inline">조립 가이드</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHardwareModalOpen(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
                bridgeStatus === 'connected-bridge'
                  ? 'bg-[#2DD48F] border-emerald-300 text-[#0F172A]'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <Usb className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {bridgeStatus === 'connected-bridge' ? '보드 연결됨' : '보드 연결'}
              </span>
            </button>

            {!isStudentPreviewInEditor && (
              <button
                type="button"
                onClick={goToTeacherHome}
                title="강사 페이지 (/teacher)"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/25 border border-white/15 text-sky-100"
              >
                <GraduationCap className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>
      )}

      {/* Teacher Editor Secondary Step Tab Bar */}
      {isEditorActive && !editingTemplateId && activeCourse && (
        <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5 flex-nowrap">
            {courseModules.map((m, idx) => {
              const isActive = m.id === activeModule?.id;
              return (
                <div
                  key={m.id}
                  className={`flex items-center rounded-xl border text-xs font-bold transition-colors shrink-0 ${
                    isActive
                      ? 'bg-[#02A2EC] border-[#0284C7] text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {isActive && editingModuleTitle ? (
                    <input
                      value={m.title}
                      onChange={(e) => handleUpdateModuleTitle(e.target.value)}
                      onBlur={() => setEditingModuleTitle(false)}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingModuleTitle(false)}
                      autoFocus
                      className="px-2.5 py-1 bg-white text-slate-900 rounded-lg m-0.5 text-xs font-bold w-40 focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => (isActive ? setEditingModuleTitle(true) : switchModule(m.id))}
                      title={isActive ? '클릭하여 단계 이름 수정' : m.title}
                      className="px-3 py-1.5 whitespace-nowrap"
                    >
                      {m.title}
                    </button>
                  )}
                  {isActive && (
                    <div className="flex items-center pr-1 gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorderStep(m.id, -1)}
                        title="왼쪽으로 이동"
                        className="p-0.5 rounded hover:bg-white/20 disabled:opacity-30"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === courseModules.length - 1}
                        onClick={() => handleReorderStep(m.id, 1)}
                        title="오른쪽으로 이동"
                        className="p-0.5 rounded hover:bg-white/20 disabled:opacity-30"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCurrentStep(m.id)}
                        title="이 단계 삭제"
                        className="p-0.5 rounded hover:bg-rose-500/80"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleAddBlankStep}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              새 단계
            </button>
            <button
              type="button"
              onClick={() => setShowLibraryPicker(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-xs font-bold whitespace-nowrap"
            >
              <Package className="w-3.5 h-3.5" />
              보관함에서 불러오기
            </button>
          </div>
        </div>
      )}

      {/* MAIN WORKSPACE */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Parts Sidebar: OPEN only in Teacher Editor mode */}
        {isEditorActive && !isPartsCollapsed && (
          <PartsSidebar
            availablePartTypes={[]}
            customParts={customParts}
            isTeacherMode={true}
            onAddPart={handleAddPart}
            onImportFzpz={handleImportFzpz}
            onToggleAvailablePart={() => {}}
            parts={parts}
            onToggleCollapse={() => setIsPartsCollapsed(true)}
          />
        )}

        {/* Center Interactive Fritzing Circuit Canvas */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <CircuitCanvas
            parts={parts}
            wires={wires}
            customParts={customParts}
            sim={sim}
            wireColor={wireColor}
            onWireColorChange={setWireColor}
            onMovePart={handleMovePart}
            onMoveParts={handleMoveParts}
            onUpdatePart={handleUpdatePart}
            onDeletePart={handleDeletePart}
            onAddWire={handleAddWire}
            onUpdateWire={handleUpdateWire}
            onDeleteWire={handleDeleteWire}
            onClearWires={handleClearWires}
            onCommitHistory={commitHistory}
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            isTeacherMode={isEditorActive}
            isPartsCollapsed={isEditorActive && isPartsCollapsed}
            onRequestExpandParts={isEditorActive ? () => setIsPartsCollapsed(false) : undefined}
            interactionMode={isEditorActive ? 'edit' : isPracticeMode ? 'practice' : 'view'}
            pinGuides={pinGuides}
            focusedGuideId={focusedGuideId}
            onFocusGuide={setFocusedGuideId}
            showKeyPinLabels={showKeyPinLabels}
            onTogglePracticeMode={!isEditorActive ? handleTogglePracticeMode : undefined}
            onResetToAnswer={!isEditorActive && isPracticeMode ? handleResetToAnswer : undefined}
            teacherQuickBar={isEditorActive ? teacherQuickBar : undefined}
            autoFitKey={loadedModuleKey}
          />
        </main>

        {/* Right 2-Section Panel (Hero Pin Guide + Verification Test Code) */}
        <SimpleRightPanel
          parts={parts}
          pinGuides={pinGuides}
          focusedGuideId={focusedGuideId}
          onFocusGuide={setFocusedGuideId}
          validation={validation}
          code={code}
          defaultTestCode={activeModule?.testCode || ''}
          onCodeChange={setCode}
          sim={sim}
          onSoilMoistureChange={(pct) => {
            soilMoistureRef.current = pct;
            setSim((prev) => ({
              ...prev,
              soilMoisturePercent: pct,
              soilAnalogRaw: moistureToAnalog(pct),
            }));
          }}
          onClearLogs={() => setSim((prev) => ({ ...prev, serialLogs: [], runtimeError: null }))}
          isEditorMode={isEditorActive}
          onUpdatePinGuides={isEditorActive ? setPinGuides : undefined}
          hexFilename={activeModule?.hexFilename}
          hexContent={activeModule?.hexContent}
          onAttachHex={isEditorActive ? handleAttachHex : undefined}
          onOpenBoardModal={() => setHardwareModalOpen(true)}
        />
      </div>

      {/* Hardware Bridge & DB .hex One-Click Upload Modal */}
      <HardwareBridgeModal
        isOpen={hardwareModalOpen}
        onClose={() => setHardwareModalOpen(false)}
        bridge={bridgeRef.current}
        status={bridgeStatus}
        statusMessage={bridgeMessage}
        syncWithWebCode={syncRealHardware}
        onToggleSyncWithWebCode={setSyncRealHardware}
        moduleHex={moduleHex}
      />

      {/* Teacher Login Modal */}
      <TeacherLoginModal
        isOpen={teacherLoginOpen}
        onClose={() => {
          setTeacherLoginOpen(false);
          if (!teacherAuth && isTeacherRoute()) {
            goToStudentView();
          }
        }}
        onLoggedIn={handleTeacherLoggedIn}
      />

      {/* Assembly Guide PDF Viewer Modal */}
      {safePdfModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPdfModalUrl(null)}
        >
          <div
            className="w-full max-w-5xl h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <div className="flex items-center gap-2 font-extrabold text-sm text-[#0F172A]">
                <FileText className="w-4 h-4 text-[#0284C7]" />
                실물 조립 가이드 (PDF)
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={safePdfModalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  새 탭으로 열기
                </a>
                <button
                  type="button"
                  onClick={() => setPdfModalUrl(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={safePdfModalUrl}
              title="조립 가이드 PDF"
              referrerPolicy="no-referrer"
              className="flex-1 w-full bg-slate-100 border-0"
            />
          </div>
        </div>
      )}

      {/* Library Template Picker Modal (Copy-on-Add!) */}
      {showLibraryPicker && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLibraryPicker(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-500" />
                  공용 모듈 보관함에서 불러오기
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  불러온 모듈은 <strong>이 수업 전용 독립 사본</strong>으로 복제되어, 핀을 바꿔도 다른 수업에 영향을 주지 않습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibraryPicker(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {templateList.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  보관함에 저장된 모듈이 없습니다.
                </div>
              ) : (
                templateList.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleImportTemplateIntoCourse(tpl)}
                    className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-[#02A2EC] hover:bg-[#F0F9FF] text-left flex items-center justify-between gap-3 transition-all"
                  >
                    <div>
                      <div className="text-sm font-extrabold text-[#0F172A]">{tpl.title}</div>
                      <div className="text-xs text-slate-500">
                        {tpl.subtitle || '설명 없음'} · 부품 {tpl.parts.length}개 · 선 {tpl.wires.length}개
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-[#02A2EC] text-white text-xs font-bold shrink-0">
                      복제 추가
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assembly PDF URL Editor Modal (Teacher) */}
      {showPdfEditor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowPdfEditor(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-extrabold text-[#0F172A]">조립 가이드 PDF 연결</h3>
            <input
              value={pdfInputDraft}
              onChange={(e) => setPdfInputDraft(e.target.value)}
              placeholder="/guides/smartfarm_assembly_guide.pdf 또는 https://..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#02A2EC] text-xs font-mono focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPdfInputDraft('/guides/smartfarm_assembly_guide.pdf')}
                className="text-[11px] font-bold text-[#0284C7] hover:underline"
              >
                스마트팜 기본 PDF 채우기
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPdfEditor(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold text-slate-700"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleSavePdfUrl}
                  className="px-3.5 py-1.5 rounded-lg bg-[#02A2EC] text-white text-xs font-bold"
                >
                  적용
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <ToastBanner toast={toast} />}
    </div>
  );
}

const ToastBanner: React.FC<{
  toast: { message: string; kind: 'success' | 'warning' | 'error' | 'info' };
}> = ({ toast }) => {
  const Icon =
    toast.kind === 'success'
      ? CheckCircle2
      : toast.kind === 'warning' || toast.kind === 'error'
      ? AlertTriangle
      : Info;
  const style =
    toast.kind === 'success'
      ? 'bg-emerald-600 text-white'
      : toast.kind === 'warning'
      ? 'bg-amber-500 text-[#0F172A]'
      : toast.kind === 'error'
      ? 'bg-rose-600 text-white'
      : 'bg-slate-900 text-white';
  return (
    <div
      className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-bold max-w-[90vw] ${style}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{toast.message}</span>
    </div>
  );
};

export default App;
