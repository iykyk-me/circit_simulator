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
} from 'lucide-react';
import { DEFAULT_LESSONS } from './data/lessons';
import { ClassSchedule, CropProfile, Lesson, PartDefinition, PlacedPart, SimulationState, StepRecord, Wire } from './types/circuit';
import { CROP_PRESETS } from './data/crops';
import { getPartDefinition } from './parts/catalog';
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
  composeCumulativeCode,
  evaluateStepRecord,
  isSaveTargetLessonId,
  summarizeCodeDiff,
} from './engine/codeComposer';
import { PartsSidebar } from './components/PartsSidebar';
import { CircuitCanvas, WIRE_COLORS } from './components/CircuitCanvas';
import { RightPanel } from './components/RightPanel';
import { ClassroomModal, ClassroomSession } from './components/ClassroomModal';
import { LessonStudioModal, StudioSectionTab } from './components/LessonStudioModal';
import { LandingPage } from './components/LandingPage';
import { StudentLandingPage } from './components/StudentLandingPage';
import { TeacherLoginModal } from './components/TeacherLoginModal';
import { HardwareBridgeModal } from './components/HardwareBridgeModal';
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

interface SavedStudentSessionState {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
  stepStarterCode: string;
  stepRecords: Record<string, StepRecord>;
  updatedAt: number;
}

function getStudentStateKey(roomCode: string, studentId: string): string {
  return `${STUDENT_STATE_STORAGE_PREFIX}${roomCode}:${studentId}`;
}

