import { PlacedPart, Wire } from '../types/circuit';

export interface ClassroomBroadcastPayload {
  lessonId: string;
  parts: PlacedPart[];
  wires: Wire[];
  code: string;
  soilMoisturePercent: number;
  updatedAt: number;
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
  const localUrl = localStorage.getItem('smartfarm_sb_url')?.trim() || '';
  const localKey = localStorage.getItem('smartfarm_sb_key')?.trim() || '';

  const url = (envUrl || localUrl).replace(/\/+$/, '');
  const anonKey = envKey || localKey;
  const isConfigured = Boolean(url.startsWith('http') && anonKey.length > 20);
  return { url, anonKey, isConfigured };
}

export function saveLocalSupabaseConfig(url: string, anonKey: string) {
  localStorage.setItem('smartfarm_sb_url', url.trim());
  localStorage.setItem('smartfarm_sb_key', anonKey.trim());
}

/**
 * Zero-dependency Supabase Realtime Broadcast channel over native browser WebSocket
 * (Phoenix v1.0.0 protocol).
 */
export class ClassroomRealtimeChannel {
  private ws: WebSocket | null = null;
  private heartbeatTimer: number | null = null;
  private refCounter = 1;
  private topic: string;
  private closed = false;
  private onState: (payload: ClassroomBroadcastPayload) => void;
  private onStatus: (connected: boolean) => void;

  constructor(
    roomCode: string,
    onState: (payload: ClassroomBroadcastPayload) => void,
    onStatus: (connected: boolean) => void
  ) {
    this.topic = `realtime:smartfarm-${roomCode}`;
    this.onState = onState;
    this.onStatus = onStatus;
  }

  connect() {
    const { url, anonKey, isConfigured } = getSupabaseConfig();
    if (!isConfigured) {
      this.onStatus(false);
      return;
    }

    const wsUrl = `${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(
      anonKey
    )}&vsn=1.0.0`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.closed) {
          ws.close();
          return;
        }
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

        this.heartbeatTimer = window.setInterval(() => {
          this.sendRaw({
            topic: 'phoenix',
            event: 'heartbeat',
            payload: {},
            ref: String(this.refCounter++),
          });
        }, 25000);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.event === 'broadcast' && msg.payload?.event === 'circuit_sync') {
            this.onState(msg.payload.payload as ClassroomBroadcastPayload);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.onStatus(false);
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
      };

      ws.onerror = () => {
        this.onStatus(false);
      };
    } catch {
      this.onStatus(false);
    }
  }

  broadcast(payload: ClassroomBroadcastPayload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendRaw({
      topic: this.topic,
      event: 'broadcast',
      payload: {
        type: 'broadcast',
        event: 'circuit_sync',
        payload,
      },
      ref: String(this.refCounter++),
    });
  }

  disconnect() {
    this.closed = true;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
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
          Prefer: 'return=representation',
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

/** Fetches all student submissions for a given room code */
export async function fetchRoomSubmissions(
  roomCode: string
): Promise<{ records: StudentSubmissionRecord[]; mode: 'supabase' | 'local'; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();

  if (isConfigured) {
    try {
      const query = roomCode
        ? `room_code=eq.${encodeURIComponent(roomCode)}&order=created_at.desc`
        : 'order=created_at.desc&limit=200';
      const res = await fetch(`${url}/rest/v1/student_submissions?${query}`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      });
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

/** Downloads student records as UTF-8 BOM CSV for Korean Excel (생기부 세특 작성용) */
export function exportSubmissionsToCsv(records: StudentSubmissionRecord[], roomCode: string) {
  const headers = [
    '제출시각',
    '방코드',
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
    '학생활동소감',
    '세특참고초안',
    '제출코드',
  ];

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = records.map((r) => [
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
    r.reflection || '',
    r.rubric_summary || '',
    r.code,
  ]);

  const csvBody = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `피지컬코딩_생기부세특기록_${roomCode || '전체'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
