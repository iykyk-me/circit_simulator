import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  GraduationCap,
  BookOpen,
  PanelRightClose,
  PanelRightOpen,
  ArrowRight,
  Radio,
  Wrench,
  Usb,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { DEFAULT_LESSONS } from './data/lessons';
import { ClassSchedule, CropProfile, CropResearch, Lesson, PartDefinition, PlacedPart, ProjectReflection, SimulationState, StepRecord, Wire } from './types/circuit';
import { CROP_PRESETS } from './data/crops';
import { getPartDefinition, LED_PART_TYPES } from './parts/catalog';
import {
  buildNetlist,
  evaluateHardwareState,
  extractConnectionRulesFromCircuit,
  validateCircuit,
} from './engine/netlist';
import { analyzeCodeVsCircuit } from './engine/codeCircuitMatcher';
import {
  ArduinoSketchError,
  compileArduinoSketch,
  diagnoseRuntimeError,
  normalizeArduinoPin,
} from './engine/arduinoRuntime';
import {
  applyProjectCommentHeader,
  composeCumulativeCodeDetailed,
  evaluateStepRecord,
  isSaveTargetLesson,
  summarizeCodeDiff,
} from './engine/codeComposer';
import {
  buildProjectSummaryFromData,
  EMPTY_PROJECT_REFLECTION,
  formatProjectReflectionText,
  isProjectLesson,
} from './engine/projectReflection';
import { PartsSidebar } from './components/PartsSidebar';
import { CircuitCanvas, WIRE_COLORS } from './components/CircuitCanvas';
import { RightPanel } from './components/RightPanel';
import { ClassroomModal, ClassroomSession } from './components/ClassroomModal';
import { LessonStudioModal, StudioSectionTab } from './components/LessonStudioModal';
import { LandingPage } from './components/LandingPage';
import { StudentLandingPage } from './components/StudentLandingPage';
import { TeacherLoginModal } from './components/TeacherLoginModal';
import { HardwareBridgeModal } from './components/HardwareBridgeModal';
import { ProjectCompleteModal } from './components/ProjectCompleteModal';
import { PicoLogo } from './components/PicoLogo';
import { BridgeStatus, PicoSerialBridge } from './engine/webSerialBridge';
import {
  ClassroomRealtimeChannel,
  fetchTeacherWorkspace,
  getSavedTeacherAuth,
  saveTeacherAuth,
  saveTeacherWorkspace,
  StudentLiveStatus,
  StudentSubmissionRecord,
  submitStudentRecord,
  TeacherAuthSession,
  TeacherStatePayload,
} from './engine/supabaseClassroom';

const STUDENT_STATE_STORAGE_PREFIX = 'pico_student_state_v1:';
const ACTIVE_STUDENT_SESSION_KEY = 'pico_active_student_session_v1';
const STUDENT_STATE_TTL_MS = 24 * 60 * 60 * 1000;
const STUDENT_OFFLINE_THRESHOLD_MS = 28000;

const EMPTY_CROP_RESEARCH: CropResearch = {
  cropName: '',
  cropSource: '',
  moistureMin: '',
  moistureMax: '',
};

interface ActiveStudentSessionMeta {
  roomCode: string;
  studentId: string;
  studentName: string;
  joinedAt: number;
}

interface SavedStudentSessionState {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
  stepStarterCode: string;
  stepRecords: Record<string, StepRecord>;
  stashedStepCodeByLesson?: Record<string, string>;
  quizAnswers?: Record<string, number>;
  cropResearch?: CropResearch;
  projectReflection?: ProjectReflection;
  savedLessonIds?: string[];
  simRuns?: number;
  updatedAt: number;
}

function getPartBox(part: PlacedPart, customParts: PartDefinition[]): { x: number; y: number; w: number; h: number } {
  const def = getPartDefinition(part.type, customParts);
  const rawW = def?.width ?? 60;
  const rawH = def?.height ?? 60;
  // FC-28 soil-moisture renders the YL-69 fork probe visually to the right (left: 74, width: 58, height: 158)
  const baseW = part.type === 'soil-moisture' ? Math.max(rawW, 134) : rawW;
  const baseH = part.type === 'soil-moisture' ? Math.max(rawH, 162) : rawH;
  const scale = part.scale ?? 1;
  const rot = (((part.rotation ?? 0) % 360) + 360) % 360;
  const w = (rot === 90 || rot === 270 ? baseH : baseW) * scale;
  const h = (rot === 90 || rot === 270 ? baseW : baseH) * scale;
  const cx = part.x + baseW / 2;
  const cy = part.y + baseH / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  pad = 14
): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function findOpenCanvasSpot(
  existingParts: PlacedPart[],
  newDef: PartDefinition,
  customParts: PartDefinition[]
): { x: number; y: number } {
  const existingBoxes = existingParts.map((p) => getPartBox(p, customParts));
  const candidateZones: Array<{ xMin: number; xMax: number; yMin: number; yMax: number; stepX: number; stepY: number }> = [
    // Right of Uno/breadboard (visible inside 1280x800 default viewport)
    { xMin: 385, xMax: 640, yMin: 40, yMax: 490, stepX: 36, stepY: 36 },
    // Below breadboard fallback
    { xMin: 24, xMax: 640, yMin: 530, yMax: 690, stepX: 44, stepY: 44 },
  ];

  for (const zone of candidateZones) {
    for (let y = zone.yMin; y <= zone.yMax; y += zone.stepY) {
      for (let x = zone.xMin; x <= zone.xMax; x += zone.stepX) {
        const cand = getPartBox({ id: '_cand', type: newDef.type, label: '', x, y }, customParts);
        if (!existingBoxes.some((b) => boxesOverlap(cand, b, 12))) {
          return { x, y };
        }
      }
    }
  }
  return { x: 400 + (existingParts.length % 5) * 28, y: 535 + (existingParts.length % 3) * 32 };
}

function buildWorkSignature(
  parts: PlacedPart[],
  wires: Wire[],
  code: string,
  quizAnswers: Record<string, number>,
  cropResearch?: CropResearch,
  projectReflection?: ProjectReflection
): string {
  const partSig = parts
    .map((p) => `${p.id}:${p.type}`)
    .sort()
    .join(',');
  const wireSig = wires
    .map((w) => `${w.fromPartId}.${w.fromPinId}-${w.toPartId}.${w.toPinId}`)
    .sort()
    .join(',');
  const quizSig = Object.keys(quizAnswers)
    .sort()
    .map((k) => `${k}:${quizAnswers[k]}`)
    .join(',');
  const researchSig = cropResearch
    ? `${cropResearch.cropName}|${cropResearch.cropSource}|${cropResearch.moistureMin}|${cropResearch.moistureMax}`
    : '';
  const reflectionSig = projectReflection
    ? `${projectReflection.learned}|${projectReflection.difficulty}|${projectReflection.furtherStudy}`
    : '';
  return `${partSig}|${wireSig}|${quizSig}|${researchSig}|${reflectionSig}|${code}`;
}

