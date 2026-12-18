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
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E0F5FE] flex items-center justify-center">
              <Radio
                className={`w-4 h-4 ${
                  session.isConnected ? 'text-emerald-600 animate-pulse' : 'text-[#02A2EC]'
                }`}
              />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">실시간 수업 방 & 평가 기록 관리</h2>
              <p className="text-[11px] text-slate-500">
                {cfg.isConfigured
                  ? 'Supabase 클라우드 실시간 동기화 + DB 기록 활성화'
                  : '로컬 테스트 모드 (Supabase 키 입력 시 실시간 방송·클라우드 저장)'}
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
            onClick={() => setTab('student')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              tab === 'student'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            학생 입장 · 과제 제출
          </button>
          <button
            onClick={() => setTab('teacher')}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              tab === 'teacher'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            선생님 방송 · 기록 ({records.length})
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              tab === 'settings'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Supabase 설정
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs bg-slate-50/40">
          {tab === 'student' && (
            <div className="space-y-4">
              {session.role === 'student' ? (
                <div className="p-4 rounded-xl bg-[#E0F5FE]/60 border border-[#02A2EC]/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[#0F172A] font-bold text-sm">
                        {session.studentId} {session.studentName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#02A2EC]/30 text-[#0284C7] font-mono font-semibold">
                        방 {session.roomCode}
                      </span>
                    </div>
                    <button
                      onClick={onLeaveRoom}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-medium"
                    >
                      방 나가기
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between text-slate-700">
                      <span className="font-semibold">현재 실습: {currentLessonTitle}</span>
                      <span className="font-bold text-emerald-600">완성도 {currentScore}%</span>
                    </div>
                    <textarea
                      value={reflection}
                      onChange={(e) => setReflection(e.target.value)}
                      placeholder="(선택) 오늘 배운 점이나 직접 수정한 코드·회로 내용을 한 줄로 적어주세요."
                      rows={2}
                      className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#02A2EC] focus:bg-white resize-none"
                    />
                    <button
                      onClick={handleStudentSubmit}
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submitting ? '제출 중...' : '현재 회로 + 코드 과제 제출'}
                    </button>
                    {submitStatus && (
                      <p className="text-xs text-emerald-700 font-medium pt-1">{submitStatus}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200/80">
                  <p className="text-slate-600 leading-relaxed">
                    회원가입 없이 <strong className="text-[#0F172A]">방 코드(4자리)</strong>와{' '}
                    <strong className="text-[#0F172A]">학번·이름</strong>을 입력하면 실시간 시범 화면을 보고 과제를 제출할 수 있습니다.
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">방 코드 (4자리)</label>
                      <input
                        value={roomInput}
                        onChange={(e) => setRoomInput(e.target.value.trim())}
                        placeholder="예: 4821"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] font-mono focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">학번</label>
                      <input
                        value={studentIdInput}
                        onChange={(e) => setStudentIdInput(e.target.value)}
                        placeholder="예: 20315"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">이름</label>
                      <input
                        value={studentNameInput}
                        onChange={(e) => setStudentNameInput(e.target.value)}
                        placeholder="예: 김민준"
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] focus:outline-none focus:border-[#02A2EC] focus:bg-white"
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
                    className="w-full py-2.5 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold transition-colors"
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
              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-slate-700 font-semibold">수업 방 코드:</span>
                  <input
                    value={session.role === 'teacher' ? session.roomCode : teacherRoomInput}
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

                {session.role === 'teacher' ? (
                  <button
                    onClick={onLeaveRoom}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold"
                  >
                    실시간 방송 종료
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (!teacherRoomInput) return;
                      onStartTeacherRoom(teacherRoomInput);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold"
                  >
                    실시간 방송 시작
                  </button>
                )}
              </div>

              {/* Records Dashboard */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-[#0F172A]">학생 제출 기록</h3>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600 font-medium">
                      {recordsMode === 'supabase' ? 'Supabase DB' : '로컬 테스트'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        loadRecords(session.role === 'teacher' ? session.roomCode : teacherRoomInput)
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium"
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
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#2DD48F]/60 text-emerald-700 font-semibold disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV 다운로드
                    </button>
                  </div>
                </div>

                {records.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-white border border-slate-200/80 text-slate-400">
                    아직 제출된 학생 기록이 없습니다. 학생이 [과제 제출]을 누르면 이곳에 자동으로 기록됩니다.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50 text-slate-600 text-[11px] border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">학번/이름</th>
                          <th className="px-3 py-2">단계</th>
                          <th className="px-3 py-2">완성도</th>
                          <th className="px-3 py-2">활동 소감</th>
                          <th className="px-3 py-2 text-right">회로 보기</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {records.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-semibold text-[#0F172A] whitespace-nowrap">
                              {rec.student_id} {rec.student_name}
                            </td>
                            <td className="px-3 py-2 text-slate-600 max-w-[140px] truncate">
                              {rec.lesson_title}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`font-bold ${
                                  rec.score === 100 ? 'text-emerald-600' : 'text-amber-600'
                                }`}
                              >
                                {rec.score}%
                              </span>
                              <span className="text-slate-400 ml-1">
                                ({rec.passed_rules}/{rec.total_rules})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-500 max-w-[160px] truncate">
                              {rec.reflection || '-'}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={() => {
                                  onInspectStudentCircuit(rec);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#E0F5FE] hover:bg-[#BAE6FD] text-[#0284C7] font-semibold"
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
            <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200/80">
              <p className="text-slate-600 leading-relaxed">
                Supabase 프로젝트의 <strong className="text-[#0F172A]">Project URL</strong>과{' '}
                <strong className="text-[#0F172A]">anon public key</strong>를 입력하면 실시간 수업 방송과 학생 DB 저장이 활성화됩니다.
                <br />
                <span className="text-slate-400">
                  (Vercel 배포 시 환경변수 <code>VITE_SUPABASE_URL</code>,{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code>에 설정하면 자동 적용됩니다.)
                </span>
              </p>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Supabase Project URL</label>
                <input
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxxxxxx.supabase.co"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] font-mono focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Supabase Anon Public Key</label>
                <input
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[#0F172A] font-mono focus:outline-none focus:border-[#02A2EC] focus:bg-white"
                />
              </div>
              <button
                onClick={() => {
                  saveLocalSupabaseConfig(sbUrl, sbKey);
                  setSbSaved(true);
                  window.setTimeout(() => setSbSaved(false), 2000);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                {sbSaved ? '저장 완료!' : '이 브라우저에 Supabase 설정 저장'}
              </button>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500 leading-relaxed">
                Supabase SQL Editor에서 프로젝트 내 <code>supabase/schema.sql</code> 파일을 한 번
                실행해 <code>student_submissions</code> 테이블을 만들어 주세요.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
