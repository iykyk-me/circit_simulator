import { ClassSchedule, Lesson, PlacedPart, Wire } from '../types/circuit';
import { buildSchoolReportParts } from './projectReflection';

export interface ClassroomBroadcastPayload {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
  soilMoisturePercent: number;
  updatedAt: number;
}

export interface TeacherStatePayload {
  lessonId: string;
  isDemoLive: boolean;
  reason: 'lesson_change' | 'demo_toggle' | 'sync_reply' | 'room_open' | 'teacher_reconnect';
  targetStudentId?: string;
  updatedAt: number;
}

export interface StudentLiveStatus {
  studentId: string;
  studentName: string;
  lessonId: string;
  lessonTitle: string;
  score: number;
  passedRules: number;
  totalRules: number;
  hasShortCircuit: boolean;
  codeModified: boolean;
  codeChangedLines: number;
  isRunning: boolean;
  eventType: 'join' | 'update' | 'leave';
  updatedAt: number;
  quizCorrect?: number;
  quizTotal?: number;
  quizScore?: number;
  savedLessonIds?: string[];
  lastSavedAt?: number;
}

export interface CollectRequestPayload {
  requestedAt: number;
  onlySaveTargets?: boolean;
}

export interface ClassroomChannelCallbacks {
  onTeacherState?: (payload: TeacherStatePayload) => void;
  onStudentStatus?: (payload: StudentLiveStatus) => void;
  onCollectRequest?: (payload: CollectRequestPayload) => void;
  onLegacyCircuitSync?: (payload: ClassroomBroadcastPayload) => void;
  onReconnect?: () => void;
}

export interface StudentSubmissionRecord {
  id: string;
  room_code: string;
  student_id: string;
  student_name: string;
  lesson_id: string;
  lesson_title: string;
  score: number;
  passed_rules: number;
  total_rules: number;
  has_short_circuit: boolean;
  sim_runs: number;
  quiz_score: number;
  quiz_correct: number;
  quiz_total: number;
  rubric_level: '상' | '중' | '하';
  rubric_summary: string;
  reflection: string;
  code: string;
  parts_json: PlacedPart[];
  wires_json: Wire[];
  created_at: string;
}

const LOCAL_STORAGE_KEY = 'smartfarm_sim_submissions_v1';

export function getSupabaseConfig(): { url: string; anonKey: string; isConfigured: boolean } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  const url = envUrl.replace(/\/+$/, '');
  const anonKey = envKey;
  const isConfigured = Boolean(url.startsWith('http') && anonKey.length > 20);
  return { url, anonKey, isConfigured };
}

export interface TeacherAuthSession {
  email: string;
  mode: 'supabase' | 'pin';
  accessToken?: string;
}

const TEACHER_AUTH_KEY = 'pico_teacher_auth_v1';

export function getSavedTeacherAuth(): TeacherAuthSession | null {
  try {
    const raw = sessionStorage.getItem(TEACHER_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TeacherAuthSession;
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export function saveTeacherAuth(session: TeacherAuthSession | null) {
  if (!session) {
    sessionStorage.removeItem(TEACHER_AUTH_KEY);
  } else {
    sessionStorage.setItem(TEACHER_AUTH_KEY, JSON.stringify(session));
  }
}

/**
 * Authenticates an instructor against Supabase Auth (email + password)
 * using zero-dependency REST API (`/auth/v1/token?grant_type=password`).
 */
export async function signInTeacherWithSupabase(
  email: string,
  password: string
): Promise<{ ok: boolean; session?: TeacherAuthSession; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return {
      ok: false,
      error: 'Supabase가 아직 연결되지 않았습니다. 아래 [강사 PIN 로그인]을 이용해 주세요.',
    };
  }

  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok || !data?.access_token) {
      return {
        ok: false,
        error:
          data?.error_description ||
          data?.msg ||
          '이메일 또는 비밀번호가 올바르지 않습니다. (Supabase Authentication → Users에 등록된 강사 계정으로 로그인하세요)',
      };
    }
    const session: TeacherAuthSession = {
      email: data.user?.email || email.trim(),
      mode: 'supabase',
      accessToken: data.access_token,
    };
    saveTeacherAuth(session);
    return { ok: true, session };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '로그인 네트워크 오류',
    };
  }
}

/**
 * Verifies a quick instructor PIN (`VITE_TEACHER_PIN` env var, defaults to "1234" when unset).
 */
export function signInTeacherWithPin(
  pin: string
): { ok: boolean; session?: TeacherAuthSession; error?: string } {
  const expected =
    (import.meta.env.VITE_TEACHER_PIN as string | undefined)?.trim() || '1234';
  if (pin.trim() !== expected) {
    return { ok: false, error: '강사 접속 코드(PIN)가 일치하지 않습니다.' };
  }
  const session: TeacherAuthSession = {
    email: '강사님 (PIN 인증)',
    mode: 'pin',
  };
  saveTeacherAuth(session);
  return { ok: true, session };
}