function saveActiveStudentSessionMeta(meta: ActiveStudentSessionMeta | null) {
  try {
    if (meta) {
      sessionStorage.setItem(ACTIVE_STUDENT_SESSION_KEY, JSON.stringify(meta));
    } else {
      sessionStorage.removeItem(ACTIVE_STUDENT_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function loadActiveStudentSessionMeta(): ActiveStudentSessionMeta | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveStudentSessionMeta;
    if (parsed?.roomCode && parsed?.studentId) {
      return {
        roomCode: parsed.roomCode,
        studentId: parsed.studentId,
        studentName: parsed.studentName || '',
        joinedAt: parsed.joinedAt || Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getStudentStateKey(roomCode: string, studentId: string): string {
  return `${STUDENT_STATE_STORAGE_PREFIX}${roomCode}:${studentId}`;
}

function pruneExpiredStudentStates(forceRemoveOldest = false) {
  try {
    const now = Date.now();
    const entries: Array<{ key: string; updatedAt: number }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(STUDENT_STATE_STORAGE_PREFIX)) continue;
      let updatedAt = 0;
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || '') as Partial<SavedStudentSessionState>;
        updatedAt = typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : 0;
      } catch {
        updatedAt = 0;
      }
      if (!updatedAt || now - updatedAt > STUDENT_STATE_TTL_MS) {
        localStorage.removeItem(key);
        i--;
      } else {
        entries.push({ key, updatedAt });
      }
    }
    if (forceRemoveOldest && entries.length > 0) {
      entries.sort((a, b) => a.updatedAt - b.updatedAt);
      const removeCount = Math.max(1, Math.ceil(entries.length / 2));
      for (let i = 0; i < removeCount; i++) {
        localStorage.removeItem(entries[i].key);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function loadSavedStudentState(roomCode: string, studentId: string): SavedStudentSessionState | null {
  try {
    pruneExpiredStudentStates();
    const raw = localStorage.getItem(getStudentStateKey(roomCode, studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStudentSessionState;
    if (!parsed?.lessonId) return null;
    if (parsed.updatedAt && Date.now() - parsed.updatedAt > STUDENT_STATE_TTL_MS) {
      localStorage.removeItem(getStudentStateKey(roomCode, studentId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistStudentState(
  roomCode: string,
  studentId: string,
  state: SavedStudentSessionState
) {
  const key = getStudentStateKey(roomCode, studentId);
  const serialized = JSON.stringify(state);
  try {
    localStorage.setItem(key, serialized);
  } catch {
    pruneExpiredStudentStates(true);
    try {
      localStorage.setItem(key, serialized);
    } catch {
      // ignore storage quota errors
    }
  }
}

function moistureToAnalog(percent: number): number {
  // Typical YL-69 soil moisture sensor: dry = ~950, wet = ~250
  return Math.round(950 - (percent / 100) * 700);
}

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function encodeSharePayload(payload: {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
}): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSharePayload(encoded: string): {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
} | null {
  try {
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (parsed && Array.isArray(parsed.parts) && Array.isArray(parsed.wires)) {
      return parsed;
    }
  } catch {
    // ignore invalid hash
  }
  return null;
}

const LESSONS_STORAGE_KEY = 'smartfarm_lessons_3session_v14';
const SCHEDULES_STORAGE_KEY = 'smartfarm_schedules_3session_v3';

const DEFAULT_SCHEDULES: ClassSchedule[] = [
  {
    id: 'sched-sample-1',
    schoolName: '스마트팜 3차시 체험 (전체)',
    classGroup: '3차시 · 모듈 02~07',
    date: new Date().toISOString().slice(0, 10),
    roomCode: '4821',
    memo: '아두이노 시작 → LED(기본/미션1/미션2) → 수분센서 → 부저/경보 → 워터펌프 → 개인 프로젝트',
    lessonIds: [
      'mod02-arduino-start',
      'mod03-1-red-led',
      'mod03-2-green-led',
      'mod03-3-yellow-led',
      'mod04-soil-sensor',
      'mod05-1-buzzer-sound',
      'mod05-2-dry-alert',
      'mod06-water-pump',
      'mod07-my-crop-project',
    ],
  },
  {
    id: 'sched-sample-2',
    schoolName: '스마트팜 1차시 기초 (예시)',
    classGroup: '1차시 · 모듈 02~03',
    date: new Date().toISOString().slice(0, 10),
    roomCode: '7392',
    memo: '아두이노 시작하기 + 빨간 LED + 미션 1(노랑) + 미션 2(파랑)',
    lessonIds: [
      'mod02-arduino-start',
      'mod03-1-red-led',
      'mod03-2-green-led',
      'mod03-3-yellow-led',
    ],
  },
];

function migrateDefaultLessons(loaded: Lesson[]): Lesson[] {
  return loaded.map((l) => {
    const def = DEFAULT_LESSONS.find((d) => d.id === l.id);
    if (!def) return l;

    // Backfill default theoryMedia items missing by id
    let mergedTheoryMedia = l.theoryMedia;
    if (def.theoryMedia && def.theoryMedia.length > 0) {
      const existing = l.theoryMedia || [];
      const existingIds = new Set(existing.map((m) => m.id));
      const missing = def.theoryMedia.filter((m) => !existingIds.has(m.id));
      if (missing.length > 0) {
        mergedTheoryMedia = [...existing, ...missing.map((m) => ({ ...m }))];
      }
    }

    if ((def.answerVersion ?? 0) > (l.answerVersion ?? 0)) {
      return {
        ...l,
        title: def.title,
        subtitle: def.subtitle,
        description: def.description,
        rubricCriteria: def.rubricCriteria
          ? def.rubricCriteria.map((r) => ({ ...r }))
          : l.rubricCriteria,
        quiz: def.quiz
          ? def.quiz.map((q) => ({ ...q, options: [...q.options] }))
          : l.quiz,
        availablePartTypes: [...def.availablePartTypes],
        initialParts: def.initialParts.map((p) => ({ ...p })),
        initialWires: undefined,
        answerVersion: def.answerVersion,
        answerParts: def.answerParts ? def.answerParts.map((p) => ({ ...p })) : undefined,
        answerWires: def.answerWires.map((w) => ({ ...w })),
        rules: def.rules.map((r) => ({ ...r })),
        exampleCode: def.exampleCode,
        theory: def.theory
          ? def.theory.map((s) => ({
              ...s,
              links: s.links ? s.links.map((lk) => ({ ...lk })) : undefined,
            }))
          : l.theory,
        theoryMedia: mergedTheoryMedia,
      };
    }
    // Backfill default theory links if a cached/cloud section predates the links field
    let mergedTheory = l.theory;
    if (def.theory && l.theory) {
      let changed = false;
      const nextTheory = l.theory.map((sec) => {
        if (sec.links && sec.links.length > 0) return sec;
        const defSec = def.theory?.find((ds) => ds.id === sec.id);
        if (defSec?.links && defSec.links.length > 0) {
          changed = true;
          return { ...sec, links: defSec.links.map((lk) => ({ ...lk })) };
        }
        return sec;
      });
      if (changed) mergedTheory = nextTheory;
    }
    return {
      ...l,
      initialWires: undefined,
      theory: mergedTheory,
      theoryMedia: mergedTheoryMedia,
    };
  });
}

export default function App() {
  const [lessons, setLessons] = useState<Lesson[]>(() => {
    try {
      const saved = localStorage.getItem(LESSONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Lesson[];
        const isLegacyOnly =
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every((l) => typeof l.id === 'string' && l.id.startsWith('step'));
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].id && !isLegacyOnly) {
          return migrateDefaultLessons(parsed);
        }
      }
    } catch {
      // fallback to default
    }
    return DEFAULT_LESSONS;
  });

  const [schedules, setSchedules] = useState<ClassSchedule[]>(() => {
    try {
      const saved = localStorage.getItem(SCHEDULES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ClassSchedule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return DEFAULT_SCHEDULES;
  });

  const [activeScheduleId, setActiveScheduleId] = useState<string | null>(null);
  const activeSchedule = useMemo(
    () => schedules.find((s) => s.id === activeScheduleId) || null,
    [schedules, activeScheduleId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(LESSONS_STORAGE_KEY, JSON.stringify(lessons));
    } catch {
      // ignore
    }
  }, [lessons]);

  useEffect(() => {
    try {
      localStorage.setItem(SCHEDULES_STORAGE_KEY, JSON.stringify(schedules));
    } catch {
      // ignore
    }
  }, [schedules]);

  const activeFlowLessons = useMemo(() => {
    if (activeSchedule && activeSchedule.lessonIds.length > 0) {
      const ordered = activeSchedule.lessonIds
        .map((id) => lessons.find((l) => l.id === id))
        .filter((l): l is Lesson => Boolean(l));
      if (ordered.length > 0) return ordered;
    }
    const filtered = lessons.filter((l) => l.enabledInFlow !== false);
    return filtered.length > 0 ? filtered : lessons;
  }, [lessons, activeSchedule]);

  const [currentLessonId, setCurrentLessonId] = useState<string>(DEFAULT_LESSONS[0].id);
  const currentLesson = useMemo(
    () => lessons.find((l) => l.id === currentLessonId) || activeFlowLessons[0] || lessons[0],
    [lessons, activeFlowLessons, currentLessonId]
  );

  const initialRoomFromUrl = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room')?.trim() || '';
  }, []);

  const [viewMode, setViewMode] = useState<'student-landing' | 'teacher-landing' | 'workspace'>(() => {
    if (window.location.hash.startsWith('#share=')) return 'workspace';
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (
      path.startsWith('/teacher') ||
      window.location.hash === '#teacher' ||
      params.get('role') === 'teacher'
    ) {
      return 'teacher-landing';
    }
    return 'student-landing';
  });

  const navigateTo = (mode: 'student-landing' | 'teacher-landing' | 'workspace') => {
    setViewMode(mode);
    try {
      if (mode === 'teacher-landing' && !window.location.pathname.startsWith('/teacher')) {
        window.history.pushState({}, '', '/teacher');
      } else if (mode === 'student-landing' && window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
    } catch {
      // ignore history errors in sandboxed iframes
    }
  };
  const [teacherAuth, setTeacherAuth] = useState<TeacherAuthSession | null>(() =>
    getSavedTeacherAuth()
  );
  const [teacherLoginOpen, setTeacherLoginOpen] = useState<boolean>(false);
  const [pendingOpenStudioAfterLogin, setPendingOpenStudioAfterLogin] = useState<boolean>(false);
  const [isTeacherMode, setIsTeacherMode] = useState<boolean>(false);
  const [canvasEditSession, setCanvasEditSession] = useState<{
    lessonId: string;
    mode: 'initial' | 'answer';
    returnToView: 'teacher-landing' | 'workspace';
  } | null>(null);
  const [studioReturnContext, setStudioReturnContext] = useState<{
    mode?: 'schedules' | 'library';
    sectionTab?: StudioSectionTab;
    editingLessonId?: string;
    statusBanner?: string | null;
  } | null>(null);
  const cloudLoadedRef = useRef<boolean>(false);

  // Load instructor's cloud lessons & school schedules upon Supabase login
  useEffect(() => {
    if (!teacherAuth || teacherAuth.mode !== 'supabase') {
      cloudLoadedRef.current = false;
      return;
    }
    let cancelled = false;
    fetchTeacherWorkspace(teacherAuth).then((res) => {
      if (cancelled) return;
      if (res.lessons) {
        // Ensure mod03-3-yellow-led exists if cloud workspace predates mission 1/2 split,
        // never auto-wire default lessons, and migrate built-in answer circuits via answerVersion.
        const cloudLessons = migrateDefaultLessons(res.lessons);
        const hasMission2 = cloudLessons.some((l) => l.id === 'mod03-3-yellow-led');
        const mission1Idx = cloudLessons.findIndex((l) => l.id === 'mod03-2-green-led');
        const defaultMission2 = DEFAULT_LESSONS.find((d) => d.id === 'mod03-3-yellow-led');
        if (!hasMission2 && mission1Idx >= 0 && defaultMission2) {
          cloudLessons.splice(mission1Idx + 1, 0, defaultMission2);
        }
        setLessons(cloudLessons);
      }
      if (res.schedules) {
        const syncedSchedules = res.schedules.map((s) => {
          if (
            s.lessonIds.includes('mod03-2-green-led') &&
            !s.lessonIds.includes('mod03-3-yellow-led')
          ) {
            const idx = s.lessonIds.indexOf('mod03-2-green-led');
            const nextIds = [...s.lessonIds];
            nextIds.splice(idx + 1, 0, 'mod03-3-yellow-led');
            return { ...s, lessonIds: nextIds };
          }
          return s;
        });
        setSchedules(syncedSchedules);
      }
      cloudLoadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [teacherAuth]);

  // Auto-save instructor's lessons & school schedules to Supabase Cloud DB (debounced 1s)
  useEffect(() => {
    if (!teacherAuth || teacherAuth.mode !== 'supabase' || !cloudLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      saveTeacherWorkspace(teacherAuth, lessons, schedules);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [teacherAuth, lessons, schedules]);
  const [showRightPanel, setShowRightPanel] = useState<boolean>(true);
  const [showPartsSidebar, setShowPartsSidebar] = useState<boolean>(true);
  const [classroomModalOpen, setClassroomModalOpen] = useState<boolean>(false);
  const [hardwareModalOpen, setHardwareModalOpen] = useState<boolean>(false);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('disconnected');
  const [bridgeMessage, setBridgeMessage] = useState<string>('');
  const [syncRealHardware, setSyncRealHardware] = useState<boolean>(true);
  const showFloatingToastRef = useRef<
    (message: string, kind?: 'success' | 'warning' | 'error' | 'info', durationMs?: number) => void
  >(() => {});
  const bridgeRef = useRef<PicoSerialBridge | null>(null);
  if (!bridgeRef.current) {
    bridgeRef.current = new PicoSerialBridge(
      (st, msg) => {
        setBridgeStatus(st);
        if (msg !== undefined) setBridgeMessage(msg);
      },
      () => {
        stopSimulationRef.current();
        showFloatingToastRef.current(
          '⚠️ 아두이노 보드 연결이 끊어졌습니다. USB 케이블을 확인해 주세요.',
          'warning',
          5000
        );
      }
    );
  }
  const syncRealHardwareRef = useRef(syncRealHardware);
  syncRealHardwareRef.current = syncRealHardware;
  const [lessonStudioOpen, setLessonStudioOpen] = useState<boolean>(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [cropProfile, setCropProfile] = useState<CropProfile>(CROP_PRESETS[0]);
  const [cropGrowth, setCropGrowth] = useState<number>(20);
  const [autoEvaporate, setAutoEvaporate] = useState<boolean>(false);
  const [classroomSession, setClassroomSession] = useState<ClassroomSession>({
    role: 'none',
    roomCode: '',
    studentId: '',
    studentName: '',
    isConnected: false,
  });
  const [isDemoPreview, setIsDemoPreview] = useState<boolean>(false);
  const [isDemoLive, setIsDemoLive] = useState<boolean>(true);
  const [teacherDemoLive, setTeacherDemoLive] = useState<boolean>(false);
  const [liveStudents, setLiveStudents] = useState<Record<string, StudentLiveStatus>>({});
  const [headerNowTick, setHeaderNowTick] = useState<number>(Date.now());
  const [autoSaveNotice, setAutoSaveNotice] = useState<string | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const [floatingToast, setFloatingToast] = useState<{
    message: string;
    kind: 'success' | 'warning' | 'error' | 'info';
  } | null>(null);
  const floatingToastTimerRef = useRef<number | null>(null);
  const [isSavingProject, setIsSavingProject] = useState<boolean>(false);
  const [savedLessonIds, setSavedLessonIds] = useState<string[]>([]);
  const [savedWorkSignatureByLesson, setSavedWorkSignatureByLesson] = useState<Record<string, string>>({});
  const [lastSavedAt, setLastSavedAt] = useState<number | undefined>(undefined);
  const [cropResearch, setCropResearch] = useState<CropResearch>(EMPTY_CROP_RESEARCH);
  const [projectReflection, setProjectReflection] = useState<ProjectReflection>(EMPTY_PROJECT_REFLECTION);
  const [projectCompleteModalOpen, setProjectCompleteModalOpen] = useState(false);
  const [inspectingStudent, setInspectingStudent] = useState<{
    record: StudentSubmissionRecord;
    teacherBackup: {
      lessonId: string;
      parts: PlacedPart[];
      wires: Wire[];
      code: string;
      stepStarterCode: string;
    };
  } | null>(null);
  const channelRef = useRef<ClassroomRealtimeChannel | null>(null);
  const joinHandshakeCancelRef = useRef<(() => void) | null>(null);
  const simRunsRef = useRef<number>(0);
  const [customParts, setCustomParts] = useState<PartDefinition[]>([]);
  const [parts, setParts] = useState<PlacedPart[]>(currentLesson.initialParts);
  const [wires, setWires] = useState<Wire[]>(() =>
    (currentLesson.initialWires || []).map((w) => ({ ...w }))
  );
  const [history, setHistory] = useState<{
    past: Array<{ parts: PlacedPart[]; wires: Wire[] }>;
    future: Array<{ parts: PlacedPart[]; wires: Wire[] }>;
  }>({ past: [], future: [] });
  const [code, setCode] = useState<string>(currentLesson.exampleCode);
  const [stepStarterCode, setStepStarterCode] = useState<string>(currentLesson.exampleCode);
  const [stepRecords, setStepRecords] = useState<Record<string, StepRecord>>({});
  const [stashedStepCodeByLesson, setStashedStepCodeByLesson] = useState<Record<string, string>>({});
  const [uncarriedCodeLessonId, setUncarriedCodeLessonId] = useState<string | null>(null);
  const [wireColor, setWireColor] = useState<string>(WIRE_COLORS[0].hex);

  const handleCodeChange = useCallback((nextCode: string) => {
    setCode(nextCode);
    setSim((prev) =>
      prev.codeErrors?.length || prev.runtimeError
        ? { ...prev, codeErrors: [], runtimeError: null }
        : prev
    );
  }, []);

  // Simulation state
  const [sim, setSim] = useState<SimulationState>({
    isRunning: false,
    soilMoisturePercent: 25, // Start dry so pump immediately activates when student runs code!
    soilAnalogRaw: moistureToAnalog(25),
    temperatureC: 24,
    airHumidityPercent: 52,
    digitalOutputs: {},
    pinModes: {},
    relayActive: false,
    pumpRunning: false,
    ledOn: false,
    ledStates: {},
    buzzerOn: false,
    lcdLines: ['                ', '                '],
    serialLogs: [],
    runtimeError: null,
    codeErrors: [],
  });

  // Refs for interval & WebSocket callback access
  const partsRef = useRef(parts);
  partsRef.current = parts;
  const wiresRef = useRef(wires);
  wiresRef.current = wires;
  const customPartsRef = useRef(customParts);
  customPartsRef.current = customParts;
  const soilMoistureRef = useRef(sim.soilMoisturePercent);
  soilMoistureRef.current = sim.soilMoisturePercent;
  const codeRef = useRef(code);
  codeRef.current = code;
  const stepStarterCodeRef = useRef(stepStarterCode);
  stepStarterCodeRef.current = stepStarterCode;
  const stepRecordsRef = useRef(stepRecords);
  stepRecordsRef.current = stepRecords;
  const stashedStepCodeByLessonRef = useRef(stashedStepCodeByLesson);
  stashedStepCodeByLessonRef.current = stashedStepCodeByLesson;
  const currentLessonIdRef = useRef(currentLessonId);
  currentLessonIdRef.current = currentLessonId;
  const teacherBroadcastLessonIdRef = useRef<string>(currentLessonId);
  const currentLessonRef = useRef(currentLesson);
  currentLessonRef.current = currentLesson;
  const lessonsRef = useRef(lessons);
  lessonsRef.current = lessons;
  const classroomSessionRef = useRef(classroomSession);
  classroomSessionRef.current = classroomSession;
  const isDemoLiveRef = useRef(isDemoLive);
  isDemoLiveRef.current = isDemoLive;
  const simRunningRef = useRef(sim.isRunning);
  simRunningRef.current = sim.isRunning;
  const cropProfileRef = useRef(cropProfile);
  cropProfileRef.current = cropProfile;
  const cropGrowthRef = useRef(cropGrowth);
  cropGrowthRef.current = cropGrowth;
  const quizAnswersRef = useRef(quizAnswers);
  quizAnswersRef.current = quizAnswers;
  const cropResearchRef = useRef(cropResearch);
  cropResearchRef.current = cropResearch;
  const projectReflectionRef = useRef(projectReflection);
  projectReflectionRef.current = projectReflection;
  const savedLessonIdsRef = useRef(savedLessonIds);
  savedLessonIdsRef.current = savedLessonIds;
  const savedWorkSignatureByLessonRef = useRef(savedWorkSignatureByLesson);
  savedWorkSignatureByLessonRef.current = savedWorkSignatureByLesson;
  const lastSavedAtRef = useRef(lastSavedAt);
  lastSavedAtRef.current = lastSavedAt;
  const inspectingStudentRef = useRef(inspectingStudent);
  inspectingStudentRef.current = inspectingStudent;
  const stopSimulationRef = useRef<(options?: { clearLogs?: boolean }) => void>(() => {});
  const transitionToLessonRef = useRef<
    (
      targetLessonId: string,
      trigger: 'self' | 'teacher' | 'sync',
      allowBackward?: boolean,
      options?: { saveBeforeSync?: boolean }
    ) => void
  >(() => {});
  const saveSnapshotRef = useRef<
    (triggerLabel: '본인이동' | '강사전환' | '일괄수집' | '본인완료', lessonOverride?: Lesson) => Promise<boolean>
  >(async () => false);

  const digitalOutputsRef = useRef<Record<string, boolean>>({});
  const pinModesRef = useRef<Record<string, 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'>>({});
  const lcdCursorRef = useRef<{ col: number; row: number }>({ col: 0, row: 0 });
  const lcdBufferRef = useRef<[string, string]>(['                ', '                ']);
  const serialLineBufferRef = useRef<string>('');
  const runIdRef = useRef<number>(0);

  const visibleFlowLessons = useMemo(() => {
    if (isDemoPreview && !teacherAuth) {
      const demo = lessons.filter((l) => l.id === 'mod03-1-red-led');
      return demo.length > 0 ? demo : lessons.slice(0, 1);
    }
    return isTeacherMode ? lessons : activeFlowLessons;
  }, [isDemoPreview, teacherAuth, isTeacherMode, lessons, activeFlowLessons]);

  const currentLessonIndex = useMemo(
    () => visibleFlowLessons.findIndex((l) => l.id === currentLesson.id),
    [visibleFlowLessons, currentLesson.id]
  );
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex < visibleFlowLessons.length - 1
      ? visibleFlowLessons[currentLessonIndex + 1]
      : null;

  // On first load, check for #share=... URL hash
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#share=')) {
      const decoded = decodeSharePayload(hash.slice('#share='.length));
      if (decoded) {
        if (decoded.lessonId && lessons.some((l) => l.id === decoded.lessonId)) {
          setCurrentLessonId(decoded.lessonId);
        }
        setParts(decoded.parts);
        setWires(decoded.wires);
        if (typeof decoded.code === 'string') setCode(decoded.code);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showFloatingToast = useCallback(
    (message: string, kind: 'success' | 'warning' | 'error' | 'info' = 'info', durationMs = 3600) => {
      setFloatingToast({ message, kind });
      if (floatingToastTimerRef.current !== null) {
        window.clearTimeout(floatingToastTimerRef.current);
      }
      floatingToastTimerRef.current = window.setTimeout(() => {
        setFloatingToast(null);
      }, durationMs);
    },
    []
  );
  showFloatingToastRef.current = showFloatingToast;

  const showAutoSaveToast = useCallback((msg: string) => {
    setAutoSaveNotice(msg);
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      setAutoSaveNotice(null);
    }, 3200);
  }, []);

  const disconnectChannel = useCallback(() => {
    if (joinHandshakeCancelRef.current) {
      joinHandshakeCancelRef.current();
      joinHandshakeCancelRef.current = null;
    }
    if (channelRef.current) {
      channelRef.current.disconnect();
      channelRef.current = null;
    }
  }, []);

  const computeQuizMetrics = useCallback((lesson: Lesson, answers: Record<string, number>) => {
    const quizList = lesson.quiz || [];
    const quizTotal = quizList.length;
    const quizCorrect = quizList.filter((q) => answers[q.id] === q.answerIndex).length;
    const quizScore = quizTotal > 0 ? Math.round((quizCorrect / quizTotal) * 100) : 0;
    return { quizCorrect, quizTotal, quizScore };
  }, []);

  const emitStudentStatus = useCallback(
    (eventType: 'join' | 'update' | 'leave') => {
      const sess = classroomSessionRef.current;
      if (sess.role !== 'student' || !channelRef.current) return;
      const lesson = currentLessonRef.current;
      const val = validateCircuit(
        partsRef.current,
        wiresRef.current,
        lesson.rules,
        customPartsRef.current
      );
      const diff = summarizeCodeDiff(stepStarterCodeRef.current, codeRef.current);
      const qm = computeQuizMetrics(lesson, quizAnswersRef.current);
      channelRef.current.broadcastStudentStatus({
        studentId: sess.studentId,
        studentName: sess.studentName,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        score: val.score,
        passedRules: val.passedRules,
        totalRules: val.totalRules,
        hasShortCircuit: val.hasShortCircuit,
        codeModified: diff.changedCount > 0,
        codeChangedLines: diff.changedCount,
        isRunning: simRunningRef.current,
        quizCorrect: qm.quizCorrect,
        quizTotal: qm.quizTotal,
        quizScore: qm.quizScore,
        savedLessonIds: savedLessonIdsRef.current,
        lastSavedAt: lastSavedAtRef.current,
        eventType,
        updatedAt: Date.now(),
      });
    },
    [computeQuizMetrics]
  );

  // Persist student's latest workspace in localStorage so closing the tab and rejoining keeps wiring, code & quiz
  useEffect(() => {
    if (classroomSession.role !== 'student' || !classroomSession.roomCode || !classroomSession.studentId) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistStudentState(classroomSession.roomCode, classroomSession.studentId, {
        lessonId: currentLessonId,
        parts,
        wires,
        code,
        stepStarterCode,
        stepRecords,
        stashedStepCodeByLesson,
        quizAnswers,
        cropResearch,
        projectReflection,
        savedLessonIds,
        simRuns: simRunsRef.current,
        updatedAt: Date.now(),
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    classroomSession.role,
    classroomSession.roomCode,
    classroomSession.studentId,
    currentLessonId,
    parts,
    wires,
    code,
    stepStarterCode,
    stepRecords,
    stashedStepCodeByLesson,
    quizAnswers,
    cropResearch,
    projectReflection,
    savedLessonIds,
  ]);

  // Synchronous flush on refresh/unload so recent edits aren't lost in the 350ms debounce window
  useEffect(() => {
    if (classroomSession.role !== 'student') return;
    const flushState = () => {
      const sess = classroomSessionRef.current;
      if (sess.role !== 'student' || !sess.roomCode || !sess.studentId) return;
      persistStudentState(sess.roomCode, sess.studentId, {
        lessonId: currentLessonIdRef.current,
        parts: partsRef.current,
        wires: wiresRef.current,
        code: codeRef.current,
        stepStarterCode: stepStarterCodeRef.current,
        stepRecords: stepRecordsRef.current,
        stashedStepCodeByLesson: stashedStepCodeByLessonRef.current,
        quizAnswers: quizAnswersRef.current,
        cropResearch: cropResearchRef.current,
        projectReflection: projectReflectionRef.current,
        savedLessonIds: savedLessonIdsRef.current,
        simRuns: simRunsRef.current,
        updatedAt: Date.now(),
      });
    };
    window.addEventListener('beforeunload', flushState);
    return () => window.removeEventListener('beforeunload', flushState);
  }, [classroomSession.role]);

  // Periodically tick header clock for teacher so disconnected students drop out of online count
  useEffect(() => {
    if (classroomSession.role !== 'teacher') return;
    setHeaderNowTick(Date.now());
    const iv = window.setInterval(() => setHeaderNowTick(Date.now()), 5000);
    return () => window.clearInterval(iv);
  }, [classroomSession.role]);

  // Periodically send live student status updates to the teacher dashboard
  useEffect(() => {
    if (classroomSession.role !== 'student' || !classroomSession.isConnected) return;
    const timer = window.setTimeout(() => {
      emitStudentStatus('update');
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    classroomSession.role,
    classroomSession.isConnected,
    currentLessonId,
    parts,
    wires,
    code,
    sim.isRunning,
    quizAnswers,
    savedLessonIds,
    emitStudentStatus,
  ]);

  // Heartbeat status ping so teacher dashboard stays accurate even while student reads theory
  useEffect(() => {
    if (classroomSession.role !== 'student' || !classroomSession.isConnected) return;
    const iv = window.setInterval(() => emitStudentStatus('update'), 10000);
    const onBeforeUnload = () => emitStudentStatus('leave');
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [classroomSession.role, classroomSession.isConnected, emitStudentStatus]);

  // Broadcast teacher's lesson change whenever teacher moves while demo broadcast is ON
  const broadcastTeacherLessonChange = useCallback((lessonId: string) => {
    if (classroomSessionRef.current.role !== 'teacher') return;
    if (!isDemoLiveRef.current) return;
    if (inspectingStudentRef.current) return;
    channelRef.current?.broadcastTeacherState({
      lessonId,
      isDemoLive: true,
      reason: 'lesson_change',
      updatedAt: Date.now(),
    });
  }, []);

  const handleToggleDemoLive = useCallback((nextLive: boolean) => {
    setIsDemoLive(nextLive);
    isDemoLiveRef.current = nextLive;
    if (classroomSessionRef.current.role === 'teacher') {
      channelRef.current?.broadcastTeacherState({
        lessonId: teacherBroadcastLessonIdRef.current || currentLessonIdRef.current,
        isDemoLive: nextLive,
        reason: 'demo_toggle',
        updatedAt: Date.now(),
      });
    }
  }, []);

  const handleCollectStudentRecords = useCallback(() => {
    if (classroomSessionRef.current.role !== 'teacher') return;
    channelRef.current?.broadcastCollectRequest({
      requestedAt: Date.now(),
      onlySaveTargets: true,
    });
  }, []);

  const handleStartTeacherRoom = (roomCode: string) => {
    disconnectChannel();
    setIsTeacherMode(true);
    setIsDemoLive(true);
    isDemoLiveRef.current = true;
    teacherBroadcastLessonIdRef.current = currentLessonIdRef.current;
    setLiveStudents({});
    let wasTeacherConnected = false;
    let hasSentInitialRoomOpen = false;
    const ch = new ClassroomRealtimeChannel(
      roomCode,
      {
        onStudentStatus: (status) => {
          setLiveStudents((prev) => {
            if (status.eventType === 'leave') {
              const next = { ...prev };
              if (next[status.studentId]) {
                next[status.studentId] = { ...status, eventType: 'leave' };
              }
              return next;
            }
            return { ...prev, [status.studentId]: status };
          });
          // Late joiner or rejoining student: reply targeting only that student with teacher's active lesson
          if (status.eventType === 'join') {
            ch.broadcastTeacherState({
              lessonId: teacherBroadcastLessonIdRef.current || currentLessonIdRef.current,
              isDemoLive: isDemoLiveRef.current,
              reason: 'sync_reply',
              targetStudentId: status.studentId,
              updatedAt: Date.now(),
            });
          }
        },
        onReconnect: () => {
          ch.broadcastTeacherState({
            lessonId: teacherBroadcastLessonIdRef.current || currentLessonIdRef.current,
            isDemoLive: isDemoLiveRef.current,
            reason: 'teacher_reconnect',
            updatedAt: Date.now(),
          });
          showFloatingToast('교실 연결이 복구되었습니다.', 'success', 3000);
        },
      },
      (connected) => {
        setClassroomSession((prev) => ({ ...prev, isConnected: connected }));
        if (connected) {
          wasTeacherConnected = true;
          if (!hasSentInitialRoomOpen) {
            hasSentInitialRoomOpen = true;
            ch.broadcastTeacherState({
              lessonId: teacherBroadcastLessonIdRef.current || currentLessonIdRef.current,
              isDemoLive: isDemoLiveRef.current,
              reason: 'room_open',
              updatedAt: Date.now(),
            });
          }
        } else if (wasTeacherConnected) {
          wasTeacherConnected = false;
          showFloatingToast(
            '인터넷 연결이 끊겼습니다. 자동으로 다시 연결하는 중입니다...',
            'warning',
            4500
          );
        }
      }
    );
    channelRef.current = ch;
    setClassroomSession({
      role: 'teacher',
      roomCode,
      studentId: '',
      studentName: '선생님',
      isConnected: false,
    });
    ch.connect();
  };

  const handleJoinStudentRoom = useCallback(
    async (
      roomCode: string,
      studentId: string,
      studentName = ''
    ): Promise<{ ok: boolean; error?: string }> => {
      disconnectChannel();
      setIsTeacherMode(false);
      setClassroomModalOpen(false);
      setTeacherDemoLive(false);

      // Restore previous session work if student left/refreshed and came back
      const saved = loadSavedStudentState(roomCode, studentId);
      const restoredLessonId =
        saved && lessonsRef.current.some((l) => l.id === saved.lessonId)
          ? saved.lessonId
          : currentLessonIdRef.current;
      const restoredParts =
        saved && Array.isArray(saved.parts) && saved.parts.length > 0
          ? saved.parts
          : partsRef.current;
      const restoredWires =
        saved && Array.isArray(saved.wires) ? saved.wires : wiresRef.current;
      const restoredCode =
        saved && typeof saved.code === 'string' ? saved.code : codeRef.current;
      const restoredStarter =
        saved && typeof saved.stepStarterCode === 'string'
          ? saved.stepStarterCode
          : stepStarterCodeRef.current;
      const restoredQuiz =
        saved && saved.quizAnswers && typeof saved.quizAnswers === 'object'
          ? saved.quizAnswers
          : quizAnswersRef.current;

      return await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        let settled = false;
        const retryTimers: number[] = [];
        let timeoutId: number | null = null;

        const clearTimers = () => {
          retryTimers.forEach((id) => window.clearTimeout(id));
          retryTimers.length = 0;
          if (timeoutId !== null) {
            window.clearTimeout(timeoutId);
            timeoutId = null;
          }
        };

        const cancelHandshake = () => {
          if (settled) return;
          settled = true;
          clearTimers();
          resolve({ ok: false, error: '__CANCELLED__' });
        };
        joinHandshakeCancelRef.current = cancelHandshake;

        const applyRestoredState = () => {
          if (saved) {
            const restoredLessonObj = lessonsRef.current.find((l) => l.id === saved.lessonId);
            if (restoredLessonObj) {
              setCurrentLessonId(saved.lessonId);
              currentLessonIdRef.current = saved.lessonId;
              currentLessonRef.current = restoredLessonObj;
            }
            if (Array.isArray(saved.parts) && saved.parts.length > 0) {
              setParts(saved.parts);
              partsRef.current = saved.parts;
            }
            if (Array.isArray(saved.wires)) {
              setWires(saved.wires);
              wiresRef.current = saved.wires;
            }
            if (typeof saved.code === 'string') {
              setCode(saved.code);
              codeRef.current = saved.code;
            }
            if (typeof saved.stepStarterCode === 'string') {
              setStepStarterCode(saved.stepStarterCode);
              stepStarterCodeRef.current = saved.stepStarterCode;
            }
            if (saved.stepRecords && typeof saved.stepRecords === 'object') {
              setStepRecords(saved.stepRecords);
              stepRecordsRef.current = saved.stepRecords;
            }
            if (saved.stashedStepCodeByLesson && typeof saved.stashedStepCodeByLesson === 'object') {
              setStashedStepCodeByLesson(saved.stashedStepCodeByLesson);
              stashedStepCodeByLessonRef.current = saved.stashedStepCodeByLesson;
            }
            if (saved.quizAnswers && typeof saved.quizAnswers === 'object') {
              setQuizAnswers(saved.quizAnswers);
              quizAnswersRef.current = saved.quizAnswers;
            }
            if (saved.cropResearch && typeof saved.cropResearch === 'object') {
              setCropResearch(saved.cropResearch);
              cropResearchRef.current = saved.cropResearch;
            } else {
              setCropResearch(EMPTY_CROP_RESEARCH);
              cropResearchRef.current = EMPTY_CROP_RESEARCH;
            }
            if (saved.projectReflection && typeof saved.projectReflection === 'object') {
              setProjectReflection(saved.projectReflection);
              projectReflectionRef.current = saved.projectReflection;
            } else {
              setProjectReflection(EMPTY_PROJECT_REFLECTION);
              projectReflectionRef.current = EMPTY_PROJECT_REFLECTION;
            }
            if (Array.isArray(saved.savedLessonIds)) {
              setSavedLessonIds(saved.savedLessonIds);
              savedLessonIdsRef.current = saved.savedLessonIds;
            }
            if (typeof saved.simRuns === 'number') {
              simRunsRef.current = saved.simRuns;
            }
          }
        };

        const sendJoinPing = () => {
          const lesson =
            lessonsRef.current.find((l) => l.id === restoredLessonId) ||
            currentLessonRef.current;
          const val = validateCircuit(
            restoredParts,
            restoredWires,
            lesson.rules,
            customPartsRef.current
          );
          const diff = summarizeCodeDiff(restoredStarter, restoredCode);
          const qm = computeQuizMetrics(lesson, restoredQuiz);
          ch.broadcastStudentStatus({
            studentId,
            studentName,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            score: val.score,
            passedRules: val.passedRules,
            totalRules: val.totalRules,
            hasShortCircuit: val.hasShortCircuit,
            codeModified: diff.changedCount > 0,
            codeChangedLines: diff.changedCount,
            isRunning: simRunningRef.current,
            quizCorrect: qm.quizCorrect,
            quizTotal: qm.quizTotal,
            quizScore: qm.quizScore,
            savedLessonIds: savedLessonIdsRef.current,
            lastSavedAt: lastSavedAtRef.current,
            eventType: 'join',
            updatedAt: Date.now(),
          });
        };

        const isBehindTeacherLesson = (targetLessonId: string): boolean => {
          const all = lessonsRef.current;
          const currIdx = all.findIndex((l) => l.id === currentLessonIdRef.current);
          const nextIdx = all.findIndex((l) => l.id === targetLessonId);
          if (nextIdx === -1) return false;
          if (currIdx === -1) return true;
          return nextIdx > currIdx;
        };

        let wasStudentConnected = false;
        const ch = new ClassroomRealtimeChannel(
          roomCode,
          {
            onTeacherState: (payload: TeacherStatePayload) => {
              // First valid response from active teacher room confirms room exists
              if (!settled) {
                if (
                  payload.reason === 'sync_reply' &&
                  payload.targetStudentId &&
                  payload.targetStudentId !== studentId
                ) {
                  return;
                }
                settled = true;
                wasStudentConnected = true;
                clearTimers();
                joinHandshakeCancelRef.current = null;
                applyRestoredState();
                setTeacherDemoLive(payload.isDemoLive);

                const nextSession: ClassroomSession = {
                  role: 'student',
                  roomCode,
                  studentId,
                  studentName,
                  isConnected: true,
                };
                classroomSessionRef.current = nextSession;
                setClassroomSession(nextSession);
                saveActiveStudentSessionMeta({
                  roomCode,
                  studentId,
                  studentName,
                  joinedAt: Date.now(),
                });

                if (
                  payload.lessonId &&
                  isBehindTeacherLesson(payload.lessonId) &&
                  (payload.reason === 'sync_reply' ||
                    payload.reason === 'room_open' ||
                    payload.reason === 'teacher_reconnect' ||
                    (payload.reason === 'lesson_change' && payload.isDemoLive))
                ) {
                  const trigger = payload.reason === 'lesson_change' ? 'teacher' : 'sync';
                  transitionToLessonRef.current(payload.lessonId, trigger, false, {
                    saveBeforeSync: Boolean(saved),
                  });
                }

                resolve({ ok: true });
                return;
              }

              // Existing students ignore sync_reply triggered by another student's join/F5
              if (payload.reason === 'sync_reply') {
                return;
              }

              // Teacher reconnect must NEVER move already-connected students; only sync status banner & ping dashboard
              if (payload.reason === 'teacher_reconnect') {
                setTeacherDemoLive(payload.isDemoLive);
                emitStudentStatus('update');
                return;
              }

              setTeacherDemoLive(payload.isDemoLive);
              const shouldMove =
                Boolean(payload.lessonId) &&
                isBehindTeacherLesson(payload.lessonId) &&
                payload.isDemoLive &&
                (payload.reason === 'room_open' || payload.reason === 'lesson_change');

              if (shouldMove) {
                transitionToLessonRef.current(payload.lessonId, 'teacher');
              }
            },
            onCollectRequest: (req) => {
              const lesson = currentLessonRef.current;
              if (!req.onlySaveTargets || isSaveTargetLesson(lesson)) {
                void saveSnapshotRef.current('일괄수집', lesson);
              }
            },
            onReconnect: () => {
              if (!settled) return;
              emitStudentStatus('update');
              showFloatingToast('교실 연결이 복구되었습니다.', 'success', 3000);
            },
          },
          (connected) => {
            if (settled) {
              setClassroomSession((prev) => ({ ...prev, isConnected: connected }));
              if (connected) {
                wasStudentConnected = true;
              } else if (wasStudentConnected) {
                wasStudentConnected = false;
                showFloatingToast(
                  '인터넷 연결이 끊겼습니다. 자동으로 다시 연결하는 중입니다...',
                  'warning',
                  4500
                );
              }
            }
            if (connected && !settled) {
              sendJoinPing();
              retryTimers.push(window.setTimeout(() => !settled && sendJoinPing(), 900));
              retryTimers.push(window.setTimeout(() => !settled && sendJoinPing(), 1800));
            }
          }
        );

        channelRef.current = ch;
        ch.connect();

        timeoutId = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          clearTimers();
          joinHandshakeCancelRef.current = null;
          if (channelRef.current === ch) {
            channelRef.current = null;
          }
          ch.disconnect();
          resolve({
            ok: false,
            error: '없는 수업 코드입니다. 선생님께 수업 코드를 확인한 뒤 다시 입력해 주세요.',
          });
        }, 2800);
      });
    },
    [computeQuizMetrics, disconnectChannel, emitStudentStatus, showFloatingToast]
  );

  // Auto-rejoin active student session on F5 refresh (tab-scoped sessionStorage, StrictMode-safe)
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#share=')) return;
    if (
      window.location.pathname === '/teacher' ||
      hash === '#teacher' ||
      new URLSearchParams(window.location.search).get('role') === 'teacher'
    ) {
      return;
    }
    const meta = loadActiveStudentSessionMeta();
    if (!meta) return;

    let cancelled = false;
    void handleJoinStudentRoom(meta.roomCode, meta.studentId, meta.studentName).then((res) => {
      if (cancelled || res.error === '__CANCELLED__') return;
      if (res.ok) {
        navigateTo('workspace');
        showFloatingToast(`교실 ${meta.roomCode}에 다시 연결되었습니다.`, 'info', 2600);
      } else {
        saveActiveStudentSessionMeta(null);
        showFloatingToast('이전 수업 교실이 종료되어 입장 화면으로 돌아왔습니다.', 'warning', 4000);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLeaveRoom = () => {
    if (classroomSessionRef.current.role === 'student') {
      emitStudentStatus('leave');
      saveActiveStudentSessionMeta(null);
    }
    disconnectChannel();
    setLiveStudents({});
    setInspectingStudent(null);
    setSavedLessonIds([]);
    setSavedWorkSignatureByLesson({});
    savedWorkSignatureByLessonRef.current = {};
    setStashedStepCodeByLesson({});
    stashedStepCodeByLessonRef.current = {};
    setUncarriedCodeLessonId(null);
    setCropResearch(EMPTY_CROP_RESEARCH);
    cropResearchRef.current = EMPTY_CROP_RESEARCH;
    setProjectReflection(EMPTY_PROJECT_REFLECTION);
    projectReflectionRef.current = EMPTY_PROJECT_REFLECTION;
    setProjectCompleteModalOpen(false);
    setLastSavedAt(undefined);
    setIsDemoLive(true);
    setTeacherDemoLive(false);
    setClassroomSession({
      role: 'none',
      roomCode: '',
      studentId: '',
      studentName: '',
      isConnected: false,
    });
  };

  // Auto-evaporation & crop growth loop when simulation or evaporation test is active
  useEffect(() => {
    if (!sim.isRunning && !autoEvaporate) return;
    const timer = window.setInterval(() => {
      if (autoEvaporate && !sim.pumpRunning) {
        const nextM = Math.max(0, soilMoistureRef.current - 2);
        soilMoistureRef.current = nextM;
        setSim((prev) => ({
          ...prev,
          soilMoisturePercent: nextM,
          soilAnalogRaw: moistureToAnalog(nextM),
        }));
      }

      // Update plant growth based on whether current soil moisture is inside the crop's optimal range
      const curr = soilMoistureRef.current;
      const inRange = curr >= cropProfile.soilMoistureMin && curr <= cropProfile.soilMoistureMax;
      setCropGrowth((g) => (inRange ? Math.min(100, g + 5) : Math.max(0, g - 2)));
    }, 1200);
    return () => window.clearInterval(timer);
  }, [sim.isRunning, sim.pumpRunning, autoEvaporate, cropProfile.soilMoistureMin, cropProfile.soilMoistureMax]);

  const saveStudentStepSnapshot = useCallback(
    async (
      triggerLabel: '본인이동' | '강사전환' | '일괄수집' | '본인완료',
      lessonOverride?: Lesson
    ): Promise<boolean> => {
      const sess = classroomSessionRef.current;
      if (sess.role !== 'student') return false;

      const isManualComplete = triggerLabel === '본인완료';
      if (isManualComplete) setIsSavingProject(true);

      try {
        const targetLesson = lessonOverride || currentLessonRef.current;
        const isProject = isProjectLesson(targetLesson);
        const currentCode = codeRef.current;
        const starter = stepStarterCodeRef.current;
        const currentParts = partsRef.current;
        const currentWires = wiresRef.current;
        const val = validateCircuit(
          currentParts,
          currentWires,
          targetLesson.rules,
          customPartsRef.current
        );
        const diff = summarizeCodeDiff(starter, currentCode);

        const quizList = targetLesson.quiz || [];
        const quizTotal = quizList.length;
        const quizCorrect = quizList.filter((q) => quizAnswersRef.current[q.id] === q.answerIndex).length;
        const quizScore = quizTotal > 0 ? Math.round((quizCorrect / quizTotal) * 100) : 100;
        const combinedAvg =
          quizTotal > 0 ? Math.round((val.score + quizScore) / 2) : val.score;
        const rubricLevel: '상' | '중' | '하' =
          !val.hasShortCircuit && combinedAvg >= 85
            ? '상'
            : combinedAvg >= 50
            ? '중'
            : '하';

        const shortLabel = (title: string) => {
          const m = title.match(/모듈\s*[\d-]+/);
          return m ? m[0] : title.slice(0, 12);
        };
        const progressedLabels = Object.values(stepRecordsRef.current)
          .filter((r) => r.status === 'completed' || r.status === 'partial')
          .sort((a, b) => a.recordedAt - b.recordedAt)
          .map((r) => shortLabel(r.lessonTitle));
        const currShort = shortLabel(targetLesson.title);
        if (!progressedLabels.includes(currShort)) {
          progressedLabels.push(currShort);
        }

        const projectSummary = isProject
          ? buildProjectSummaryFromData(
              targetLesson.id,
              targetLesson.title,
              cropResearchRef.current,
              currentCode
            )
          : null;

        const codeChangeDesc =
          diff.changedCount > 0
            ? `코드변경 ${diff.changedCount}줄 (${diff.summary})`
            : '코드 변경 없음';

        const summaryParts = [
          `[${triggerLabel}]`,
          progressedLabels.length > 0 ? `수행 단계: ${progressedLabels.join(' → ')}.` : null,
          `[${targetLesson.title}] 회로 완성도 ${val.score}%(${val.passedRules}/${val.totalRules})${val.hasShortCircuit ? ' [합선]' : ''}`,
          codeChangeDesc,
          quizTotal > 0 ? `퀴즈 ${quizCorrect}/${quizTotal}(${quizScore}%)` : null,
          projectSummary,
          `시뮬레이션 ${simRunsRef.current}회, 수준 '${rubricLevel}'.`,
        ].filter(Boolean);

        const diffNote = `[${triggerLabel}] ${diff.summary}`;
        const reflectionText = isProject
          ? formatProjectReflectionText(projectReflectionRef.current)
          : diffNote;

        const res = await submitStudentRecord({
          room_code: sess.roomCode || 'DEFAULT',
          student_id: sess.studentId || '00000',
          student_name: sess.studentName || '',
          lesson_id: targetLesson.id,
          lesson_title: targetLesson.title,
          score: val.score,
          passed_rules: val.passedRules,
          total_rules: val.totalRules,
          has_short_circuit: val.hasShortCircuit,
          sim_runs: simRunsRef.current,
          quiz_score: quizScore,
          quiz_correct: quizCorrect,
          quiz_total: quizTotal,
          rubric_level: rubricLevel,
          rubric_summary: summaryParts.join(' '),
          reflection: reflectionText,
          code: currentCode,
          parts_json: currentParts,
          wires_json: currentWires,
        });

        if (res.ok) {
          const ts = Date.now();
          const nextSavedIds = Array.from(new Set([...savedLessonIdsRef.current, targetLesson.id]));
          const savedSig = buildWorkSignature(
            currentParts,
            currentWires,
            currentCode,
            quizAnswersRef.current,
            cropResearchRef.current,
            projectReflectionRef.current
          );
          const nextSigs = { ...savedWorkSignatureByLessonRef.current, [targetLesson.id]: savedSig };
          savedLessonIdsRef.current = nextSavedIds;
          savedWorkSignatureByLessonRef.current = nextSigs;
          lastSavedAtRef.current = ts;
          setSavedLessonIds(nextSavedIds);
          setSavedWorkSignatureByLesson(nextSigs);
          setLastSavedAt(ts);
          emitStudentStatus('update');

          if (isManualComplete) {
            const quizText = quizTotal > 0 ? ` · 퀴즈 ${quizCorrect}/${quizTotal}` : '';
            showFloatingToast(
              `저장 완료! (회로 ${val.hasShortCircuit ? '합선' : `${val.score}%`}${quizText})`,
              'success',
              4000
            );
            showAutoSaveToast(`저장 완료 (${targetLesson.title.split('.')[0]})`);
          } else {
            showAutoSaveToast(`자동 저장 완료 (${targetLesson.title.split('.')[0]} · ${triggerLabel})`);
          }
          return true;
        }
        if (isManualComplete) {
          showFloatingToast(
            `저장에 실패했습니다: ${res.error || '네트워크 상태를 확인해 주세요.'}`,
            'error',
            4500
          );
        }
        return false;
      } finally {
        if (isManualComplete) setIsSavingProject(false);
      }
    },
    [emitStudentStatus, showAutoSaveToast, showFloatingToast]
  );

  saveSnapshotRef.current = saveStudentStepSnapshot;

  const handleCropResearchChange = useCallback((next: CropResearch) => {
    cropResearchRef.current = next;
    setCropResearch(next);
  }, []);

  const handleCropResearchChangeWithHeader = useCallback(
    (next: CropResearch) => {
      cropResearchRef.current = next;
      setCropResearch(next);
      if (currentLessonRef.current.id === 'mod07-my-crop-project') {
        handleCodeChange(applyProjectCommentHeader(codeRef.current, next));
      }
    },
    [handleCodeChange]
  );

  const handleProjectReflectionChange = useCallback((next: ProjectReflection) => {
    projectReflectionRef.current = next;
    setProjectReflection(next);
  }, []);

  const handleSubmitStudentWork = async (_reflection: string) => {
    await saveStudentStepSnapshot('본인이동');
    return { ok: true, mode: 'local' as const };
  };

  const handleInspectStudentCircuit = (record: StudentSubmissionRecord) => {
    stopSimulation({ clearLogs: true });
    // Capture teacher backup synchronously BEFORE overwriting workspace refs with student data
    const teacherBackup = inspectingStudentRef.current?.teacherBackup ?? {
      lessonId: currentLessonIdRef.current,
      parts: partsRef.current.map((p) => ({ ...p })),
      wires: wiresRef.current.map((w) => ({ ...w })),
      code: codeRef.current,
      stepStarterCode: stepStarterCodeRef.current,
    };
    const nextInspect = { record, teacherBackup };
    inspectingStudentRef.current = nextInspect;
    setInspectingStudent(nextInspect);
    if (lessons.some((l) => l.id === record.lesson_id)) {
      setCurrentLessonId(record.lesson_id);
      currentLessonIdRef.current = record.lesson_id;
    }
    if (Array.isArray(record.parts_json)) {
      setParts(record.parts_json);
      partsRef.current = record.parts_json;
    }
    if (Array.isArray(record.wires_json)) {
      setWires(record.wires_json);
      wiresRef.current = record.wires_json;
    }
    if (typeof record.code === 'string') {
      setCode(record.code);
      codeRef.current = record.code;
    }
  };

  const handleExitInspectStudentCircuit = (reopenDashboard = false) => {
    const snap = inspectingStudentRef.current;
    if (!snap) return;
    stopSimulation({ clearLogs: true });
    const bk = snap.teacherBackup;
    setCurrentLessonId(bk.lessonId);
    currentLessonIdRef.current = bk.lessonId;
    setParts(bk.parts);
    partsRef.current = bk.parts;
    setWires(bk.wires);
    wiresRef.current = bk.wires;
    setCode(bk.code);
    codeRef.current = bk.code;
    setStepStarterCode(bk.stepStarterCode);
    stepStarterCodeRef.current = bk.stepStarterCode;
    inspectingStudentRef.current = null;
    setInspectingStudent(null);
    if (reopenDashboard) {
      setClassroomModalOpen(true);
    }
    showFloatingToast('내 시연 회로로 복귀했습니다.', 'info', 2400);
  };

  const handleActivateSchedule = (schedule: ClassSchedule) => {
    setActiveScheduleId(schedule.id);
    inspectingStudentRef.current = null;
    setInspectingStudent(null);
    const firstId = schedule.lessonIds[0];
    if (firstId) {
      teacherBroadcastLessonIdRef.current = firstId;
      const firstLesson = lessons.find((l) => l.id === firstId);
      if (firstLesson) {
        stopSimulation({ clearLogs: true });
        setCurrentLessonId(firstLesson.id);
        currentLessonIdRef.current = firstLesson.id;
        setParts(firstLesson.initialParts.map((p) => ({ ...p })));
        partsRef.current = firstLesson.initialParts.map((p) => ({ ...p }));
        setWires([]);
        wiresRef.current = [];
        setCode(firstLesson.exampleCode);
        codeRef.current = firstLesson.exampleCode;
        setStepStarterCode(firstLesson.exampleCode);
        stepStarterCodeRef.current = firstLesson.exampleCode;
        setStepRecords({});
        stepRecordsRef.current = {};
      }
    }
    // Also start the teacher broadcast room with this school/date's dedicated room code!
    handleStartTeacherRoom(schedule.roomCode);
  };

  useEffect(() => {
    return () => disconnectChannel();
  }, [disconnectChannel]);

  const handleApplyPreviousStepCode = useCallback(
    (snapshotCode: string) => {
      const lessonId = currentLessonIdRef.current;
      if (!stashedStepCodeByLessonRef.current[lessonId]) {
        const nextStashed = {
          ...stashedStepCodeByLessonRef.current,
          [lessonId]: codeRef.current,
        };
        stashedStepCodeByLessonRef.current = nextStashed;
        setStashedStepCodeByLesson(nextStashed);
      }
      handleCodeChange(snapshotCode);
    },
    [handleCodeChange]
  );

  const handleRestoreStashedStepCode = useCallback(() => {
    const lessonId = currentLessonIdRef.current;
    const stashed = stashedStepCodeByLessonRef.current[lessonId];
    if (stashed === undefined) return;
    const nextStashed = { ...stashedStepCodeByLessonRef.current };
    delete nextStashed[lessonId];
    stashedStepCodeByLessonRef.current = nextStashed;
    setStashedStepCodeByLesson(nextStashed);
    handleCodeChange(stashed);
  }, [handleCodeChange]);

  // Core lesson transition used by both self navigation and teacher forced/late-join sync.
  // Keeps existing student wires strictly intact, adds missing parts across jumped steps,
  // preserves mission code edits via composeCumulativeCode, and auto-saves mission/project steps.
  const transitionToLesson = useCallback(
    (
      lessonId: string,
      trigger: 'self' | 'teacher' | 'sync',
      allowBackward = false,
      options?: { saveBeforeSync?: boolean }
    ) => {
      const allLessons = lessonsRef.current;
      const next = allLessons.find((l) => l.id === lessonId);
      if (!next) return;

      const curr = allLessons.find((l) => l.id === currentLessonIdRef.current) || currentLessonRef.current;
      if (curr.id === next.id) return;

      const currIdx = allLessons.findIndex((l) => l.id === curr.id);
      const nextIdx = allLessons.findIndex((l) => l.id === next.id);
      const isBackward = nextIdx !== -1 && currIdx !== -1 && nextIdx < currIdx;

      // Students never move backward from any trigger (self, teacher broadcast, or sync)
      if (!allowBackward && isBackward && classroomSessionRef.current.role === 'student') {
        return;
      }

      // Self navigation stays forward-only for students; teachers may revisit past modules freely
      if (trigger === 'self' && !allowBackward && nextIdx !== -1 && currIdx !== -1 && nextIdx <= currIdx) {
        return;
      }

      stopSimulationRef.current({ clearLogs: true });

      const currentCode = codeRef.current;
      const currentStarter = stepStarterCodeRef.current;
      const currVal = validateCircuit(
        partsRef.current,
        wiresRef.current,
        curr.rules,
        customPartsRef.current
      );

      // 1. Auto-save mission & final project steps to DB when leaving them (including F5 sync jump when saved state exists)
      const shouldAutoSave =
        classroomSessionRef.current.role === 'student' &&
        isSaveTargetLesson(curr) &&
        (trigger !== 'sync' || Boolean(options?.saveBeforeSync));
      if (shouldAutoSave) {
        const label = trigger === 'self' ? '본인이동' : '강사전환';
        void saveStudentStepSnapshot(label, curr);
      }

      // 2. Record local step record
      const currentRecord = evaluateStepRecord(curr, currVal, currentCode, currentStarter);
      const updatedRecords: Record<string, StepRecord> = {
        ...stepRecordsRef.current,
        [curr.id]: currentRecord,
      };
      setStepRecords(updatedRecords);
      stepRecordsRef.current = updatedRecords;

      // 3. Keep existing parts and add missing parts introduced between current and target module (avoid AABB overlaps)
      const rangeStart = nextIdx > currIdx && currIdx >= 0 ? currIdx + 1 : 0;
      const rangeEnd = nextIdx >= 0 ? nextIdx : 0;
      const rangeLessons =
        nextIdx > currIdx
          ? allLessons.slice(rangeStart, rangeEnd + 1)
          : allLessons.slice(0, rangeEnd + 1);

      const prevParts = partsRef.current;
      const existingIds = new Set(prevParts.map((p) => p.id));
      const existingTypes = new Set(prevParts.map((p) => p.type));
      const computedNextParts = [...prevParts];
      for (const l of rangeLessons) {
        for (const np of l.initialParts) {
          if (!existingIds.has(np.id) && !existingTypes.has(np.type)) {
            existingIds.add(np.id);
            existingTypes.add(np.type);
            const def = getPartDefinition(np.type, customPartsRef.current);
            let placement = { ...np };
            if (def) {
              const box = getPartBox(placement, customPartsRef.current);
              const overlapsExisting = computedNextParts.some((ep) =>
                boxesOverlap(box, getPartBox(ep, customPartsRef.current), 6)
              );
              if (overlapsExisting) {
                const spot = findOpenCanvasSpot(computedNextParts, def, customPartsRef.current);
                placement = { ...placement, x: spot.x, y: spot.y };
              }
            }
            computedNextParts.push(placement);
          }
        }
      }
      const nextParts = computedNextParts.length !== prevParts.length ? computedNextParts : prevParts;
      if (nextParts !== prevParts) {
        partsRef.current = nextParts;
        setParts(nextParts);
      }
      // 4. Keep student's wires strictly as-is (never auto-wire or wipe)

      // 5. Compose cumulative code (when revisiting a past module, prefer its saved code snapshot)
      const savedSnapshot = isBackward ? updatedRecords[next.id]?.codeSnapshot : undefined;
      let nextCode: string;
      let hasUncarriedCode = false;
      if (typeof savedSnapshot === 'string' && savedSnapshot.trim().length > 0) {
        nextCode = savedSnapshot;
      } else {
        const composed = composeCumulativeCodeDetailed(next, currentCode, updatedRecords, currentStarter);
        nextCode = composed.code;
        hasUncarriedCode = composed.hasUncarriedCode;
      }
      if (next.id === 'mod07-my-crop-project') {
        nextCode = applyProjectCommentHeader(nextCode, cropResearchRef.current);
      }

      setCurrentLessonId(next.id);
      currentLessonIdRef.current = next.id;
      currentLessonRef.current = next;
      setCode(nextCode);
      codeRef.current = nextCode;
      setStepStarterCode(nextCode);
      stepStarterCodeRef.current = nextCode;

      if (hasUncarriedCode) {
        setUncarriedCodeLessonId(next.id);
        showFloatingToast(
          '일부 코드는 옮기지 못했어요. [이전 단계 코드]에서 볼 수 있어요.',
          'warning',
          5000
        );
      } else {
        setUncarriedCodeLessonId(null);
      }

      // Immediately persist stepRecords and new workspace so F5 / tab close right after forced move keeps everything
      const sess = classroomSessionRef.current;
      if (sess.role === 'student' && sess.roomCode && sess.studentId) {
        persistStudentState(sess.roomCode, sess.studentId, {
          lessonId: next.id,
          parts: nextParts,
          wires: wiresRef.current,
          code: nextCode,
          stepStarterCode: nextCode,
          stepRecords: updatedRecords,
          stashedStepCodeByLesson: stashedStepCodeByLessonRef.current,
          quizAnswers: quizAnswersRef.current,
          cropResearch: cropResearchRef.current,
          projectReflection: projectReflectionRef.current,
          savedLessonIds: savedLessonIdsRef.current,
          simRuns: simRunsRef.current,
          updatedAt: Date.now(),
        });
      }
    },
    [saveStudentStepSnapshot, showFloatingToast]
  );

  transitionToLessonRef.current = transitionToLesson;

  // Switch lesson: forward-only for students; teachers can navigate freely.
  // Backward teacher moves are strictly local-only so students' active code is never overwritten.
  const canNavigateFreely = isTeacherMode || classroomSession.role === 'teacher';
  const handleSelectLesson = (lessonId: string) => {
    if (inspectingStudentRef.current) {
      showFloatingToast('학생 회로 열람 중입니다. 먼저 [내 시연 회로로 복귀]를 눌러 주세요.', 'warning');
      return;
    }
    const nextIdx = visibleFlowLessons.findIndex((l) => l.id === lessonId);
    if (nextIdx === -1 || nextIdx === currentLessonIndex) return;
    const isBackward = currentLessonIndex !== -1 && nextIdx < currentLessonIndex;
    if (isBackward && !canNavigateFreely) return;

    transitionToLesson(lessonId, 'self', canNavigateFreely);
    if (isBackward) {
      if (classroomSessionRef.current.role === 'teacher' && isDemoLiveRef.current) {
        showFloatingToast('이전 모듈을 강사 화면에서만 열람 중입니다. (학생 화면 유지)', 'info', 4000);
      }
      return;
    }
    if (classroomSessionRef.current.role === 'teacher') {
      const prevBroadcastIdx = lessonsRef.current.findIndex((l) => l.id === teacherBroadcastLessonIdRef.current);
      const targetIdx = lessonsRef.current.findIndex((l) => l.id === lessonId);
      if (prevBroadcastIdx === -1 || targetIdx >= prevBroadcastIdx) {
        teacherBroadcastLessonIdRef.current = lessonId;
      }
    }
    if (classroomSessionRef.current.role === 'teacher' && isDemoLiveRef.current) {
      broadcastTeacherLessonChange(lessonId);
    }
  };

  // Live Circuit Validation (lesson rules + live code-to-circuit pin matching!)
  const validation = useMemo(
    () => validateCircuit(parts, wires, currentLesson.rules, customParts),
    [parts, wires, currentLesson.rules, customParts]
  );

  const codeMatch = useMemo(
    () => analyzeCodeVsCircuit(code, parts, wires, customParts),
    [code, parts, wires, customParts]
  );

  // Re-evaluate hardware visuals whenever wires/parts change while running
  const syncHardwareOutputs = useCallback(() => {
    const ctx = buildNetlist(partsRef.current, wiresRef.current, customPartsRef.current);
    const val = validateCircuit(
      partsRef.current,
      wiresRef.current,
      currentLesson.rules,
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
      lcdLines: hw.lcdConnected
        ? [lcdBufferRef.current[0], lcdBufferRef.current[1]]
        : ['(LCD 미연결)    ', 'VCC/GND/A4/A5   '],
    }));
  }, [currentLesson.rules]);

  const stopSimulation = useCallback((options?: { clearLogs?: boolean }) => {
    runIdRef.current += 1;
    if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
      const activePins = new Set<string>([
        ...Object.keys(digitalOutputsRef.current),
        ...Object.entries(pinModesRef.current)
          .filter(([, mode]) => mode === 'OUTPUT')
          .map(([pin]) => pin),
      ]);
      for (const key of activePins) {
        if (!/^D\d+$/.test(key)) continue;
        const pinNum = parseInt(key.slice(1), 10);
        if (!Number.isNaN(pinNum)) {
          void bridgeRef.current.digitalWrite(pinNum, false);
        }
      }
    }
    digitalOutputsRef.current = {};
    pinModesRef.current = {};
    lcdBufferRef.current = ['                ', '                '];
    serialLineBufferRef.current = '';
    setSim((prev) => ({
      ...prev,
      isRunning: false,
      digitalOutputs: {},
      relayActive: false,
      pumpRunning: false,
      ledOn: false,
      ledStates: {},
      ledBrightness: {},
      ledOvercurrent: {},
      buzzerOn: false,
      lcdLines: ['                ', '                '],
      serialLogs: options?.clearLogs ? [] : prev.serialLogs,
      runtimeError: null,
      codeErrors: [],
    }));
  }, []);
  stopSimulationRef.current = stopSimulation;

  const startSimulation = () => {
    stopSimulation({ clearLogs: true });
    simRunsRef.current += 1;

    if (validation.hasShortCircuit) {
      setSim((prev) => ({
        ...prev,
        runtimeError: '⚠️ 합선(단락)이 감지되어 시뮬레이션을 시작할 수 없습니다. 5V와 GND 배선을 확인하세요!',
      }));
      showFloatingToast('⚠️ 합선(단락)이 감지되어 실행할 수 없습니다. 5V와 GND 배선을 확인하세요!', 'error', 4000);
      return;
    }

    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;

    const pendingLogs: Array<{ time: string; text: string }> = [];
    const flushLogs = () => {
      if (pendingLogs.length === 0) return;
      const batch = [...pendingLogs];
      pendingLogs.length = 0;
      setSim((prev) => ({
        ...prev,
        serialLogs: [...prev.serialLogs, ...batch].slice(-80),
      }));
    };

    const sleepCancelable = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        const clamped = Math.max(50, Math.min(5000, Number(ms) || 100));
        window.setTimeout(() => {
          if (runIdRef.current !== myRunId) {
            reject(new Error('__STOPPED__'));
          } else {
            resolve();
          }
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
      digitalRead: (pin: number | string) => {
        const key = normalizeArduinoPin(pin);
        return digitalOutputsRef.current[key] ? 1 : 0;
      },
      analogRead: (pin: number | string) => {
        const key = normalizeArduinoPin(pin);
        if (syncRealHardwareRef.current && bridgeRef.current?.status === 'connected-bridge') {
          const idx = parseInt(key.replace(/^A/, ''), 10);
          if (!Number.isNaN(idx) && idx >= 0 && idx <= 5) {
            // Trigger fresh async read for next tick and return latest real hardware value if cached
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
        const updated = (line.slice(0, col) + text + line.slice(col + text.length)).slice(0, 16);
        lcdBufferRef.current[row] = updated;
        lcdCursorRef.current.col = Math.min(16, col + text.length);
      },
    };

    try {
      const compiled = compileArduinoSketch(code, api);
      setSim((prev) => ({ ...prev, isRunning: true, runtimeError: null, codeErrors: [] }));

      (async () => {
        try {
          await compiled.runSetup();
          flushLogs();
          syncHardwareOutputs();

          while (runIdRef.current === myRunId) {
            const loopStart = Date.now();
            await compiled.runLoop();
            flushLogs();

            const ctx = buildNetlist(partsRef.current, wiresRef.current, customPartsRef.current);
            const hw = evaluateHardwareState(ctx, digitalOutputsRef.current, false);

            // If water pump is running, gently hydrate the soil so students see automatic watering stop!
            if (hw.pumpRunning && soilMoistureRef.current < 85) {
              const nextMoisture = Math.min(100, soilMoistureRef.current + 4);
              soilMoistureRef.current = nextMoisture;
              setSim((prev) => ({
                ...prev,
                soilMoisturePercent: nextMoisture,
                soilAnalogRaw: moistureToAnalog(nextMoisture),
              }));
            }

            syncHardwareOutputs();

            // Prevent tight infinite loops if user code omitted delay()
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
        setSim((prev) => ({
          ...prev,
          runtimeError: err.message,
          codeErrors: err.diagnostics,
          isRunning: false,
        }));
        showFloatingToast('코드 오류가 있어 실행할 수 없습니다. [코드] 탭을 확인하세요.', 'warning', 3500);
      } else {
        const diag = diagnoseRuntimeError(code, err);
        setSim((prev) => ({
          ...prev,
          runtimeError: `${diag.line}번 줄: ${diag.message}`,
          codeErrors: [diag],
          isRunning: false,
        }));
      }
    }
  };

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
    };
  }, []);

  const pushHistory = useCallback(() => {
    const snap = {
      parts: partsRef.current.map((p) => ({ ...p })),
      wires: wiresRef.current.map((w) => ({ ...w })),
    };
    setHistory((prev) => ({
      past: [...prev.past.slice(-49), snap],
      future: [],
    }));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const currentSnap = {
        parts: partsRef.current.map((p) => ({ ...p })),
        wires: wiresRef.current.map((w) => ({ ...w })),
      };
      setParts(previous.parts);
      setWires(previous.wires);
      return {
        past: prev.past.slice(0, -1),
        future: [currentSnap, ...prev.future.slice(0, 49)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const currentSnap = {
        parts: partsRef.current.map((p) => ({ ...p })),
        wires: wiresRef.current.map((w) => ({ ...w })),
      };
      setParts(next.parts);
      setWires(next.wires);
      return {
        past: [...prev.past, currentSnap],
        future: prev.future.slice(1),
      };
    });
  }, []);

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Part & Wire Mutations
  const handleAddPart = (partType: string, options?: { resistanceOhms?: number }) => {
    const def = getPartDefinition(partType, customParts);
    if (!def) return;

    const isUnlimited = isTeacherMode || currentLesson.moduleType === 'free-lab';
    const isLed = LED_PART_TYPES.includes(partType);
    const placedCount = isLed
      ? partsRef.current.filter((p) => LED_PART_TYPES.includes(p.type)).length
      : partsRef.current.filter((p) => p.type === partType).length;
    const maxQty = isLed ? 5 : def.kitQty ?? 1;

    if (partType === 'arduino-uno' && placedCount >= 1) {
      showFloatingToast('아두이노 Uno는 1개만 배치할 수 있습니다.', 'warning', 2600);
      return;
    }
    if (!isUnlimited && placedCount >= maxQty) {
      showFloatingToast(`키트 제공 수량(${maxQty}개)을 모두 배치했습니다.`, 'warning', 2600);
      return;
    }

    pushHistory();
    const id = `${partType}-${Date.now().toString(36)}`;
    const isResistor = partType === 'resistor-220';
    const ohms = isResistor ? Math.max(1, options?.resistanceOhms ?? 220) : undefined;
    const formatOhms = (v: number) =>
      v >= 1000 ? `${Number((v / 1000).toFixed(2))}kΩ` : `${Number(v.toFixed(1))}Ω`;
    const spot = findOpenCanvasSpot(partsRef.current, def, customParts);
    setParts((prev) => [
      ...prev,
      {
        id,
        type: partType,
        label: isResistor && ohms ? `저항 ${formatOhms(ohms)}` : def.name,
        x: spot.x,
        y: spot.y,
        ...(isResistor && ohms ? { resistanceOhms: ohms } : {}),
      },
    ]);
  };

  const handleMovePart = (partId: string, x: number, y: number) => {
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, x, y } : p)));
  };

  const handleMoveParts = (moves: Array<{ id: string; x: number; y: number }>) => {
    const moveMap = new Map(moves.map((m) => [m.id, m]));
    setParts((prev) =>
      prev.map((p) => {
        const m = moveMap.get(p.id);
        return m ? { ...p, x: m.x, y: m.y } : p;
      })
    );
  };

  const handleUpdatePart = (partId: string, patch: Partial<PlacedPart>) => {
    pushHistory();
    setParts((prev) => prev.map((p) => (p.id === partId ? { ...p, ...patch } : p)));
  };

  const handleDeletePart = (partId: string) => {
    pushHistory();
    setParts((prev) => prev.filter((p) => p.id !== partId));
    setWires((prev) => prev.filter((w) => w.fromPartId !== partId && w.toPartId !== partId));
  };

  const handleAddWire = (wire: Omit<Wire, 'id'>) => {
    pushHistory();
    setWires((prev) => [...prev, { ...wire, id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }]);
  };

  const handleUpdateWire = (wireId: string, patch: Partial<Wire>, recordHistory = false) => {
    if (recordHistory) pushHistory();
    setWires((prev) => prev.map((w) => (w.id === wireId ? { ...w, ...patch } : w)));
  };

  const handleDeleteWire = (wireId: string) => {
    pushHistory();
    setWires((prev) => prev.filter((w) => w.id !== wireId));
  };

  const handleAutoWireAnswer = () => {
    pushHistory();
    setParts((currentLesson.answerParts ?? currentLesson.initialParts).map((p) => ({ ...p })));
    setWires(currentLesson.answerWires.map((w) => ({ ...w })));
  };

  const handleImportFzpz = (partDef: PartDefinition) => {
    const nextCustomParts = [...customParts, partDef];
    setCustomParts(nextCustomParts);
    const spot = findOpenCanvasSpot(partsRef.current, partDef, nextCustomParts);
    setParts((prev) => [
      ...prev,
      {
        id: `${partDef.type}-${Date.now().toString(36)}`,
        type: partDef.type,
        label: partDef.name,
        x: spot.x,
        y: spot.y,
      },
    ]);
  };

  // Teacher Mode Actions
  const handleToggleAvailablePart = (partType: string) => {
    setLessons((prev) =>
      prev.map((l) => {
        if (l.id !== currentLesson.id) return l;
        const exists = l.availablePartTypes.includes(partType);
        return {
          ...l,
          availablePartTypes: exists
            ? l.availablePartTypes.filter((t) => t !== partType)
            : [...l.availablePartTypes, partType],
        };
      })
    );
  };

  const handleOpenLessonStudio = () => {
    if (!teacherAuth) {
      setPendingOpenStudioAfterLogin(true);
      setTeacherLoginOpen(true);
      return;
    }
    setIsDemoPreview(false);
    setIsTeacherMode(true);
    setLessonStudioOpen(true);
  };

  const handleStartCanvasEdit = (lessonId: string, mode: 'initial' | 'answer') => {
    if (!teacherAuth) {
      setPendingOpenStudioAfterLogin(true);
      setTeacherLoginOpen(true);
      return;
    }
    const targetLesson = lessons.find((l) => l.id === lessonId);
    if (!targetLesson) return;
    setCurrentLessonId(targetLesson.id);
    const partsToLoad =
      mode === 'answer' && targetLesson.answerParts && targetLesson.answerParts.length > 0
        ? targetLesson.answerParts
        : targetLesson.initialParts;
    setParts(partsToLoad.map((p) => ({ ...p })));
    const wiresToLoad =
      mode === 'answer' && targetLesson.answerWires && targetLesson.answerWires.length > 0
        ? targetLesson.answerWires
        : targetLesson.initialWires || [];
    setWires(wiresToLoad.map((w) => ({ ...w })));
    setCode(targetLesson.exampleCode);
    setIsTeacherMode(true);
    setCanvasEditSession({
      lessonId: targetLesson.id,
      mode,
      returnToView: viewMode === 'teacher-landing' ? 'teacher-landing' : 'workspace',
    });
    setLessonStudioOpen(false);
    if (viewMode !== 'workspace') {
      navigateTo('workspace');
    }
  };

  const handleSaveCanvasEdit = () => {
    if (!canvasEditSession) return;
    const { lessonId, mode } = canvasEditSession;
    const targetLesson = lessons.find((l) => l.id === lessonId);
    if (!targetLesson) {
      setCanvasEditSession(null);
      return;
    }

    const placedTypes = Array.from(
      new Set([...(targetLesson.availablePartTypes || []), ...parts.map((p) => p.type)])
    );
    const isFreeLab = targetLesson.moduleType === 'free-lab';
    const extractedRules =
      mode === 'answer' && !isFreeLab
        ? extractConnectionRulesFromCircuit(parts, wires, customParts)
        : targetLesson.rules || [];

    setLessons((prev) =>
      prev.map((l) => {
        if (l.id !== lessonId) return l;
        if (mode === 'initial') {
          return {
            ...l,
            availablePartTypes: placedTypes,
            initialParts: parts.map((p) => ({ ...p })),
            initialWires: wires.map((w) => ({ ...w })),
            exampleCode: code,
          };
        }
        return {
          ...l,
          availablePartTypes: placedTypes,
          answerVersion: Math.max(
            l.answerVersion ?? 0,
            DEFAULT_LESSONS.find((d) => d.id === l.id)?.answerVersion ?? 4
          ),
          answerParts: parts.map((p) => ({ ...p })),
          answerWires: wires.map((w) => ({ ...w })),
          rules: extractedRules,
          exampleCode: code,
        };
      })
    );

    const bannerMsg =
      mode === 'initial'
        ? `시작 회로(부품 ${parts.length}개 · 배선 ${wires.length}개)와 코드가 저장되었습니다.`
        : isFreeLab
        ? `회로(부품 ${parts.length}개 · 배선 ${wires.length}개)와 코드가 저장되었습니다. (자유 실습 모드)`
        : `정답 회로(배선 ${wires.length}개)가 저장되었고 자동 채점 규칙 ${extractedRules.length}개가 생성되었습니다!`;

    setCanvasEditSession(null);
    setStudioReturnContext({
      mode: 'library',
      sectionTab: 'circuit',
      editingLessonId: lessonId,
      statusBanner: bannerMsg,
    });
    setLessonStudioOpen(true);
  };

  const handleCancelCanvasEdit = () => {
    if (!canvasEditSession) return;
    const { lessonId } = canvasEditSession;
    setCanvasEditSession(null);
    setStudioReturnContext({
      mode: 'library',
      sectionTab: 'circuit',
      editingLessonId: lessonId,
      statusBanner: null,
    });
    setLessonStudioOpen(true);
  };

  const handleCaptureAnswerCircuit = () => {
    if (inspectingStudentRef.current) {
      showFloatingToast('학생 회로 열람 중에는 기본 제공 회로로 저장할 수 없습니다.', 'warning');
      return;
    }
    setLessons((prev) =>
      prev.map((l) =>
        l.id === currentLesson.id
          ? {
              ...l,
              initialParts: parts.map((p) => ({ ...p })),
              initialWires: wires.map((w) => ({ ...w })),
              exampleCode: code,
            }
          : l
      )
    );
    showFloatingToast('현재 캔버스가 이 단계의 기본(시작) 회로로 저장되었습니다!', 'success');
  };

  const handleSaveAsAnswerCircuit = () => {
    if (inspectingStudentRef.current) {
      showFloatingToast('학생 회로 열람 중에는 정답 회로로 저장할 수 없습니다.', 'warning');
      return;
    }
    const placedTypes = Array.from(
      new Set([...(currentLesson.availablePartTypes || []), ...parts.map((p) => p.type)])
    );
    const isFreeLab = currentLesson.moduleType === 'free-lab';
    const extractedRules = isFreeLab
      ? currentLesson.rules || []
      : extractConnectionRulesFromCircuit(parts, wires, customParts);

    setLessons((prev) =>
      prev.map((l) =>
        l.id === currentLesson.id
          ? {
              ...l,
              availablePartTypes: placedTypes,
              answerVersion: Math.max(
                l.answerVersion ?? 0,
                DEFAULT_LESSONS.find((d) => d.id === l.id)?.answerVersion ?? 4
              ),
              answerParts: parts.map((p) => ({ ...p })),
              answerWires: wires.map((w) => ({ ...w })),
              rules: extractedRules,
              exampleCode: code,
            }
          : l
      )
    );
    const msg = isFreeLab
      ? `정답 회로(부품 ${parts.length}개 · 배선 ${wires.length}개)와 코드가 저장되었습니다! (자유 실습 모드)`
      : `정답 회로(부품 ${parts.length}개 · 배선 ${wires.length}개)와 자동 채점 규칙 ${extractedRules.length}개가 저장되었습니다!`;
    showFloatingToast(msg, 'success');
  };

  const handleCopyShareLink = async () => {
    const encoded = encodeSharePayload({
      lessonId: currentLesson.id,
      parts,
      wires,
      code,
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}#share=${encoded}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert('학생용 공유 링크가 복사되었습니다!\n학생이 이 링크를 열면 현재 연결된 회로와 예제 코드가 그대로 열립니다.');
    } catch {
      window.prompt('아래 링크를 복사해 학생들에게 공유하세요:', shareUrl);
    }
  };

  const handleExportLessonJson = () => {
    const payload: Lesson = {
      ...currentLesson,
      initialParts: parts,
      initialWires: wires,
      answerWires: wires,
      exampleCode: code,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentLesson.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportLessonJson = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as Lesson;
      if (!parsed.id || !parsed.title || !Array.isArray(parsed.initialParts)) {
        alert('올바른 수업 JSON 파일이 아닙니다.');
        return;
      }
      setLessons((prev) => {
        const exists = prev.some((l) => l.id === parsed.id);
        return exists ? prev.map((l) => (l.id === parsed.id ? parsed : l)) : [...prev, parsed];
      });
      setCurrentLessonId(parsed.id);
      setParts(parsed.initialParts);
      setWires((parsed.initialWires || []).map((w) => ({ ...w })));
      setCode(parsed.exampleCode || '');
    } catch {
      alert('JSON 파일을 파싱하는 중 오류가 발생했습니다.');
    }
  };

  if (viewMode === 'student-landing') {
    return (
      <>
        <StudentLandingPage
          initialRoomCode={initialRoomFromUrl}
          onJoinStudent={async (rCode, sId, sName) => {
            const res = await handleJoinStudentRoom(rCode, sId, sName);
            if (res.ok) {
              navigateTo('workspace');
            }
            return res;
          }}
          onGoToTeacherPage={() => navigateTo('teacher-landing')}
        />
        {floatingToast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
              floatingToast.kind === 'success'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : floatingToast.kind === 'warning'
                ? 'bg-amber-500 border-amber-400 text-[#0F172A]'
                : floatingToast.kind === 'error'
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-[#0F172A] border-slate-700 text-white'
            }`}
          >
            {floatingToast.kind === 'error' || floatingToast.kind === 'warning' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{floatingToast.message}</span>
          </div>
        )}
      </>
    );
  }

  if (viewMode === 'teacher-landing') {
    return (
      <>
        <LandingPage
          teacherAuth={teacherAuth}
          onOpenLogin={() => setTeacherLoginOpen(true)}
          onLogout={() => {
            saveTeacherAuth(null);
            setTeacherAuth(null);
            setIsTeacherMode(false);
            setIsDemoPreview(false);
            setLessonStudioOpen(false);
            setCanvasEditSession(null);
            setStudioReturnContext(null);
            setPendingOpenStudioAfterLogin(false);
            handleLeaveRoom();
          }}
          onStartDemoPreview={() => {
            stopSimulation();
            setActiveScheduleId(null);
            const demoLesson =
              lessons.find((l) => l.id === 'mod03-1-red-led') || lessons[0];
            if (demoLesson) {
              setCurrentLessonId(demoLesson.id);
              currentLessonIdRef.current = demoLesson.id;
              setParts(demoLesson.initialParts.map((p) => ({ ...p })));
              partsRef.current = demoLesson.initialParts.map((p) => ({ ...p }));
              setWires([]);
              wiresRef.current = [];
              setCode(demoLesson.exampleCode);
              codeRef.current = demoLesson.exampleCode;
              setStepStarterCode(demoLesson.exampleCode);
              stepStarterCodeRef.current = demoLesson.exampleCode;
              setStepRecords({});
              stepRecordsRef.current = {};
            }
            setIsDemoPreview(true);
            setIsTeacherMode(false);
            navigateTo('workspace');
          }}
          onStartTeacherSimulator={() => {
            if (!teacherAuth) {
              setTeacherLoginOpen(true);
              return;
            }
            setIsDemoPreview(false);
            setIsTeacherMode(true);
            navigateTo('workspace');
          }}
          onOpenLessonStudio={handleOpenLessonStudio}
          onGoToStudentPage={() => navigateTo('student-landing')}
        />
        <ProjectCompleteModal
        isOpen={projectCompleteModalOpen && isProjectLesson(currentLesson)}
        onClose={() => {
          if (!isSavingProject) setProjectCompleteModalOpen(false);
        }}
        lesson={currentLesson}
        validation={validation}
        quizCorrect={(currentLesson.quiz || []).filter((q) => quizAnswers[q.id] === q.answerIndex).length}
        quizTotal={(currentLesson.quiz || []).length}
        cropResearch={cropResearch}
        onCropResearchChange={handleCropResearchChangeWithHeader}
        projectReflection={projectReflection}
        onProjectReflectionChange={handleProjectReflectionChange}
        isSaving={isSavingProject}
        onConfirmSave={async () => {
          const ok = await saveStudentStepSnapshot('본인완료', currentLesson);
          if (ok) {
            setProjectCompleteModalOpen(false);
          }
        }}
      />

      <HardwareBridgeModal
        isOpen={hardwareModalOpen}
        onClose={() => setHardwareModalOpen(false)}
        bridge={bridgeRef.current}
        status={bridgeStatus}
        statusMessage={bridgeMessage}
        syncWithWebCode={syncRealHardware}
        onToggleSyncWithWebCode={setSyncRealHardware}
      />

      <TeacherLoginModal
          isOpen={teacherLoginOpen}
          onClose={() => {
            setTeacherLoginOpen(false);
            setPendingOpenStudioAfterLogin(false);
          }}
          onLoggedIn={(sess) => {
            setTeacherAuth(sess);
            setIsDemoPreview(false);
            if (pendingOpenStudioAfterLogin) {
              setIsTeacherMode(true);
              setLessonStudioOpen(true);
              setPendingOpenStudioAfterLogin(false);
            }
          }}
        />
        <LessonStudioModal
          isOpen={lessonStudioOpen && Boolean(teacherAuth)}
          onClose={() => {
            setLessonStudioOpen(false);
            setStudioReturnContext(null);
          }}
          lessons={lessons}
          schedules={schedules}
          activeScheduleId={activeScheduleId}
          currentLessonId={currentLesson.id}
          onSelectLesson={handleSelectLesson}
          onUpdateLessons={setLessons}
          onUpdateSchedules={setSchedules}
          onActivateSchedule={(sched) => {
            handleActivateSchedule(sched);
            navigateTo('workspace');
          }}
          initialStudioMode={studioReturnContext?.mode}
          initialSectionTab={studioReturnContext?.sectionTab}
          initialEditingLessonId={studioReturnContext?.editingLessonId}
          statusBanner={studioReturnContext?.statusBanner}
          onClearStatusBanner={() =>
            setStudioReturnContext((prev) => (prev ? { ...prev, statusBanner: null } : null))
          }
          currentEditorCode={code}
          onStartCanvasEdit={handleStartCanvasEdit}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#F0F9FF] text-[#0F172A]">
      {/* Top Navigation Bar - Pico Sky */}
      <header className="min-h-14 py-1.5 px-3 lg:px-4 bg-[#0294DC] border-b border-[#0284C7] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 shrink-0 z-30 shadow-sm">
        <div className="flex items-center gap-2 lg:gap-3 min-w-0">
          <button
            onClick={() =>
              navigateTo(
                isTeacherMode || classroomSession.role === 'teacher'
                  ? 'teacher-landing'
                  : 'student-landing'
              )
            }
            title="홈(랜딩 페이지)으로 이동"
            className="flex items-center gap-2 text-left hover:opacity-90 transition-opacity shrink-0"
          >
            <PicoLogo className="w-8 h-8 shrink-0" />
            <div className="hidden sm:block">
              <h1 className="text-sm font-extrabold text-white leading-tight whitespace-nowrap">
                피코 클래스
              </h1>
              <p className="text-[10px] text-sky-100/90 max-w-[140px] truncate">
                {activeSchedule
                  ? `${activeSchedule.schoolName} · ${activeSchedule.date}`
                  : 'Physical Coding Class'}
              </p>
            </div>
          </button>

          <div className="hidden sm:block h-6 w-px bg-white/25 mx-0.5 shrink-0" />

          {/* Lesson Selector */}
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-4 h-4 text-sky-100 shrink-0 hidden md:block" />
            <select
              value={currentLessonId}
              aria-label="수업 모듈 선택"
              title="수업 모듈 선택"
              onChange={(e) => handleSelectLesson(e.target.value)}
              className="max-w-[175px] md:max-w-[220px] xl:max-w-[280px] truncate bg-[#0369A1]/55 hover:bg-[#0369A1]/75 border border-white/25 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-white/70 transition-colors cursor-pointer"
            >
              {visibleFlowLessons.map((l, lIdx) => {
                const isPast = lIdx >= 0 && lIdx < currentLessonIndex;
                const isLockedPast = !canNavigateFreely && isPast;
                return (
                  <option
                    key={l.id}
                    value={l.id}
                    disabled={isLockedPast}
                    className={isLockedPast ? 'bg-slate-100 text-slate-400' : 'bg-white text-[#0F172A]'}
                  >
                    {l.courseName ? `[${l.courseName}] ` : ''}
                    {l.title}
                    {isLockedPast
                      ? ' (완료 · 잠금)'
                      : isPast && canNavigateFreely
                      ? ' (복습 열람)'
                      : l.enabledInFlow === false
                      ? ' (숨김)'
                      : ''}
                  </option>
                );
              })}
            </select>
            {nextLesson && (
              <button
                onClick={() => handleSelectLesson(nextLesson.id)}
                title={`기존 배선을 유지한 채 [${nextLesson.title}] 부품을 추가합니다`}
                className="flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span className="hidden xl:inline">다음 단계</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Run/Stop Simulation + Hardware + Classroom + Mode */}
        <div className="flex items-center gap-1.5 lg:gap-2 shrink-0 flex-wrap">
          {!sim.isRunning ? (
            <button
              onClick={startSimulation}
              className="flex items-center gap-1.5 px-3 lg:px-4 py-1.5 rounded-lg bg-[#2DD48F] hover:bg-[#22C581] text-[#0F172A] font-bold text-xs shadow-sm transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              코드 실행
            </button>
          ) : (
            <button
              onClick={() => stopSimulation()}
              className="flex items-center gap-1.5 px-3 lg:px-4 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs shadow-sm transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              실행 정지
            </button>
          )}

          <button
            onClick={() => setHardwareModalOpen(true)}
            title="보드 USB 연결 · 브릿지(.hex) 설치 · 핀 테스트"
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              bridgeStatus === 'connected-bridge'
                ? 'bg-[#2DD48F] border-emerald-300 text-[#0F172A] font-bold hover:bg-[#22C581]'
                : bridgeStatus === 'connected-no-bridge'
                ? 'bg-[#FBBF24] border-amber-300 text-[#0F172A] font-bold hover:bg-amber-400'
                : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {bridgeStatus === 'connected-bridge'
                ? '보드 연결됨'
                : bridgeStatus === 'connected-no-bridge'
                ? '브릿지 설치'
                : '보드 연결'}
            </span>
          </button>

          {classroomSession.role === 'student' ? (
            <div
              title={`수업 교실 ${classroomSession.roomCode} 참여 중`}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border font-bold text-xs whitespace-nowrap ${
                classroomSession.isConnected
                  ? 'bg-white/95 border-white text-[#0284C7]'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  classroomSession.isConnected
                    ? 'text-emerald-500 animate-pulse'
                    : 'text-amber-500'
                }`}
              />
              <span className="hidden md:inline">
                {classroomSession.studentName
                  ? `${classroomSession.studentId} ${classroomSession.studentName}`
                  : `학번 ${classroomSession.studentId}`}{' '}
                · 교실 {classroomSession.roomCode}
                {!classroomSession.isConnected && ' · 재연결 중'}
              </span>
            </div>
          ) : isDemoPreview && !teacherAuth ? null : (
            <>
              <button
                onClick={() => setClassroomModalOpen(true)}
                title={
                  classroomSession.role === 'teacher'
                    ? '실시간 학생 현황 대시보드 열기'
                    : '실시간 수업 교실 열기'
                }
                aria-label={
                  classroomSession.role === 'teacher'
                    ? `학생 현황 대시보드 (교실 ${classroomSession.roomCode})`
                    : '실시간 수업 교실 열기'
                }
                className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  classroomSession.role === 'teacher'
                    ? isDemoLive
                      ? 'bg-rose-500 border-rose-400 text-white font-bold hover:bg-rose-600'
                      : 'bg-emerald-600 border-emerald-400 text-white font-bold hover:bg-emerald-700'
                    : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                }`}
              >
                <Radio
                  className={`w-3.5 h-3.5 ${
                    classroomSession.isConnected ? 'text-[#2DD48F] animate-pulse' : ''
                  }`}
                />
                <span className="hidden md:inline">
                  {classroomSession.role === 'teacher'
                    ? `학생 현황 (${
                        Object.values(liveStudents).filter(
                          (s) =>
                            s.eventType !== 'leave' &&
                            headerNowTick - s.updatedAt <= STUDENT_OFFLINE_THRESHOLD_MS
                        ).length
                      }명 · ${classroomSession.roomCode})`
                    : '실시간 수업'}
                </span>
              </button>
              {classroomSession.role === 'teacher' && (
                <button
                  onClick={() => handleToggleDemoLive(!isDemoLive)}
                  title={
                    isDemoLive
                      ? '클릭하면 학생 화면을 [실습 / 미션 시간]으로 전환합니다 (대시보드 연결 유지)'
                      : '클릭하면 [시연 방송 ON]으로 전환해 단계 이동을 학생에게 동기화합니다'
                  }
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap ${
                    isDemoLive
                      ? 'bg-white text-rose-600 border-white hover:bg-rose-50'
                      : 'bg-white/15 text-white border-white/30 hover:bg-white/25'
                  }`}
                >
                  {isDemoLive ? '● 시연 중' : '🛠 실습 시간'}
                </button>
              )}
            </>
          )}

          {classroomSession.role !== 'student' && (
            <button
              onClick={() => {
                if (!teacherAuth) {
                  setTeacherLoginOpen(true);
                  return;
                }
                setIsTeacherMode((v) => !v);
              }}
              aria-pressed={isTeacherMode && Boolean(teacherAuth)}
              aria-label={
                !teacherAuth
                  ? '강사 로그인'
                  : isTeacherMode
                  ? '선생님 모드 켜짐 (클릭하여 학생 화면 미리보기)'
                  : '학생 화면 미리보기 중 (클릭하여 선생님 모드로 전환)'
              }
              title={
                !teacherAuth
                  ? '강사 로그인'
                  : isTeacherMode
                  ? '선생님 모드 ON — 클릭하면 학생 화면 미리보기로 전환'
                  : '학생 화면 미리보기 중 — 클릭하면 선생님 모드로 전환'
              }
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                isTeacherMode && teacherAuth
                  ? 'bg-[#FBBF24] border-amber-300 text-[#0F172A] font-bold hover:bg-amber-400'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span className="hidden lg:inline">
                {!teacherAuth
                  ? '강사 로그인'
                  : isTeacherMode
                  ? '선생님 모드 ON'
                  : '학생 화면 미리보기'}
              </span>
            </button>
          )}

          <button
            onClick={() => setShowRightPanel((v) => !v)}
            title={showRightPanel ? '시뮬레이션·코드 패널 숨기기' : '시뮬레이션·코드 패널 열기'}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              showRightPanel
                ? 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                : 'bg-white border-white text-[#0284C7] font-bold hover:bg-sky-50'
            }`}
          >
            {showRightPanel ? (
              <>
                <PanelRightClose className="w-4 h-4" />
                <span className="hidden xl:inline">패널 숨기기</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="w-4 h-4" />
                패널 열기
              </>
            )}
          </button>
        </div>
      </header>

      {/* Student Live Classroom Status Banner (read-only: controlled solely by teacher broadcast state) */}
      {classroomSession.role === 'student' && (
        <div
          className={`px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 transition-colors ${
            !classroomSession.isConnected
              ? 'bg-amber-50 border-amber-300'
              : teacherDemoLive
              ? 'bg-rose-50/90 border-rose-200'
              : 'bg-[#E0F5FE]/85 border-[#02A2EC]/25'
          }`}
        >
          <div className="flex items-center gap-2 text-[#0F172A]">
            <span className="font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0284C7] font-bold">
              교실 {classroomSession.roomCode}
            </span>
            {!classroomSession.isConnected ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500 text-white font-bold text-[11px]">
                <Loader2 className="w-3 h-3 animate-spin" />
                연결 끊김 · 자동 재연결 중...
              </span>
            ) : teacherDemoLive ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-500 text-white font-bold text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                선생님 시연 중
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#02A2EC] text-white font-bold text-[11px]">
                <Wrench className="w-3 h-3" />
                학생 실습 / 미션 시간
              </span>
            )}
            <span className="text-slate-700 font-medium hidden sm:inline">
              {!classroomSession.isConnected
                ? '인터넷 연결이 끊어졌습니다. 복구되면 자동으로 다시 연결되며, 작업 내용은 이 기기에 임시 저장됩니다.'
                : teacherDemoLive
                ? '선생님이 다음 단계로 넘어가면 내 회로·코드를 유지한 채 함께 이동합니다.'
                : '미션과 프로젝트 기록은 다음 단계 이동 시 자동으로 저장됩니다.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {autoSaveNotice && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-semibold text-[11px]">
                <CheckCircle2 className="w-3 h-3" />
                {autoSaveNotice}
              </span>
            )}
            {isProjectLesson(currentLesson) && (() => {
              const isSaved = savedLessonIds.includes(currentLesson.id);
              const savedSig = savedWorkSignatureByLesson[currentLesson.id];
              const currentSig = buildWorkSignature(
                parts,
                wires,
                code,
                quizAnswers,
                cropResearch,
                projectReflection
              );
              const hasUnsavedChanges = isSaved && Boolean(savedSig) && savedSig !== currentSig;
              return (
                <button
                  disabled={isSavingProject}
                  onClick={() => {
                    setProjectCompleteModalOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-bold shadow-sm transition-colors ${
                    isSavingProject
                      ? 'bg-emerald-400 text-white cursor-wait'
                      : hasUnsavedChanges
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : isSaved
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  }`}
                >
                  {isSavingProject ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      저장 중...
                    </>
                  ) : hasUnsavedChanges ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      변경됨 · 다시 저장
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isSaved ? '프로젝트 완료 저장됨 ✓' : '프로젝트 완료 저장'}
                    </>
                  )}
                </button>
              );
            })()}
            <button
              onClick={() => {
                handleLeaveRoom();
                navigateTo('student-landing');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-medium transition-colors"
            >
              <LogOut className="w-3 h-3" />
              교실 나가기
            </button>
          </div>
        </div>
      )}

      {/* Canvas Circuit Authoring Bar (when editing a module's initial/answer circuit from Studio) */}
      {canvasEditSession && (() => {
        const editingLesson = lessons.find((l) => l.id === canvasEditSession.lessonId);
        const isAnswer = canvasEditSession.mode === 'answer';
        return (
          <div
            className={`px-4 py-2 border-b flex items-center justify-between gap-3 text-xs shrink-0 ${
              isAnswer
                ? 'bg-[#0284C7] text-white border-[#0369A1]'
                : 'bg-amber-50 text-amber-950 border-amber-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-full font-bold text-[11px] shrink-0 ${
                  isAnswer ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-900'
                }`}
              >
                {isAnswer ? '정답 회로 편집 중' : '시작 회로 편집 중'}
              </span>
              <span className="font-bold truncate">{editingLesson?.title || '모듈'}</span>
              <span className={`hidden md:inline ${isAnswer ? 'text-sky-100' : 'text-amber-800'}`}>
                —{' '}
                {isAnswer
                  ? '캔버스에서 완성 배선을 연결한 뒤 저장하면 자동 채점 규칙이 함께 생성됩니다.'
                  : '학생이 모듈을 열었을 때 미리 놓여 있을 부품과 초기 배선을 구성하세요.'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleSaveCanvasEdit}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold shadow-sm transition-colors ${
                  isAnswer
                    ? 'bg-white hover:bg-sky-50 text-[#0284C7]'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                저장하고 스튜디오로 돌아가기
              </button>
              <button
                onClick={handleCancelCanvasEdit}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  isAnswer
                    ? 'bg-white/15 hover:bg-white/25 text-white'
                    : 'bg-white hover:bg-amber-100 text-amber-900 border border-amber-300'
                }`}
              >
                취소
              </button>
            </div>
          </div>
        );
      })()}

      {/* Student Circuit Inspection Banner (teacher viewing a saved student snapshot) */}
      {inspectingStudent && (
        <div className="px-4 py-1.5 border-b bg-indigo-600 border-indigo-700 text-white flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 font-bold text-[11px] shrink-0">
              <Eye className="w-3 h-3" />
              학생 회로 열람 중
            </span>
            <span className="font-bold truncate">
              {inspectingStudent.record.student_name &&
              inspectingStudent.record.student_name !== '미입력'
                ? `${inspectingStudent.record.student_id} ${inspectingStudent.record.student_name}`
                : inspectingStudent.record.student_id}
            </span>
            <span className="text-indigo-100 truncate hidden sm:inline">
              · {inspectingStudent.record.lesson_title} ·{' '}
              {inspectingStudent.record.has_short_circuit
                ? '합선'
                : `${inspectingStudent.record.score}%`}{' '}
              ({new Date(inspectingStudent.record.created_at).toLocaleTimeString('ko-KR')})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleExitInspectStudentCircuit(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold transition-colors"
            >
              대시보드로 돌아가기
            </button>
            <button
              type="button"
              onClick={() => handleExitInspectStudentCircuit(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-indigo-50 text-indigo-700 font-bold shadow-sm transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              내 시연 회로로 복귀
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {showPartsSidebar && (
          <PartsSidebar
            availablePartTypes={currentLesson.availablePartTypes}
            customParts={customParts}
            isTeacherMode={isTeacherMode}
            parts={parts}
            moduleType={currentLesson.moduleType}
            onToggleCollapse={() => setShowPartsSidebar(false)}
            onAddPart={handleAddPart}
            onImportFzpz={handleImportFzpz}
            onToggleAvailablePart={handleToggleAvailablePart}
          />
        )}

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
          onClearWires={() => {
            pushHistory();
            setWires([]);
            wiresRef.current = [];
            stopSimulation();
          }}
          onCommitHistory={pushHistory}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAutoWireAnswer={handleAutoWireAnswer}
          showAutoWire={true}
          isTeacherMode={isTeacherMode}
          initialPartsCount={currentLesson.initialParts.length}
          isPartsCollapsed={!showPartsSidebar}
          onRequestExpandParts={() => setShowPartsSidebar(true)}
        />

        {showRightPanel && (
          <RightPanel
            lesson={currentLesson}
            parts={parts}
            code={code}
            onCodeChange={handleCodeChange}
            validation={validation}
            codeMatch={codeMatch}
            sim={sim}
            stepRecords={stepRecords}
            stashedNewStepCode={stashedStepCodeByLesson[currentLesson.id] ?? null}
            hasUncarriedNotice={uncarriedCodeLessonId === currentLesson.id}
            onApplyPreviousStepCode={handleApplyPreviousStepCode}
            onRestoreStashedStepCode={handleRestoreStashedStepCode}
            isTeacherMode={isTeacherMode}
            onSoilMoistureChange={(percent) => {
              setSim((prev) => ({
                ...prev,
                soilMoisturePercent: percent,
                soilAnalogRaw: moistureToAnalog(percent),
              }));
            }}
            onClearLogs={() => setSim((prev) => ({ ...prev, serialLogs: [] }))}
            onCaptureAnswerCircuit={handleCaptureAnswerCircuit}
            onSaveAsAnswerCircuit={handleSaveAsAnswerCircuit}
            onCopyShareLink={handleCopyShareLink}
            onOpenLessonStudio={handleOpenLessonStudio}
            onExportLessonJson={handleExportLessonJson}
            onImportLessonJson={handleImportLessonJson}
            quizAnswers={quizAnswers}
            onSelectQuizAnswer={(qId, optIdx) =>
              setQuizAnswers((prev) => ({ ...prev, [qId]: optIdx }))
            }
            crop={cropProfile}
            onCropChange={setCropProfile}
            cropGrowth={cropGrowth}
            onResetCropGrowth={() => setCropGrowth(20)}
            autoEvaporate={autoEvaporate}
            onToggleAutoEvaporate={() => setAutoEvaporate((v) => !v)}
            enabledModules={activeSchedule?.enabledModules}
            cropResearch={cropResearch}
            onCropResearchChange={handleCropResearchChange}
            projectReflection={projectReflection}
            onProjectReflectionChange={handleProjectReflectionChange}
            leftSidebarWidth={showPartsSidebar ? 256 : 0}
          />
        )}
      </div>

      {/* Global Floating Toast */}
      {floatingToast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
            floatingToast.kind === 'success'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : floatingToast.kind === 'warning'
              ? 'bg-amber-500 border-amber-400 text-[#0F172A]'
              : floatingToast.kind === 'error'
              ? 'bg-rose-600 border-rose-500 text-white'
              : 'bg-[#0F172A] border-slate-700 text-white'
          }`}
        >
          {floatingToast.kind === 'error' || floatingToast.kind === 'warning' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{floatingToast.message}</span>
        </div>
      )}

      <ProjectCompleteModal
        isOpen={projectCompleteModalOpen && isProjectLesson(currentLesson)}
        onClose={() => {
          if (!isSavingProject) setProjectCompleteModalOpen(false);
        }}
        lesson={currentLesson}
        validation={validation}
        quizCorrect={(currentLesson.quiz || []).filter((q) => quizAnswers[q.id] === q.answerIndex).length}
        quizTotal={(currentLesson.quiz || []).length}
        cropResearch={cropResearch}
        onCropResearchChange={handleCropResearchChangeWithHeader}
        projectReflection={projectReflection}
        onProjectReflectionChange={handleProjectReflectionChange}
        isSaving={isSavingProject}
        onConfirmSave={async () => {
          const ok = await saveStudentStepSnapshot('본인완료', currentLesson);
          if (ok) {
            setProjectCompleteModalOpen(false);
          }
        }}
      />

      <HardwareBridgeModal
        isOpen={hardwareModalOpen}
        onClose={() => setHardwareModalOpen(false)}
        bridge={bridgeRef.current}
        status={bridgeStatus}
        statusMessage={bridgeMessage}
        syncWithWebCode={syncRealHardware}
        onToggleSyncWithWebCode={setSyncRealHardware}
      />

      <TeacherLoginModal
        isOpen={teacherLoginOpen}
        onClose={() => {
          setTeacherLoginOpen(false);
          setPendingOpenStudioAfterLogin(false);
        }}
        onLoggedIn={(sess) => {
          setTeacherAuth(sess);
          setIsDemoPreview(false);
          setIsTeacherMode(true);
          if (pendingOpenStudioAfterLogin) {
            setLessonStudioOpen(true);
            setPendingOpenStudioAfterLogin(false);
          }
        }}
      />

      {classroomSession.role !== 'student' && !(isDemoPreview && !teacherAuth) && (
        <ClassroomModal
          isOpen={classroomModalOpen}
          onClose={() => setClassroomModalOpen(false)}
          session={classroomSession}
          teacherAuth={teacherAuth}
          onOpenTeacherLogin={() => setTeacherLoginOpen(true)}
          isDemoLive={isDemoLive}
          liveStudents={liveStudents}
          lessons={lessons}
          currentLessonId={currentLessonId}
          onToggleDemoLive={handleToggleDemoLive}
          onCollectStudentRecords={handleCollectStudentRecords}
          onStartTeacherRoom={handleStartTeacherRoom}
          onJoinStudentRoom={handleJoinStudentRoom}
          onLeaveRoom={handleLeaveRoom}
          onSubmitWork={handleSubmitStudentWork}
          onInspectStudentCircuit={handleInspectStudentCircuit}
          currentScore={validation.score}
          currentLessonTitle={currentLesson.title}
        />
      )}

      <LessonStudioModal
        isOpen={lessonStudioOpen && Boolean(teacherAuth)}
        onClose={() => {
          setLessonStudioOpen(false);
          setStudioReturnContext(null);
        }}
        lessons={lessons}
        schedules={schedules}
        activeScheduleId={activeScheduleId}
        currentLessonId={currentLesson.id}
        onSelectLesson={handleSelectLesson}
        onUpdateLessons={setLessons}
        onUpdateSchedules={setSchedules}
        onActivateSchedule={handleActivateSchedule}
        initialStudioMode={studioReturnContext?.mode}
        initialSectionTab={studioReturnContext?.sectionTab}
        initialEditingLessonId={studioReturnContext?.editingLessonId}
        statusBanner={studioReturnContext?.statusBanner}
        onClearStatusBanner={() =>
          setStudioReturnContext((prev) => (prev ? { ...prev, statusBanner: null } : null))
        }
        currentEditorCode={code}
        onStartCanvasEdit={handleStartCanvasEdit}
      />
    </div>
  );
}
