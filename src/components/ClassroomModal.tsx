import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Radio,
  Users,
  Download,
  RefreshCw,
  Copy,
  Check,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Wrench,
  Code2,
  Play,
  Lock,
  FileText,
} from 'lucide-react';
import { Lesson } from '../types/circuit';
import {
  buildSchoolReportParts,
  parseProjectReflection,
  PROJECT_REFLECTION_FIELDS,
} from '../engine/projectReflection';
import {
  exportSubmissionsToCsv,
  fetchRoomSubmissions,
  getSupabaseConfig,
  StudentLiveStatus,
  StudentSubmissionRecord,
  TeacherAuthSession,
} from '../engine/supabaseClassroom';

export interface ClassroomSession {
  role: 'none' | 'teacher' | 'student';
  roomCode: string;
  studentId: string;
  studentName: string;
  isConnected: boolean;
}

interface ClassroomModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ClassroomSession;
  teacherAuth?: TeacherAuthSession | null;
  onOpenTeacherLogin?: () => void;
  isDemoLive: boolean;
  liveStudents: Record<string, StudentLiveStatus>;
  lessons: Lesson[];
  currentLessonId: string;
  onToggleDemoLive: (nextLive: boolean) => void;
  onCollectStudentRecords: () => void;
  onStartTeacherRoom: (roomCode: string) => void;
  onJoinStudentRoom: (roomCode: string, studentId: string, studentName: string) => void;
  onLeaveRoom: () => void;
  onSubmitWork: (reflection: string) => Promise<{ ok: boolean; mode: 'supabase' | 'local'; error?: string }>;
  onInspectStudentCircuit: (record: StudentSubmissionRecord) => void;
  currentScore: number;
  currentLessonTitle: string;
}

const STUDENT_OFFLINE_THRESHOLD_MS = 28000;

function getStudentConnectionState(
  stu: StudentLiveStatus,
  now: number
): 'online' | 'disconnected' | 'left' {
  if (stu.eventType === 'leave') return 'left';
  if (now - stu.updatedAt > STUDENT_OFFLINE_THRESHOLD_MS) return 'disconnected';
  return 'online';
}

function formatStudentLabel(studentId: string, studentName?: string): string {
  const cleanName = (studentName || '').trim();
  if (!cleanName || cleanName === '미입력') return studentId;
  return `${studentId} ${cleanName}`;
}

function formatRelativeTime(ts: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 5) return '방금 전';
  if (diffSec < 60) return `${diffSec}초 전`;
  const diffMin = Math.floor(diffSec / 60);
  return `${diffMin}분 전`;
}

function shortLessonLabel(title: string): string {
  const match = title.match(/모듈\s*[\d-]+/);
  return match ? match[0] : title.slice(0, 14);
}