/** Loads the logged-in instructor's cloud lessons & school schedules from Supabase */
export async function fetchTeacherWorkspace(
  auth: TeacherAuthSession
): Promise<{ lessons?: Lesson[]; schedules?: ClassSchedule[]; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || auth.mode !== 'supabase' || !auth.accessToken) {
    return {};
  }
  try {
    const res = await fetch(
      `${url}/rest/v1/teacher_workspace?owner_email=eq.${encodeURIComponent(auth.email)}&select=lessons_json,schedules_json`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${auth.accessToken}`,
        },
      }
    );
    if (!res.ok) return { error: `클라우드 불러오기 실패 (${res.status})` };
    const rows = (await res.json()) as Array<{
      lessons_json?: Lesson[];
      schedules_json?: ClassSchedule[];
    }>;
    if (!rows || rows.length === 0) return {};
    return {
      lessons: Array.isArray(rows[0].lessons_json) && rows[0].lessons_json.length > 0 ? rows[0].lessons_json : undefined,
      schedules: Array.isArray(rows[0].schedules_json) && rows[0].schedules_json.length > 0 ? rows[0].schedules_json : undefined,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

/** Upserts the logged-in instructor's lessons & school schedules to Supabase Cloud DB */
export async function saveTeacherWorkspace(
  auth: TeacherAuthSession,
  lessons: Lesson[],
  schedules: ClassSchedule[]
): Promise<{ ok: boolean; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: false };
  }
  try {
    const res = await fetch(`${url}/rest/v1/teacher_workspace?on_conflict=owner_email`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${auth.accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        owner_email: auth.email,
        lessons_json: lessons,
        schedules_json: schedules,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      return { ok: false, error: `클라우드 저장 실패 (${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

/**
 * Zero-dependency Supabase Realtime Broadcast channel over native browser WebSocket
 * (Phoenix v1.0.0 protocol).
 */
export class ClassroomRealtimeChannel {
  private ws: WebSocket | null = null;
  private localChannel: BroadcastChannel | null = null;
  private heartbeatTimer: number | null = null;
  private heartbeatTimeoutTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private hasEverConnected = false;
  private isLocalOffline = false;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private refCounter = 1;
  private topic: string;
  private roomCode: string;
  private closed = false;
  private callbacks: ClassroomChannelCallbacks;
  private onStatus: (connected: boolean) => void;

  constructor(
    roomCode: string,
    callbacks: ClassroomChannelCallbacks,
    onStatus: (connected: boolean) => void
  ) {
    this.roomCode = roomCode;
    this.topic = `realtime:smartfarm-${roomCode}`;
    this.callbacks = callbacks;
    this.onStatus = onStatus;
  }

  private dispatchEvent(event: string, payload: unknown) {
    if (event === 'teacher_state' && this.callbacks.onTeacherState) {
      this.callbacks.onTeacherState(payload as TeacherStatePayload);
    } else if (event === 'student_status' && this.callbacks.onStudentStatus) {
      this.callbacks.onStudentStatus(payload as StudentLiveStatus);
    } else if (event === 'collect_now' && this.callbacks.onCollectRequest) {
      this.callbacks.onCollectRequest(payload as CollectRequestPayload);
    } else if (event === 'circuit_sync' && this.callbacks.onLegacyCircuitSync) {
      this.callbacks.onLegacyCircuitSync(payload as ClassroomBroadcastPayload);
    }
  }

  private clearHeartbeatTimers() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.heartbeatTimeoutTimer !== null) {
      window.clearTimeout(this.heartbeatTimeoutTimer);
      this.heartbeatTimeoutTimer = null;
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private bindNetworkListeners(isLocalMode: boolean) {
    if (typeof window === 'undefined') return;
    this.unbindNetworkListeners();

    this.offlineHandler = () => {
      if (this.closed) return;
      if (isLocalMode) {
        this.isLocalOffline = true;
        this.onStatus(false);
        return;
      }
      this.clearHeartbeatTimers();
      this.clearReconnectTimer();
      const ws = this.ws;
      this.ws = null;
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      this.onStatus(false);
    };

    this.onlineHandler = () => {
      if (this.closed) return;
      if (isLocalMode) {
        const wasConnected = this.hasEverConnected;
        this.isLocalOffline = false;
        this.hasEverConnected = true;
        this.onStatus(true);
        if (wasConnected) {
          this.callbacks.onReconnect?.();
        }
        return;
      }
      this.clearReconnectTimer();
      this.reconnectAttempt = 0;
      this.openWebSocket();
    };

    window.addEventListener('offline', this.offlineHandler);
    window.addEventListener('online', this.onlineHandler);
  }

  private unbindNetworkListeners() {
    if (typeof window === 'undefined') return;
    if (this.offlineHandler) {
      window.removeEventListener('offline', this.offlineHandler);
      this.offlineHandler = null;
    }
    if (this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
  }

  private scheduleReconnect() {
    if (this.closed || this.reconnectTimer !== null) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    const delayMs = Math.min(10000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed) {
        this.openWebSocket();
      }
    }, delayMs);
  }

  private openWebSocket() {
    if (this.closed) return;
    const { url, anonKey, isConfigured } = getSupabaseConfig();
    if (!isConfigured) return;

    this.clearHeartbeatTimers();
    if (this.ws) {
      const oldWs = this.ws;
      this.ws = null;
      try {
        oldWs.close();
      } catch {
        // ignore
      }
    }

    const wsUrl = `${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(
      anonKey
    )}&vsn=1.0.0`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.closed || this.ws !== ws) {
          ws.close();
          return;
        }
        this.reconnectAttempt = 0;
        this.clearReconnectTimer();
        const isReconnect = this.hasEverConnected;
        this.hasEverConnected = true;

        this.sendRaw({
          topic: this.topic,
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { ack: false, self: false },
              presence: { key: '' },
            },
          },
          ref: String(this.refCounter++),
        });
        this.onStatus(true);
        if (isReconnect) {
          this.callbacks.onReconnect?.();
        }

        this.heartbeatTimer = window.setInterval(() => {
          if (this.closed || this.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
          this.sendRaw({
            topic: 'phoenix',
            event: 'heartbeat',
            payload: {},
            ref: String(this.refCounter++),
          });
          if (this.heartbeatTimeoutTimer !== null) {
            window.clearTimeout(this.heartbeatTimeoutTimer);
          }
          this.heartbeatTimeoutTimer = window.setTimeout(() => {
            this.heartbeatTimeoutTimer = null;
            if (this.closed || this.ws !== ws) return;
            try {
              ws.close();
            } catch {
              // ignore
            }
          }, 6000);
        }, 15000);
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        if (this.heartbeatTimeoutTimer !== null) {
          window.clearTimeout(this.heartbeatTimeoutTimer);
          this.heartbeatTimeoutTimer = null;
        }
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.event === 'broadcast' && msg.payload?.event) {
            this.dispatchEvent(String(msg.payload.event), msg.payload.payload);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.clearHeartbeatTimers();
        this.onStatus(false);
        if (!this.closed) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.onStatus(false);
      };
    } catch {
      this.onStatus(false);
      if (!this.closed) {
        this.scheduleReconnect();
      }
    }
  }

  connect() {
    const { isConfigured } = getSupabaseConfig();
    if (!isConfigured) {
      // Same-browser tab fallback for local classroom testing without Supabase keys
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel(`smartfarm-local-${this.roomCode}`);
          this.localChannel = bc;
          bc.onmessage = (ev) => {
            if (this.isLocalOffline) return;
            const msg = ev.data as { event?: string; payload?: unknown } | null;
            if (msg?.event) this.dispatchEvent(msg.event, msg.payload);
          };
          this.bindNetworkListeners(true);
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            this.isLocalOffline = true;
            this.onStatus(false);
          } else {
            this.isLocalOffline = false;
            this.hasEverConnected = true;
            this.onStatus(true);
          }
          return;
        } catch {
          // ignore and report disconnected
        }
      }
      this.onStatus(false);
      return;
    }

    this.bindNetworkListeners(false);
    this.openWebSocket();
  }

  private emit(event: string, payload: unknown) {
    if (this.localChannel) {
      if (this.isLocalOffline) return;
      this.localChannel.postMessage({ event, payload });
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendRaw({
      topic: this.topic,
      event: 'broadcast',
      payload: {
        type: 'broadcast',
        event,
        payload,
      },
      ref: String(this.refCounter++),
    });
  }

  broadcastTeacherState(payload: TeacherStatePayload) {
    this.emit('teacher_state', payload);
  }

  broadcastStudentStatus(payload: StudentLiveStatus) {
    this.emit('student_status', payload);
  }

  broadcastCollectRequest(payload: CollectRequestPayload) {
    this.emit('collect_now', payload);
  }

  broadcast(payload: ClassroomBroadcastPayload) {
    this.emit('circuit_sync', payload);
  }

  disconnect() {
    this.closed = true;
    this.clearReconnectTimer();
    this.clearHeartbeatTimers();
    this.unbindNetworkListeners();
    if (this.localChannel) {
      this.localChannel.close();
      this.localChannel = null;
    }
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.close();
    }
    this.onStatus(false);
  }

  private sendRaw(obj: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }
}