function loadSavedStudentState(roomCode: string, studentId: string): SavedStudentSessionState | null {
  try {
    const raw = sessionStorage.getItem(getStudentStateKey(roomCode, studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStudentSessionState;
    return parsed?.lessonId ? parsed : null;
  } catch {
    return null;
  }
}

function persistStudentState(
  roomCode: string,
  studentId: string,
  state: SavedStudentSessionState
) {
  try {
    sessionStorage.setItem(getStudentStateKey(roomCode, studentId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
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

const LESSONS_STORAGE_KEY = 'smartfarm_lessons_3session_v8';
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
    memo: '아두이노 시작하기 + 빨간 LED + 미션 1(초록) + 미션 2(노랑)',
    lessonIds: [
      'mod02-arduino-start',
      'mod03-1-red-led',
      'mod03-2-green-led',
      'mod03-3-yellow-led',
    ],
  },
];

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
          return parsed;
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
        // Ensure mod03-3-yellow-led exists if cloud workspace predates mission 1/2 split, and never auto-wire default lessons
        const cloudLessons = res.lessons.map((l) => {
          const isDefault = DEFAULT_LESSONS.some((d) => d.id === l.id);
          return isDefault ? { ...l, initialWires: undefined } : l;
        });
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
  const [classroomModalOpen, setClassroomModalOpen] = useState<boolean>(false);
  const [hardwareModalOpen, setHardwareModalOpen] = useState<boolean>(false);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('disconnected');
  const [bridgeMessage, setBridgeMessage] = useState<string>('');
  const [syncRealHardware, setSyncRealHardware] = useState<boolean>(true);
  const bridgeRef = useRef<PicoSerialBridge | null>(null);
  if (!bridgeRef.current) {
    bridgeRef.current = new PicoSerialBridge((st, msg) => {
      setBridgeStatus(st);
      if (msg !== undefined) setBridgeMessage(msg);
    });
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
  const [teacherDemoLive, setTeacherDemoLive] = useState<boolean>(true);
  const [liveStudents, setLiveStudents] = useState<Record<string, StudentLiveStatus>>({});
  const [autoSaveNotice, setAutoSaveNotice] = useState<string | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const channelRef = useRef<ClassroomRealtimeChannel | null>(null);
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
  const currentLessonIdRef = useRef(currentLessonId);
  currentLessonIdRef.current = currentLessonId;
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
  const stopSimulationRef = useRef<() => void>(() => {});
  const transitionToLessonRef = useRef<
    (targetLessonId: string, trigger: 'self' | 'teacher' | 'sync') => void
  >(() => {});
  const saveSnapshotRef = useRef<
    (triggerLabel: '본인이동' | '강사전환' | '일괄수집' | '본인완료', lessonOverride?: Lesson) => Promise<void>
  >(async () => {});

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
    if (channelRef.current) {
      channelRef.current.disconnect();
      channelRef.current = null;
    }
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
        eventType,
        updatedAt: Date.now(),
      });
    },
    []
  );

  // Persist student's latest workspace in sessionStorage so rejoin/refresh keeps wiring & code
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
  ]);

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
        lessonId: currentLessonIdRef.current,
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
    setLiveStudents({});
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
          // Late joiner or rejoining student: immediately reply with teacher's current module & broadcast mode
          if (status.eventType === 'join') {
            ch.broadcastTeacherState({
              lessonId: currentLessonIdRef.current,
              isDemoLive: isDemoLiveRef.current,
              reason: 'sync_reply',
              updatedAt: Date.now(),
            });
          }
        },
      },
      (connected) => {
        setClassroomSession((prev) => ({ ...prev, isConnected: connected }));
        if (connected) {
          ch.broadcastTeacherState({
            lessonId: currentLessonIdRef.current,
            isDemoLive: isDemoLiveRef.current,
            reason: 'room_open',
            updatedAt: Date.now(),
          });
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

  const handleJoinStudentRoom = (roomCode: string, studentId: string, studentName: string) => {
    disconnectChannel();
    setIsTeacherMode(false);
    setClassroomModalOpen(false);
    setTeacherDemoLive(true);

    // Restore previous session work if student left/refreshed and came back
    const saved = loadSavedStudentState(roomCode, studentId);
    if (saved) {
      if (lessonsRef.current.some((l) => l.id === saved.lessonId)) {
        setCurrentLessonId(saved.lessonId);
        currentLessonIdRef.current = saved.lessonId;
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
    }

    const sendJoin = () => {
      const lesson =
        lessonsRef.current.find((l) => l.id === currentLessonIdRef.current) ||
        currentLessonRef.current;
      const val = validateCircuit(
        partsRef.current,
        wiresRef.current,
        lesson.rules,
        customPartsRef.current
      );
      const diff = summarizeCodeDiff(stepStarterCodeRef.current, codeRef.current);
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
        eventType: 'join',
        updatedAt: Date.now(),
      });
    };

    const ch = new ClassroomRealtimeChannel(
      roomCode,
      {
        onTeacherState: (payload: TeacherStatePayload) => {
          setTeacherDemoLive(payload.isDemoLive);
          // Late join / rejoin sync ALWAYS moves student to teacher's active module (even if demo broadcast is OFF).
          // During class, when teacher is actively broadcasting (isDemoLive=true), lesson changes force-move all students.
          const shouldMove =
            payload.lessonId &&
            payload.lessonId !== currentLessonIdRef.current &&
            (payload.reason === 'sync_reply' ||
              payload.reason === 'room_open' ||
              (payload.reason === 'lesson_change' && payload.isDemoLive));

          if (shouldMove) {
            const trigger = payload.reason === 'lesson_change' ? 'teacher' : 'sync';
            transitionToLessonRef.current(payload.lessonId, trigger);
          }
        },
        onCollectRequest: (req) => {
          const lesson = currentLessonRef.current;
          if (!req.onlySaveTargets || isSaveTargetLessonId(lesson.id)) {
            void saveSnapshotRef.current('일괄수집', lesson);
          }
        },
      },
      (connected) => {
        setClassroomSession((prev) => ({ ...prev, isConnected: connected }));
        if (connected) {
          sendJoin();
          // Second join ping shortly after connect in case Phoenix phx_join completes async
          window.setTimeout(sendJoin, 900);
        }
      }
    );
    channelRef.current = ch;
    const nextSession: ClassroomSession = {
      role: 'student',
      roomCode,
      studentId,
      studentName,
      isConnected: false,
    };
    classroomSessionRef.current = nextSession;
    setClassroomSession(nextSession);
    ch.connect();
  };

  const handleLeaveRoom = () => {
    if (classroomSessionRef.current.role === 'student') {
      emitStudentStatus('leave');
    }
    disconnectChannel();
    setLiveStudents({});
    setIsDemoLive(true);
    setTeacherDemoLive(true);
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
    ) => {
      const sess = classroomSessionRef.current;
      if (sess.role !== 'student') return;

      const targetLesson = lessonOverride || currentLessonRef.current;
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

      const crop = cropProfileRef.current;
      const summaryParts = [
        `[${triggerLabel}]`,
        `[${targetLesson.title}] 회로 완성도 ${val.score}%(${val.passedRules}/${val.totalRules})${val.hasShortCircuit ? ' [합선]' : ''}`,
        `코드변경 ${diff.changedCount}줄`,
        quizTotal > 0 ? `퀴즈 ${quizCorrect}/${quizTotal}(${quizScore}%)` : null,
        targetLesson.id === 'mod07-my-crop-project'
          ? `작물 '${crop.name}'(${crop.soilMoistureMin}~${crop.soilMoistureMax}%, 성장도 ${cropGrowthRef.current}%)`
          : null,
        `시뮬레이션 ${simRunsRef.current}회, 수준 '${rubricLevel}'.`,
      ].filter(Boolean);

      const diffNote = `[${triggerLabel}] ${diff.summary}`;

      const res = await submitStudentRecord({
        room_code: sess.roomCode || 'DEFAULT',
        student_id: sess.studentId || '00000',
        student_name: sess.studentName || '미입력',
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
        reflection: diffNote,
        code: currentCode,
        parts_json: currentParts,
        wires_json: currentWires,
      });

      if (res.ok) {
        showAutoSaveToast(`자동 저장 완료 (${targetLesson.title.split('.')[0]} · ${triggerLabel})`);
      }
    },
    [showAutoSaveToast]
  );

  saveSnapshotRef.current = saveStudentStepSnapshot;

  const handleSubmitStudentWork = async (_reflection: string) => {
    await saveStudentStepSnapshot('본인이동');
    return { ok: true, mode: 'local' as const };
  };

  const handleInspectStudentCircuit = (record: StudentSubmissionRecord) => {
    stopSimulation();
    if (lessons.some((l) => l.id === record.lesson_id)) {
      setCurrentLessonId(record.lesson_id);
    }
    if (Array.isArray(record.parts_json)) setParts(record.parts_json);
    if (Array.isArray(record.wires_json)) setWires(record.wires_json);
    if (typeof record.code === 'string') setCode(record.code);
  };

  const handleActivateSchedule = (schedule: ClassSchedule) => {
    setActiveScheduleId(schedule.id);
    const firstId = schedule.lessonIds[0];
    if (firstId) {
      const firstLesson = lessons.find((l) => l.id === firstId);
      if (firstLesson) {
        stopSimulation();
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

  // Core lesson transition used by both self navigation and teacher forced/late-join sync.
  // Keeps existing student wires strictly intact, adds missing parts across jumped steps,
  // preserves mission code edits via composeCumulativeCode, and auto-saves mission/project steps.
  const transitionToLesson = useCallback(
    (lessonId: string, trigger: 'self' | 'teacher' | 'sync') => {
      const allLessons = lessonsRef.current;
      const next = allLessons.find((l) => l.id === lessonId);
      if (!next) return;

      const curr = currentLessonRef.current;
      if (curr.id === next.id) return;

      const currIdx = allLessons.findIndex((l) => l.id === curr.id);
      const nextIdx = allLessons.findIndex((l) => l.id === next.id);

      // Self navigation stays forward-only during class; teacher/sync follows teacher's active module
      if (trigger === 'self' && nextIdx !== -1 && currIdx !== -1 && nextIdx <= currIdx) {
        return;
      }

      stopSimulationRef.current();

      const currentCode = codeRef.current;
      const currentStarter = stepStarterCodeRef.current;
      const currVal = validateCircuit(
        partsRef.current,
        wiresRef.current,
        curr.rules,
        customPartsRef.current
      );

      // 1. Auto-save mission & final project steps to DB when leaving them
      if (
        classroomSessionRef.current.role === 'student' &&
        trigger !== 'sync' &&
        isSaveTargetLessonId(curr.id)
      ) {
        const label = trigger === 'teacher' ? '강사전환' : '본인이동';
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

      // 3. Keep existing parts and add missing parts introduced between current and target module
      const rangeStart = nextIdx > currIdx && currIdx >= 0 ? currIdx + 1 : 0;
      const rangeEnd = nextIdx >= 0 ? nextIdx : 0;
      const rangeLessons =
        nextIdx > currIdx
          ? allLessons.slice(rangeStart, rangeEnd + 1)
          : allLessons.slice(0, rangeEnd + 1);

      setParts((prevParts) => {
        const existingIds = new Set(prevParts.map((p) => p.id));
        const existingTypes = new Set(prevParts.map((p) => p.type));
        const additions: PlacedPart[] = [];
        for (const l of rangeLessons) {
          for (const np of l.initialParts) {
            if (!existingIds.has(np.id) && !existingTypes.has(np.type)) {
              existingIds.add(np.id);
              existingTypes.add(np.type);
              additions.push({ ...np });
            }
          }
        }
        return additions.length > 0 ? [...prevParts, ...additions] : prevParts;
      });
      // 4. Keep student's wires strictly as-is (never auto-wire or wipe)

      // 5. Compose cumulative code (required modules accumulate; mission edits & constants preserved)
      const nextCode = composeCumulativeCode(next, currentCode, updatedRecords);
      setCurrentLessonId(next.id);
      currentLessonIdRef.current = next.id;
      setCode(nextCode);
      codeRef.current = nextCode;
      setStepStarterCode(nextCode);
      stepStarterCodeRef.current = nextCode;
    },
    [saveStudentStepSnapshot]
  );

  transitionToLessonRef.current = transitionToLesson;

  // Switch lesson: forward-only during class; broadcast to students when teacher is in demo-live mode.
  const handleSelectLesson = (lessonId: string) => {
    const nextIdx = visibleFlowLessons.findIndex((l) => l.id === lessonId);
    if (nextIdx === -1 || nextIdx <= currentLessonIndex) return;
    transitionToLesson(lessonId, 'self');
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

  const stopSimulation = useCallback(() => {
    runIdRef.current += 1;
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
      runtimeError: null,
      codeErrors: [],
    }));
  }, []);
  stopSimulationRef.current = stopSimulation;

  const startSimulation = () => {
    stopSimulation();
    simRunsRef.current += 1;

    if (validation.hasShortCircuit) {
      setSim((prev) => ({
        ...prev,
        runtimeError: '⚠️ 합선(단락)이 감지되어 시뮬레이션을 시작할 수 없습니다. 5V와 GND 배선을 확인하세요!',
      }));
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
    pushHistory();
    const id = `${partType}-${Date.now().toString(36)}`;
    const isResistor = partType === 'resistor-220';
    const ohms = isResistor ? Math.max(1, options?.resistanceOhms ?? 220) : undefined;
    const formatOhms = (v: number) =>
      v >= 1000 ? `${Number((v / 1000).toFixed(2))}kΩ` : `${Number(v.toFixed(1))}Ω`;
    setParts((prev) => [
      ...prev,
      {
        id,
        type: partType,
        label: isResistor && ohms ? `저항 ${formatOhms(ohms)}` : def.name,
        x: 160 + (prev.length % 5) * 40,
        y: 120 + (prev.length % 4) * 35,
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
    setParts(currentLesson.initialParts.map((p) => ({ ...p })));
    setWires(currentLesson.answerWires.map((w) => ({ ...w })));
  };

  const handleImportFzpz = (partDef: PartDefinition) => {
    setCustomParts((prev) => [...prev, partDef]);
    setParts((prev) => [
      ...prev,
      {
        id: `${partDef.type}-${Date.now().toString(36)}`,
        type: partDef.type,
        label: partDef.name,
        x: 340,
        y: 180,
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
    setParts(targetLesson.initialParts.map((p) => ({ ...p })));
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
          initialParts: parts.map((p) => ({ ...p })),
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
    setLessons((prev) =>
      prev.map((l) =>
        l.id === currentLesson.id
          ? {
              ...l,
              initialParts: parts.map((p) => ({ ...p })),
              initialWires: wires.map((w) => ({ ...w })),
              answerWires: wires.map((w) => ({ ...w })),
              exampleCode: code,
            }
          : l
      )
    );
    alert('현재 캔버스의 부품 배치, 배선, 예제 코드가 이 단계의 기본 제공 회로로 저장되었습니다!');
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
      <StudentLandingPage
        initialRoomCode={initialRoomFromUrl}
        onJoinStudent={(rCode, sId, sName) => {
          handleJoinStudentRoom(rCode, sId, sName);
          navigateTo('workspace');
        }}
        onGoToTeacherPage={() => navigateTo('teacher-landing')}
      />
    );
  }

  if (viewMode === 'teacher-landing') {
    return (
      <>
        <LandingPage
          lessons={lessons}
          schedules={schedules}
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
          onActivateSchedule={(sched) => {
            if (!teacherAuth) {
              setTeacherLoginOpen(true);
              return;
            }
            setIsDemoPreview(false);
            handleActivateSchedule(sched);
            navigateTo('workspace');
          }}
          onGoToStudentPage={() => navigateTo('student-landing')}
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
              onChange={(e) => handleSelectLesson(e.target.value)}
              className="max-w-[175px] md:max-w-[220px] xl:max-w-[280px] truncate bg-[#0369A1]/55 hover:bg-[#0369A1]/75 border border-white/25 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-white/70 transition-colors cursor-pointer"
            >
              {visibleFlowLessons.map((l, lIdx) => {
                const isPast = lIdx >= 0 && lIdx < currentLessonIndex;
                return (
                  <option
                    key={l.id}
                    value={l.id}
                    disabled={isPast}
                    className={isPast ? 'bg-slate-100 text-slate-400' : 'bg-white text-[#0F172A]'}
                  >
                    {l.courseName ? `[${l.courseName}] ` : ''}
                    {l.title}
                    {isPast ? ' (완료 · 잠금)' : l.enabledInFlow === false ? ' (숨김)' : ''}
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
              onClick={stopSimulation}
              className="flex items-center gap-1.5 px-3 lg:px-4 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs shadow-sm transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              실행 정지
            </button>
          )}

          <button
            onClick={() => setHardwareModalOpen(true)}
            title="실물 하드웨어 USB 연결 · 브릿지(.hex) 설치 · 핀 테스트"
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
                ? '실물 연결됨'
                : bridgeStatus === 'connected-no-bridge'
                ? '브릿지 설치'
                : '실물 연결'}
            </span>
          </button>

          {classroomSession.role === 'student' ? (
            <div
              title={`수업 방 ${classroomSession.roomCode} 참여 중`}
              className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border bg-white/95 border-white text-[#0284C7] font-bold text-xs whitespace-nowrap"
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  classroomSession.isConnected ? 'text-emerald-500 animate-pulse' : 'text-slate-400'
                }`}
              />
              <span className="hidden md:inline">
                {classroomSession.studentName} · 방 {classroomSession.roomCode}
              </span>
            </div>
          ) : isDemoPreview && !teacherAuth ? null : (
            <>
              <button
                onClick={() => setClassroomModalOpen(true)}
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
                    ? `학생 현황 (${Object.values(liveStudents).filter((s) => s.eventType !== 'leave').length}명 · ${classroomSession.roomCode})`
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
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                isTeacherMode && teacherAuth
                  ? 'bg-[#FBBF24] border-amber-300 text-[#0F172A] font-bold hover:bg-amber-400'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span className="hidden xl:inline">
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
            teacherDemoLive
              ? 'bg-rose-50/90 border-rose-200'
              : 'bg-[#E0F5FE]/85 border-[#02A2EC]/25'
          }`}
        >
          <div className="flex items-center gap-2 text-[#0F172A]">
            <span className="font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0284C7] font-bold">
              방 {classroomSession.roomCode}
            </span>
            {teacherDemoLive ? (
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
              {teacherDemoLive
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
            {currentLesson.id === 'mod07-my-crop-project' && (
              <button
                onClick={() => {
                  void saveStudentStepSnapshot('본인완료', currentLesson);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-500 hover:bg-emerald-600 text-white font-bold shadow-sm transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                프로젝트 완료 저장
              </button>
            )}
            <button
              onClick={() => {
                handleLeaveRoom();
                navigateTo('student-landing');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-medium transition-colors"
            >
              <LogOut className="w-3 h-3" />
              방 나가기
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

      {/* Main Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        <PartsSidebar
          availablePartTypes={currentLesson.availablePartTypes}
          customParts={customParts}
          isTeacherMode={isTeacherMode}
          onAddPart={handleAddPart}
          onImportFzpz={handleImportFzpz}
          onToggleAvailablePart={handleToggleAvailablePart}
        />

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
          }}
          onCommitHistory={pushHistory}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAutoWireAnswer={handleAutoWireAnswer}
          showAutoWire={true}
        />

        {showRightPanel ? (
          <RightPanel
            lesson={currentLesson}
            parts={parts}
            code={code}
            onCodeChange={handleCodeChange}
            validation={validation}
            codeMatch={codeMatch}
            sim={sim}
            stepRecords={stepRecords}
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
          />
        ) : (
          <button
            onClick={() => setShowRightPanel(true)}
            title="시뮬레이션·회로 판별·코드 패널 열기"
            className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-1 px-2 py-4 rounded-l-xl bg-white hover:bg-slate-50 border border-r-0 border-slate-200 text-[#0284C7] shadow-lg text-xs font-semibold transition-colors"
            style={{ writingMode: 'vertical-rl' }}
          >
            <PanelRightOpen className="w-4 h-4 mb-1" />
            패널 열기
          </button>
        )}
      </div>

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