export const ClassroomModal: React.FC<ClassroomModalProps> = ({
  isOpen,
  onClose,
  session,
  teacherAuth,
  onOpenTeacherLogin,
  isDemoLive,
  liveStudents,
  lessons,
  currentLessonId,
  onToggleDemoLive,
  onCollectStudentRecords,
  onStartTeacherRoom,
  onLeaveRoom,
  onInspectStudentCircuit,
}) => {
  const [tab, setTab] = useState<'live' | 'records'>('live');
  const [teacherRoomInput, setTeacherRoomInput] = useState(
    session.roomCode || String(Math.floor(1000 + Math.random() * 9000))
  );
  const [records, setRecords] = useState<StudentSubmissionRecord[]>([]);
  const [recordsMode, setRecordsMode] = useState<'supabase' | 'local'>('local');
  const [recordsAuthRequired, setRecordsAuthRequired] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordFilterLesson, setRecordFilterLesson] = useState<string>('ALL');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [collectNotice, setCollectNotice] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<StudentSubmissionRecord | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [nowTick, setNowTick] = useState<number>(Date.now());

  useEffect(() => {
    if (session.roomCode) {
      setTeacherRoomInput(session.roomCode);
    }
  }, [session.roomCode]);

  useEffect(() => {
    if (!isOpen) return;
    const iv = window.setInterval(() => setNowTick(Date.now()), 3000);
    return () => window.clearInterval(iv);
  }, [isOpen]);

  const loadRecords = async (codeToQuery: string) => {
    setLoadingRecords(true);
    const res = await fetchRoomSubmissions(codeToQuery, teacherAuth);
    setRecords(res.records);
    setRecordsMode(res.mode);
    setRecordsAuthRequired(Boolean(res.authRequired));
    setRecordsError(res.authRequired ? null : res.error || null);
    setLoadingRecords(false);
  };

  useEffect(() => {
    if (isOpen && (tab === 'records' || tab === 'live')) {
      loadRecords(session.role === 'teacher' ? session.roomCode : teacherRoomInput);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    tab,
    session.role,
    session.roomCode,
    teacherRoomInput,
    teacherAuth?.mode,
    teacherAuth?.accessToken,
  ]);

  const studentList = useMemo(() => {
    const rank = { online: 0, disconnected: 1, left: 2 } as const;
    return Object.values(liveStudents).sort((a, b) => {
      const ra = rank[getStudentConnectionState(a, nowTick)];
      const rb = rank[getStudentConnectionState(b, nowTick)];
      if (ra !== rb) return ra - rb;
      return a.studentId.localeCompare(b.studentId);
    });
  }, [liveStudents, nowTick]);

  const onlineStudents = useMemo(
    () => studentList.filter((s) => getStudentConnectionState(s, nowTick) === 'online'),
    [studentList, nowTick]
  );

  const avgScore = useMemo(() => {
    if (onlineStudents.length === 0) return 0;
    const sum = onlineStudents.reduce((acc, s) => acc + s.score, 0);
    return Math.round(sum / onlineStudents.length);
  }, [onlineStudents]);

  const shortCircuitCount = useMemo(
    () => onlineStudents.filter((s) => s.hasShortCircuit).length,
    [onlineStudents]
  );

  const onCurrentLessonCount = useMemo(
    () => onlineStudents.filter((s) => s.lessonId === currentLessonId).length,
    [onlineStudents, currentLessonId]
  );

  const moduleDistribution = useMemo(() => {
    const counts = new Map<string, { title: string; count: number }>();
    for (const s of onlineStudents) {
      const existing = counts.get(s.lessonId);
      if (existing) existing.count += 1;
      else counts.set(s.lessonId, { title: s.lessonTitle, count: 1 });
    }
    return Array.from(counts.entries()).map(([lessonId, info]) => ({
      lessonId,
      ...info,
    }));
  }, [onlineStudents]);

  const currentLessonObj = useMemo(
    () => lessons.find((l) => l.id === currentLessonId),
    [lessons, currentLessonId]
  );

  const customProjectLessons = useMemo(
    () =>
      lessons.filter(
        (l) => l.moduleType === 'project' && l.id !== 'mod07-my-crop-project'
      ),
    [lessons]
  );

  const filteredRecords = useMemo(() => {
    if (recordFilterLesson === 'ALL') return records;
    return records.filter((r) => r.lesson_id === recordFilterLesson);
  }, [records, recordFilterLesson]);

  const savedRecordKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of records) {
      keys.add(`${r.student_id}::${r.lesson_id}`);
    }
    return keys;
  }, [records]);

  const { latestRecords, hiddenCountById } = useMemo(() => {
    const groups = new Map<string, StudentSubmissionRecord[]>();
    for (const rec of filteredRecords) {
      const key = `${rec.student_id}::${rec.lesson_id}`;
      const list = groups.get(key);
      if (list) list.push(rec);
      else groups.set(key, [rec]);
    }
    const latest: StudentSubmissionRecord[] = [];
    const hiddenMap = new Map<string, number>();
    for (const list of groups.values()) {
      let best = list[0];
      let bestTs = new Date(best.created_at).getTime();
      for (let i = 1; i < list.length; i++) {
        const ts = new Date(list[i].created_at).getTime();
        if (ts > bestTs) {
          best = list[i];
          bestTs = ts;
        }
      }
      latest.push(best);
      if (list.length > 1) {
        hiddenMap.set(best.id, list.length - 1);
      }
    }
    latest.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return { latestRecords: latest, hiddenCountById: hiddenMap };
  }, [filteredRecords]);

  const displayedRecords = useMemo(
    () => (showAllHistory ? filteredRecords : latestRecords),
    [showAllHistory, filteredRecords, latestRecords]
  );

  if (!isOpen) return null;

  const cfg = getSupabaseConfig();
  const activeRoomCode = session.role === 'teacher' ? session.roomCode : teacherRoomInput;

  const handleCopyInviteLink = async () => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(activeRoomCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      window.prompt('학생들에게 공유할 입장 링크:', url);
    }
  };

  const handleCollectAll = () => {
    onCollectStudentRecords();
    setCollectNotice('접속 중인 학생에게 미션·프로젝트 기록 저장을 요청했습니다.');
    window.setTimeout(() => {
      void loadRecords(activeRoomCode);
    }, 900);
    window.setTimeout(() => setCollectNotice(null), 3500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E0F5FE] flex items-center justify-center">
              <Radio
                className={`w-4.5 h-4.5 ${
                  session.isConnected ? 'text-emerald-600 animate-pulse' : 'text-[#02A2EC]'
                }`}
              />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">실시간 학생 현황 대시보드 & 수업 교실 관리</h2>
              <p className="text-[11px] text-slate-500">
                {cfg.isConfigured
                  ? '실시간 수업 동기화 · 자동 기록 활성화'
                  : '로컬 테스트 모드 (같은 브라우저 탭 간 실시간 연동 지원)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 text-xs font-semibold bg-slate-50/70">
          <button
            onClick={() => setTab('live')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              tab === 'live'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            실시간 학생 현황 ({onlineStudents.length}명)
          </button>
          <button
            onClick={() => setTab('records')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              tab === 'records'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            미션·프로젝트 저장 기록 ({records.length})
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs bg-slate-50/40">
          {tab === 'live' && (
            <div className="space-y-4">
              {/* Room & Broadcast Control Bar */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-700 font-semibold">수업 교실 코드:</span>
                  <input
                    value={activeRoomCode}
                    disabled={session.role === 'teacher'}
                    onChange={(e) => setTeacherRoomInput(e.target.value.trim())}
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[#0284C7] font-mono font-bold text-center focus:outline-none focus:border-[#02A2EC]"
                  />
                  <button
                    onClick={handleCopyInviteLink}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? '복사됨' : '입장 링크 복사'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {session.role === 'teacher' ? (
                    <>
                      <button
                        onClick={() => onToggleDemoLive(!isDemoLive)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                          isDemoLive
                            ? 'bg-rose-500 hover:bg-rose-600 text-white border-rose-500'
                            : 'bg-[#02A2EC] hover:bg-[#0284C7] text-white border-[#02A2EC]'
                        }`}
                      >
                        {isDemoLive ? (
                          <>
                            <Wrench className="w-3.5 h-3.5" />
                            방송 끄기 (실습·미션 전환)
                          </>
                        ) : (
                          <>
                            <Radio className="w-3.5 h-3.5" />
                            시연 방송 켜기
                          </>
                        )}
                      </button>
                      <button
                        onClick={handleCollectAll}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F] text-emerald-800 font-semibold"
                        title="현재 미션 또는 마지막 프로젝트에 있는 접속 학생들의 상태를 일괄 저장합니다"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        기록 일괄 수집
                      </button>
                      <button
                        onClick={onLeaveRoom}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 font-semibold"
                      >
                        수업 교실 종료
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        if (!teacherRoomInput) return;
                        onStartTeacherRoom(teacherRoomInput);
                      }}
                      className="px-4 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold"
                    >
                      수업 교실 열기 (시연 방송 시작)
                    </button>
                  )}
                </div>
              </div>

              {session.role === 'teacher' && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                    isDemoLive
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-[#E0F5FE]/70 border-[#02A2EC]/30 text-sky-900'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold text-white ${
                        isDemoLive ? 'bg-rose-500' : 'bg-[#02A2EC]'
                      }`}
                    >
                      {isDemoLive ? '시연 중' : '실습/미션 시간'}
                    </span>
                    <span>
                      {isDemoLive
                        ? '지금 다음 모듈로 이동하면 모든 학생이 본인 회로·코드를 유지한 채 강제로 함께 이동합니다.'
                        : '학생들이 자유롭게 실습 중입니다. 학생 현황은 계속 실시간 수신되며, 늦게 입장한 학생만 현재 모듈로 이동합니다.'}
                    </span>
                  </div>
                  <span className="font-semibold text-[11px] opacity-80">
                    현재 모듈: {currentLessonObj?.title || currentLessonId}
                  </span>
                </div>
              )}

              {collectNotice && (
                <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {collectNotice}
                </div>
              )}

              {/* Summary KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">접속 중 학생</p>
                  <p className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                    {onlineStudents.length}
                    <span className="text-xs font-medium text-slate-400 ml-1">명</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">현재 모듈 일치</p>
                  <p className="text-xl font-extrabold text-[#0284C7] mt-0.5">
                    {onCurrentLessonCount}
                    <span className="text-xs font-medium text-slate-400 ml-1">
                      / {onlineStudents.length}명
                    </span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">평균 회로 완성도</p>
                  <p className="text-xl font-extrabold text-emerald-600 mt-0.5">
                    {avgScore}
                    <span className="text-xs font-medium text-slate-400 ml-0.5">%</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200/80">
                  <p className="text-[11px] text-slate-500">합선 경고</p>
                  <p
                    className={`text-xl font-extrabold mt-0.5 ${
                      shortCircuitCount > 0 ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  >
                    {shortCircuitCount}
                    <span className="text-xs font-medium text-slate-400 ml-1">명</span>
                  </p>
                </div>
              </div>

              {/* Module Distribution Chips */}
              {moduleDistribution.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 mr-1">모듈별 분포:</span>
                  {moduleDistribution.map((m) => (
                    <span
                      key={m.lessonId}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                        m.lessonId === currentLessonId
                          ? 'bg-[#E0F5FE] border-[#02A2EC]/40 text-[#0284C7]'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {shortLessonLabel(m.title)} · {m.count}명
                    </span>
                  ))}
                </div>
              )}

              {/* Live Student Table */}
              {studentList.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-white border border-slate-200/80 text-slate-400 space-y-1">
                  <Users className="w-7 h-7 mx-auto text-slate-300" />
                  <p className="font-semibold text-slate-600">
                    {session.role === 'teacher'
                      ? `교실 코드 ${session.roomCode}로 입장한 학생을 기다리는 중입니다.`
                      : '먼저 [수업 교실 열기] 버튼을 눌러 수업 교실을 열어 주세요.'}
                  </p>
                  <p className="text-[11px]">
                    학생이 입장하면 현재 모듈, 회로 완성도, 합선 여부, 코드 수정 상태가 자동으로 표시됩니다.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 text-slate-600 text-[11px] border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 whitespace-nowrap">학번</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">현재 모듈</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">회로 판별</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">퀴즈</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">저장</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">코드 상태</th>
                        <th className="px-3 py-2.5 whitespace-nowrap">접속 / 실행</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">업데이트</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentList.map((stu) => {
                        const connState = getStudentConnectionState(stu, nowTick);
                        const isOffline = connState === 'left';
                        const isDisconnected = connState === 'disconnected';
                        const isBehind = stu.lessonId !== currentLessonId;
                        const hasQuiz = Boolean(stu.quizTotal && stu.quizTotal > 0);
                        const isSaved =
                          Boolean(stu.savedLessonIds?.includes(stu.lessonId)) ||
                          savedRecordKeys.has(`${stu.studentId}::${stu.lessonId}`);
                        return (
                          <tr
                            key={stu.studentId}
                            className={
                              isOffline
                                ? 'opacity-50 bg-slate-50/60'
                                : isDisconnected
                                ? 'bg-amber-50/50 opacity-85'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="px-3 py-2.5 font-semibold text-[#0F172A] whitespace-nowrap">
                              {formatStudentLabel(stu.studentId, stu.studentName)}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                                  isBehind
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-[#E0F5FE] text-[#0284C7]'
                                }`}
                              >
                                {shortLessonLabel(stu.lessonTitle)}
                                {isBehind && ' (다른 단계)'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {stu.hasShortCircuit ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px]">
                                  <AlertTriangle className="w-3 h-3" />
                                  합선 주의
                                </span>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-bold ${
                                      stu.score === 100
                                        ? 'text-emerald-600'
                                        : stu.score >= 50
                                        ? 'text-[#0284C7]'
                                        : 'text-amber-600'
                                    }`}
                                  >
                                    {stu.score}%
                                  </span>
                                  <span className="text-slate-400">
                                    ({stu.passedRules}/{stu.totalRules})
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {hasQuiz ? (
                                <span className="font-semibold text-slate-700">
                                  {stu.quizCorrect ?? 0}/{stu.quizTotal}{' '}
                                  <span className="text-slate-400 font-normal">
                                    ({stu.quizScore ?? 0}%)
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {isSaved ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  저장 완료
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-medium">
                                  미저장
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {stu.codeModified ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                                  <Code2 className="w-3 h-3" />
                                  수정됨 ({stu.codeChangedLines}줄)
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">변경 없음</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {isOffline ? (
                                <span className="text-[11px] text-slate-400 font-medium">나감</span>
                              ) : isDisconnected ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  연결 끊김
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    접속 중
                                  </span>
                                  {stu.isRunning && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 text-[#0284C7] text-[10px] font-semibold">
                                      <Play className="w-2.5 h-2.5 fill-current" />
                                      실행
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-400 text-[11px] whitespace-nowrap">
                              {formatRelativeTime(stu.updatedAt, nowTick)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'records' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-[#0F172A]">미션 · 프로젝트 자동 저장 기록</h3>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600 font-medium">
                    {recordsMode === 'supabase' ? 'Supabase DB' : '로컬 테스트'}
                  </span>
                  <select
                    value={recordFilterLesson}
                    onChange={(e) => setRecordFilterLesson(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] focus:outline-none focus:border-[#02A2EC]"
                  >
                    <option value="ALL">전체 저장 모듈</option>
                    <option value="mod03-2-green-led">미션 1: 노란 LED</option>
                    <option value="mod03-3-yellow-led">미션 2: 파란 LED</option>
                    <option value="mod05-2-dry-alert">모듈 05-2: 기준치 미션</option>
                    <option value="mod07-my-crop-project">모듈 07: 개인 프로젝트</option>
                    {customProjectLessons.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {shortLessonLabel(pl.title)}: {pl.title}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowAllHistory(false)}
                      className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                        !showAllHistory
                          ? 'bg-[#E0F5FE] text-[#0284C7]'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      최신만 보기
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllHistory(true)}
                      className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                        showAllHistory
                          ? 'bg-[#E0F5FE] text-[#0284C7]'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      전체 이력 (총 {filteredRecords.length}건)
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {session.role === 'teacher' && (
                    <button
                      onClick={handleCollectAll}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] font-semibold"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      일괄 수집
                    </button>
                  )}
                  <button
                    onClick={() => loadRecords(activeRoomCode)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
                    새로고침
                  </button>
                  <button
                    onClick={() => exportSubmissionsToCsv(displayedRecords, activeRoomCode)}
                    disabled={displayedRecords.length === 0}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F]/60 text-emerald-700 font-semibold disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV 다운로드
                  </button>
                </div>
              </div>

              {recordsAuthRequired ? (
                <div className="p-8 text-center rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-amber-950">
                      강사 이메일 로그인 후 학생 저장 기록을 조회할 수 있습니다.
                    </p>
                    <p className="text-[11px] text-amber-800">
                      현재 PIN 로그인(테스트용) 상태에서는 개인정보 보호를 위해 Supabase DB 기록 조회가 제한됩니다.
                    </p>
                  </div>
                  {onOpenTeacherLogin && (
                    <button
                      type="button"
                      onClick={onOpenTeacherLogin}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-xs shadow-sm transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      강사 이메일로 로그인
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {recordsError && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{recordsError}</span>
                    </div>
                  )}
                  {displayedRecords.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-white border border-slate-200/80 text-slate-400">
                      아직 저장된 미션·프로젝트 기록이 없습니다. 학생이 미션에서 다음 단계로 이동(본인/강사 전환)하거나 강사가 [기록 일괄 수집]을 누르면 자동으로 기록됩니다.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 text-slate-600 text-[11px] border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2 whitespace-nowrap">학번</th>
                            <th className="px-3 py-2 whitespace-nowrap">모듈</th>
                            <th className="px-3 py-2 whitespace-nowrap">완성도</th>
                            <th className="px-3 py-2 whitespace-nowrap">퀴즈</th>
                            <th className="px-3 py-2 whitespace-nowrap">활동 · 마무리 기록 요약</th>
                            <th className="px-3 py-2 whitespace-nowrap">시각</th>
                            <th className="px-3 py-2 text-right whitespace-nowrap">보기</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {displayedRecords.map((rec) => {
                            const hiddenCount = !showAllHistory ? hiddenCountById.get(rec.id) ?? 0 : 0;
                            const live = liveStudents[rec.student_id];
                            const hasLiveMismatch = Boolean(
                              live &&
                                live.lessonId === rec.lesson_id &&
                                (live.score !== rec.score ||
                                  live.hasShortCircuit !== rec.has_short_circuit)
                            );
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-2 font-semibold text-[#0F172A] whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <span>{formatStudentLabel(rec.student_id, rec.student_name)}</span>
                                    {hiddenCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-medium">
                                        +{hiddenCount}건 이력
                                      </span>
                                    )}
                                  </div>
                                </td>
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                              {shortLessonLabel(rec.lesson_title)}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <div>
                                  <span
                                    className={`font-bold ${
                                      rec.has_short_circuit
                                        ? 'text-rose-600'
                                        : rec.score === 100
                                        ? 'text-emerald-600'
                                        : 'text-amber-600'
                                    }`}
                                  >
                                    {rec.has_short_circuit ? '합선' : `${rec.score}%`}
                                  </span>
                                  <span className="text-slate-400 ml-1">
                                    ({rec.passed_rules}/{rec.total_rules})
                                  </span>
                                </div>
                                {hasLiveMismatch && live && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-700 text-[10px] font-semibold">
                                    실시간 {live.hasShortCircuit ? '합선' : `${live.score}%`} · 갱신 필요
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {rec.quiz_total > 0 ? (
                                <span className="font-semibold text-slate-700">
                                  {rec.quiz_correct}/{rec.quiz_total}{' '}
                                  <span className="text-slate-400 font-normal">
                                    ({rec.quiz_score}%)
                                  </span>
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600 max-w-[280px]">
                              {(() => {
                                const parsed = parseProjectReflection(rec.reflection);
                                if (parsed.hasStructuredReflection) {
                                  const preview =
                                    parsed.reflection.learned.trim() ||
                                    parsed.reflection.difficulty.trim() ||
                                    parsed.reflection.furtherStudy.trim() ||
                                    '(작성 내용 없음)';
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCopiedReport(false);
                                        setSelectedRecord(rec);
                                      }}
                                      title="클릭하여 수행 활동·프로젝트·마무리 기록 전체 보기"
                                      className="flex items-center gap-1.5 max-w-full text-left hover:text-[#0284C7] transition-colors"
                                    >
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                                        📝 마무리 기록 ({parsed.filledCount}/3)
                                      </span>
                                      <span className="truncate text-[11px]">{preview}</span>
                                    </button>
                                  );
                                }
                                return (
                                  <span
                                    className="block truncate font-mono text-[10px]"
                                    title={rec.reflection || rec.rubric_summary}
                                  >
                                    {rec.reflection || rec.rubric_summary || '-'}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="px-3 py-2 text-slate-400 text-[11px] whitespace-nowrap">
                              {new Date(rec.created_at).toLocaleTimeString('ko-KR', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCopiedReport(false);
                                    setSelectedRecord(rec);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-semibold"
                                >
                                  <FileText className="w-3 h-3" />
                                  기록
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onInspectStudentCircuit(rec);
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] font-semibold"
                                >
                                  <Eye className="w-3 h-3" />
                                  회로
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Student Record Detail Modal (학교 전달용 3단 구성 상세 보기 & 원클릭 복사) */}
      {selectedRecord && (() => {
        const parts = buildSchoolReportParts(selectedRecord);
        const handleCopySchoolReport = async () => {
          try {
            await navigator.clipboard.writeText(parts.combinedSchoolReport);
            setCopiedReport(true);
            window.setTimeout(() => setCopiedReport(false), 1800);
          } catch {
            window.prompt('학교 전달용 기록 복사:', parts.combinedSchoolReport);
          }
        };
        return (
          <div
            className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedRecord(null);
              }
            }}
          >
            <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-[#0F172A]">
              {/* Detail Header */}
              <div className="px-5 py-4 bg-white border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      {formatStudentLabel(selectedRecord.student_id, selectedRecord.student_name)}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                        selectedRecord.rubric_level === '상'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : selectedRecord.rubric_level === '하'
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-[#E0F5FE] border-[#02A2EC]/30 text-[#0284C7]'
                      }`}
                    >
                      수준 {selectedRecord.rubric_level || '중'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedRecord.lesson_title} ·{' '}
                    {new Date(selectedRecord.created_at).toLocaleString('ko-KR')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  aria-label="닫기"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Detail Body */}
              <div className="p-5 overflow-y-auto space-y-3.5 bg-slate-50/50 text-xs">
                {/* 1. 수행 활동 내용 */}
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-[#0F172A]">
                    ① 수행 활동 내용 (무엇을 했는지)
                  </div>
                  <p className="text-[11.5px] text-slate-700 leading-relaxed">
                    {parts.activitySummary}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10.5px]">
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold border ${
                        selectedRecord.has_short_circuit
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : selectedRecord.score === 100
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      회로 {selectedRecord.has_short_circuit ? '합선 주의' : `${selectedRecord.score}% (${selectedRecord.passed_rules}/${selectedRecord.total_rules})`}
                    </span>
                    {selectedRecord.quiz_total > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[#0284C7] font-semibold">
                        퀴즈 {selectedRecord.quiz_correct}/{selectedRecord.quiz_total} ({selectedRecord.quiz_score}%)
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                      시뮬레이션 {selectedRecord.sim_runs ?? 0}회
                    </span>
                  </div>
                </div>

                {/* 2. 개인 프로젝트 내용 */}
                {parts.projectSummary && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-200 space-y-1.5">
                    <div className="text-xs font-bold text-emerald-900">
                      ② 개인 프로젝트 내용
                    </div>
                    <p className="text-[11.5px] text-emerald-950 leading-relaxed">
                      {parts.projectSummary}
                    </p>
                  </div>
                )}

                {/* 3. 프로젝트 마무리 기록 */}
                <div className="p-3.5 rounded-xl bg-white border border-[#BAE6FD] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#0F172A]">
                      ③ 프로젝트 마무리 기록
                    </div>
                    {parts.hasStructuredReflection && (
                      <span className="px-2 py-0.5 rounded-full bg-[#E0F5FE] border border-[#02A2EC]/30 text-[#0284C7] text-[10.5px] font-bold">
                        {parts.filledCount}/3 작성됨
                      </span>
                    )}
                  </div>
                  {parts.hasStructuredReflection ? (
                    <div className="space-y-2.5">
                      {PROJECT_REFLECTION_FIELDS.map((field) => {
                        const val = parts.reflection[field.key].trim();
                        return (
                          <div
                            key={field.key}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1"
                          >
                            <div className="text-[10.5px] font-bold text-slate-700">
                              {field.label}
                            </div>
                            <p
                              className={`text-[11.5px] leading-relaxed whitespace-pre-wrap ${
                                val ? 'text-[#0F172A]' : 'text-slate-400 italic'
                              }`}
                            >
                              {val || '(미작성)'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-600 font-mono whitespace-pre-wrap leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                      {parts.legacyNote || selectedRecord.rubric_summary || '작성된 마무리 기록이 없습니다.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Detail Footer */}
              <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleCopySchoolReport();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors"
                >
                  {copiedReport ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      복사됨 ✓
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      학교 전달용 전체 복사
                    </>
                  )}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onInspectStudentCircuit(selectedRecord);
                      setSelectedRecord(null);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] font-semibold text-xs transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    회로 열기
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs transition-colors"
                  >
                    닫기
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