/** Saves a student's circuit + code + score record to Supabase DB (or localStorage fallback) */
export async function submitStudentRecord(
  record: Omit<StudentSubmissionRecord, 'id' | 'created_at'>
): Promise<{ ok: boolean; mode: 'supabase' | 'local'; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();

  if (isConfigured) {
    try {
      const res = await fetch(`${url}/rest/v1/student_submissions`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(record),
      });
      if (!res.ok) {
        const txt = await res.text();
        return { ok: false, mode: 'supabase', error: `저장 실패 (${res.status}): ${txt}` };
      }
      return { ok: true, mode: 'supabase' };
    } catch (err) {
      return {
        ok: false,
        mode: 'supabase',
        error: err instanceof Error ? err.message : '네트워크 오류',
      };
    }
  }

  // Local browser fallback for testing before Supabase keys are configured
  const existing = readLocalSubmissions();
  const next: StudentSubmissionRecord = {
    ...record,
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    created_at: new Date().toISOString(),
  };
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([next, ...existing].slice(0, 200)));
  return { ok: true, mode: 'local' };
}

/** Fetches all student submissions for a given room code (requires Supabase instructor JWT when DB is configured) */
export async function fetchRoomSubmissions(
  roomCode: string,
  teacherAuth?: TeacherAuthSession | null
): Promise<{
  records: StudentSubmissionRecord[];
  mode: 'supabase' | 'local';
  authRequired?: boolean;
  error?: string;
}> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();

  if (isConfigured) {
    if (!teacherAuth || teacherAuth.mode !== 'supabase' || !teacherAuth.accessToken) {
      return {
        records: [],
        mode: 'supabase',
        authRequired: true,
        error: '저장 기록 조회는 강사 이메일 로그인 후 이용할 수 있습니다.',
      };
    }

    try {
      const query = roomCode
        ? `room_code=eq.${encodeURIComponent(roomCode)}&order=created_at.desc`
        : 'order=created_at.desc&limit=200';
      const res = await fetch(`${url}/rest/v1/student_submissions?${query}`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${teacherAuth.accessToken}`,
        },
      });
      if (res.status === 401 || res.status === 403) {
        return {
          records: [],
          mode: 'supabase',
          authRequired: true,
          error: '인증이 만료되었거나 권한이 없습니다. 강사 이메일로 다시 로그인해 주세요.',
        };
      }
      if (!res.ok) {
        const txt = await res.text();
        return { records: [], mode: 'supabase', error: `조회 실패 (${res.status}): ${txt}` };
      }
      const data = (await res.json()) as StudentSubmissionRecord[];
      return { records: data, mode: 'supabase' };
    } catch (err) {
      return {
        records: [],
        mode: 'supabase',
        error: err instanceof Error ? err.message : '네트워크 오류',
      };
    }
  }

  const all = readLocalSubmissions();
  const filtered = roomCode ? all.filter((r) => r.room_code === roomCode) : all;
  return { records: filtered, mode: 'local' };
}

function readLocalSubmissions(): StudentSubmissionRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Downloads student records as UTF-8 BOM CSV for Korean Excel (학교 전달용 학생 활동 기록) */
export function exportSubmissionsToCsv(records: StudentSubmissionRecord[], roomCode: string) {
  const headers = [
    '제출시각',
    '교실코드',
    '학번',
    '이름',
    '실습단계',
    '종합루브릭수준',
    '회로완성도(%)',
    '통과항목',
    '합선여부',
    '퀴즈점수(%)',
    '퀴즈정답',
    '시뮬레이션실행횟수',
    '수행활동요약',
    '개인프로젝트내용',
    '배운점_알게된점',
    '어려웠던점_극복방법',
    '더알아보고싶은것',
    '학교전달용종합기록',
    '세특참고초안',
    '제출코드',
  ];

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = records.map((r) => {
    const parts = buildSchoolReportParts(r);
    return [
      new Date(r.created_at).toLocaleString('ko-KR'),
      r.room_code,
      r.student_id,
      r.student_name,
      r.lesson_title,
      r.rubric_level || '중',
      r.score,
      `${r.passed_rules}/${r.total_rules}`,
      r.has_short_circuit ? '합선발생' : '정상',
      r.quiz_score ?? 0,
      `${r.quiz_correct ?? 0}/${r.quiz_total ?? 0}`,
      r.sim_runs,
      parts.activitySummary,
      parts.projectSummary,
      parts.hasStructuredReflection ? parts.reflection.learned : '',
      parts.hasStructuredReflection ? parts.reflection.difficulty : '',
      parts.hasStructuredReflection ? parts.reflection.furtherStudy : '',
      parts.combinedSchoolReport,
      r.rubric_summary || '',
      r.code,
    ];
  });

  const csvBody = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `피지컬코딩_학생활동기록_${roomCode || '전체'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
