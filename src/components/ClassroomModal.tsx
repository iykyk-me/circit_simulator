import React, { useEffect, useState } from 'react';
import {
  X,
  Radio,
  Users,
  Send,
  Download,
  RefreshCw,
  Copy,
  Check,
  Settings,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import {
  exportSubmissionsToCsv,
  fetchRoomSubmissions,
  getSupabaseConfig,
  saveLocalSupabaseConfig,
  StudentSubmissionRecord,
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
  onStartTeacherRoom: (roomCode: string) => void;
  onJoinStudentRoom: (roomCode: string, studentId: string, studentName: string) => void;
  onLeaveRoom: () => void;
  onSubmitWork: (reflection: string) => Promise<{ ok: boolean; mode: 'supabase' | 'local'; error?: string }>;
  onInspectStudentCircuit: (record: StudentSubmissionRecord) => void;
  currentScore: number;
  currentLessonTitle: string;
}

export const ClassroomModal: React.FC<ClassroomModalProps> = ({
  isOpen,
  onClose,
  session,
  onStartTeacherRoom,
  onJoinStudentRoom,
  onLeaveRoom,
  onSubmitWork,
  onInspectStudentCircuit,
  currentScore,
  currentLessonTitle,
}) => {
  const [tab, setTab] = useState<'student' | 'teacher' | 'settings'>(
    session.role === 'teacher' ? 'teacher' : 'student'
  );

  // Student form
  const [roomInput, setRoomInput] = useState(session.roomCode || '');
  const [studentIdInput, setStudentIdInput] = useState(session.studentId || '');
  const [studentNameInput, setStudentNameInput] = useState(session.studentName || '');
  const [reflection, setReflection] = useState('');
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Teacher dashboard
  const [teacherRoomInput, setTeacherRoomInput] = useState(
    session.roomCode || String(Math.floor(1000 + Math.random() * 9000))
  );
  const [records, setRecords] = useState<StudentSubmissionRecord[]>([]);
  const [recordsMode, setRecordsMode] = useState<'supabase' | 'local'>('local');
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Supabase settings
  const initialCfg = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(initialCfg.url);
  const [sbKey, setSbKey] = useState(initialCfg.anonKey);
  const [sbSaved, setSbSaved] = useState(false);

  useEffect(() => {
    if (session.roomCode) {
      setRoomInput(session.roomCode);
      setTeacherRoomInput(session.roomCode);
    }
  }, [session.roomCode]);

  const loadRecords = async (codeToQuery: string) => {
    setLoadingRecords(true);
    const res = await fetchRoomSubmissions(codeToQuery);
    setRecords(res.records);
    setRecordsMode(res.mode);
    setLoadingRecords(false);
  };

  useEffect(() => {
    if (isOpen && tab === 'teacher') {
      loadRecords(session.role === 'teacher' ? session.roomCode : teacherRoomInput);
    }
  }, [isOpen, tab, session.role, session.roomCode, teacherRoomInput]);

  if (!isOpen) return null;

  const cfg = getSupabaseConfig();

  const handleCopyInviteLink = async () => {
    const code = session.role === 'teacher' ? session.roomCode : teacherRoomInput;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      window.prompt('학생들에게 공유할 입장 링크:', url);
    }
  };

  const handleStudentSubmit = async () => {
    setSubmitting(true);
    setSubmitStatus(null);
    const res = await onSubmitWork(reflection);
    setSubmitting(false);
    if (res.ok) {
      setSubmitStatus(
        res.mode === 'supabase'
          ? '✅ 제출 완료! 선생님의 생기부 기록 DB에 안전하게 저장되었습니다.'
          : '✅ 로컬 테스트 저장 완료! (Supabase 연결 시 선생님 클라우드 DB에 저장됩니다)'
      );
      setReflection('');
    } else {
      setSubmitStatus(`❌ 제출 오류: ${res.error || '알 수 없는 오류'}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Radio
              className={`w-5 h-5 ${
                session.isConnected ? 'text-emerald-400 animate-pulse' : 'text-sky-400'
              }`}
            />
            <div>
              <h2 className="text-sm font-bold text-white">실시간 수업 방 & 생기부 기록 관리</h2>
              <p className="text-[11px] text-slate-400">
                {cfg.isConfigured
                  ? '🟢 Supabase 클라우드 실시간 동기화 + DB 기록 활성화'
                  : '🟡 로컬 테스트 모드 (Supabase 키 입력 시 실시간 방송·클라우드 저장)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 text-xs font-semibold">
          <button
            onClick={() => setTab('student')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 ${
              tab === 'student'
                ? 'border-sky-400 text-sky-300 bg-slate-800/50'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            학생 입장 · 과제 제출
          </button>
          <button
            onClick={() => setTab('teacher')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 ${
              tab === 'teacher'
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/50'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            선생님 방송 · 생기부 기록 ({records.length})
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2.5 flex items-center justify-center gap-1.5 border-b-2 ${
              tab === 'settings'
                ? 'border-amber-400 text-amber-300 bg-slate-800/50'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Supabase 설정
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {tab === 'student' && (
            <div className="space-y-4">
              {session.role === 'student' ? (
                <div className="p-4 rounded-xl bg-sky-950/40 border border-sky-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sky-300 font-bold text-sm">
                        👤 {session.studentId} {session.studentName}
                      </span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-mono">
                        방 코드: {session.roomCode}
                      </span>
                    </div>
                    <button
                      onClick={onLeaveRoom}
                      className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300"
                    >
                      방 나가기
                    </button>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="font-semibold">현재 실습: {currentLessonTitle}</span>
                      <span className="font-bold text-emerald-400">완성도 {currentScore}%</span>
                    </div>
                    <textarea
                      value={reflection}
                      onChange={(e) => setReflection(e.target.value)}
                      placeholder="(선택) 오늘 배운 점이나 직접 수정한 코드·회로 내용을 한 줄로 적어주세요 (생기부 참고용)"
                      rows={2}
                      className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-none"
                    />
                    <button
                      onClick={handleStudentSubmit}
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submitting ? '제출 중...' : '현재 회로 + 코드 과제 제출 (생기부 기록)'}
                    </button>
                    {submitStatus && (
                      <p className="text-xs text-emerald-300 font-medium pt-1">{submitStatus}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-300 leading-relaxed">
                    회원가입 없이 선생님이 알려준 <strong>방 코드(4자리)</strong>와{' '}
                    <strong>학번·이름</strong>만 입력하면 실시간 선생님 시범 화면을 보고 과제 기록을
                    제출할 수 있습니다.
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">방 코드 (4자리)</label>
                      <input
                        value={roomInput}
                        onChange={(e) => setRoomInput(e.target.value.trim())}
                        placeholder="예: 4821"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">학번</label>
                      <input
                        value={studentIdInput}
                        onChange={(e) => setStudentIdInput(e.target.value)}
                        placeholder="예: 20315"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">이름</label>
                      <input
                        value={studentNameInput}
                        onChange={(e) => setStudentNameInput(e.target.value)}
                        placeholder="예: 김민준"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (!roomInput || !studentIdInput.trim() || !studentNameInput.trim()) {
                        alert('방 코드, 학번, 이름을 모두 입력해 주세요.');
                        return;
                      }
                      onJoinStudentRoom(roomInput, studentIdInput.trim(), studentNameInput.trim());
                    }}
                    className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold transition-colors"
                  >
                    수업 방 입장하기
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'teacher' && (
            <div className="space-y-4">
              {/* Broadcast Control */}
              <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-slate-300 font-semibold">수업 방 코드:</span>
                  <input
                    value={session.role === 'teacher' ? session.roomCode : teacherRoomInput}
                    disabled={session.role === 'teacher'}
                    onChange={(e) => setTeacherRoomInput(e.target.value.trim())}
                    className="w-24 px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-600 text-emerald-300 font-mono font-bold text-center"
                  />
                  <button
                    onClick={handleCopyInviteLink}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-100 font-medium"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? '입장 링크 복사됨' : '학생 입장 링크 복사'}
                  </button>
                </div>

                {session.role === 'teacher' ? (
                  <button
                    onClick={onLeaveRoom}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 font-semibold"
                  >
                    실시간 방송 종료
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (!teacherRoomInput) return;
                      onStartTeacherRoom(teacherRoomInput);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                  >
                    🔴 실시간 수업 방송 시작
                  </button>
                )}
              </div>

              {/* Records Dashboard */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-100">학생 제출 기록 (생기부 근거 자료)</h3>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      {recordsMode === 'supabase' ? 'Supabase DB' : '로컬 테스트'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        loadRecords(session.role === 'teacher' ? session.roomCode : teacherRoomInput)
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
                      새로고침
                    </button>
                    <button
                      onClick={() =>
                        exportSubmissionsToCsv(
                          records,
                          session.role === 'teacher' ? session.roomCode : teacherRoomInput
                        )
                      }
                      disabled={records.length === 0}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-500/50 text-emerald-200 font-semibold disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      생기부 엑셀(CSV) 다운로드
                    </button>
                  </div>
                </div>

                {records.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-slate-950/60 border border-slate-800 text-slate-500">
                    아직 제출된 학생 기록이 없습니다. 학생이 [과제 제출]을 누르면 이곳에 자동으로 기록됩니다.
                  </div>
                ) : (
                  <div className="border border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-800/80 text-slate-300 text-[11px]">
                        <tr>
                          <th className="px-3 py-2">학번/이름</th>
                          <th className="px-3 py-2">단계</th>
                          <th className="px-3 py-2">완성도</th>
                          <th className="px-3 py-2">활동 소감</th>
                          <th className="px-3 py-2 text-right">회로 보기</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 bg-slate-950/50">
                        {records.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-800/40">
                            <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">
                              {rec.student_id} {rec.student_name}
                            </td>
                            <td className="px-3 py-2 text-slate-300 max-w-[140px] truncate">
                              {rec.lesson_title}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`font-bold ${
                                  rec.score === 100 ? 'text-emerald-400' : 'text-amber-300'
                                }`}
                              >
                                {rec.score}%
                              </span>
                              <span className="text-slate-500 ml-1">
                                ({rec.passed_rules}/{rec.total_rules})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-400 max-w-[160px] truncate">
                              {rec.reflection || '-'}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={() => {
                                  onInspectStudentCircuit(rec);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-medium"
                              >
                                <Eye className="w-3 h-3" />
                                열기
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-3">
              <p className="text-slate-300 leading-relaxed">
                Supabase 프로젝트의 <strong>Project URL</strong>과 <strong>anon public key</strong>를
                입력하면 실시간 수업 방송과 학생 생기부 DB 저장이 즉시 활성화됩니다.
                <br />
                <span className="text-slate-400">
                  (Vercel 배포 시에는 Vercel 환경변수 <code>VITE_SUPABASE_URL</code>,{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code>에 넣어두면 모든 학생 브라우저에 자동 적용됩니다.)
                </span>
              </p>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Supabase Project URL</label>
                <input
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxxxxxx.supabase.co"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Supabase Anon Public Key</label>
                <input
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>
              <button
                onClick={() => {
                  saveLocalSupabaseConfig(sbUrl, sbKey);
                  setSbSaved(true);
                  window.setTimeout(() => setSbSaved(false), 2000);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                {sbSaved ? '저장 완료!' : '이 브라우저에 Supabase 설정 저장'}
              </button>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                💡 Supabase SQL Editor에서 프로젝트 내 <code>supabase/schema.sql</code> 파일을 한 번
                실행해 <code>student_submissions</code> 테이블을 만들어 주세요.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
