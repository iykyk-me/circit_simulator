import React, { useState } from 'react';
import { ArrowRight, KeyRound, User, Hash, AlertCircle, Loader2 } from 'lucide-react';
import { PicoLogo } from './PicoLogo';

interface StudentLandingPageProps {
  initialRoomCode?: string;
  onJoinStudent: (
    roomCode: string,
    studentId: string,
    studentName: string
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onGoToTeacherPage: () => void;
}

export const StudentLandingPage: React.FC<StudentLandingPageProps> = ({
  initialRoomCode = '',
  onJoinStudent,
  onGoToTeacherPage,
}) => {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    if (!roomCode.trim() || !studentId.trim() || !studentName.trim()) {
      setErrorMsg('수업 코드, 학번, 이름을 모두 입력해 주세요.');
      return;
    }
    setErrorMsg(null);
    setIsVerifying(true);
    try {
      const res = await onJoinStudent(roomCode.trim(), studentId.trim(), studentName.trim());
      if (res && res.ok === false) {
        setErrorMsg(
          res.error || '없는 수업 코드입니다. 선생님께 수업 코드를 확인한 뒤 다시 입력해 주세요.'
        );
      }
    } catch {
      setErrorMsg('수업 교실 확인 중 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="h-screen w-screen overflow-y-auto clean-dot-bg text-slate-900 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-[20px] bg-white p-1 border border-slate-200/80 soft-float-shadow flex items-center justify-center">
            <PicoLogo className="w-full h-full" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">피코 클래스</h1>
            <p className="text-xs text-slate-500">수업 코드와 학번·이름을 입력하세요.</p>
          </div>
        </div>

        {/* Clean Entry Card */}
        <form
          onSubmit={handleSubmit}
          className="p-6 sm:p-7 rounded-3xl bg-white border border-slate-200/80 soft-float-shadow space-y-4"
        >
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
              수업 코드
            </label>
            <input
              value={roomCode}
              onChange={(e) => {
                setRoomCode(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="예: 4821"
              autoFocus={!initialRoomCode}
              className={`w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-xl font-bold text-center placeholder:indent-0 placeholder:tracking-normal placeholder:font-normal placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all ${
                roomCode ? 'tracking-[0.25em] indent-[0.25em]' : 'tracking-normal'
              }`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Hash className="w-3.5 h-3.5 text-slate-400" />
                학번
              </label>
              <input
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="예: 20315"
                autoFocus={Boolean(initialRoomCode)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                이름
              </label>
              <input
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="예: 김민준"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full mt-1 py-3 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
          >
            {isVerifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                수업 교실 확인 중...
              </>
            ) : (
              <>
                입장하기
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Subtle instructor link */}
        <div className="text-center">
          <button
            type="button"
            onClick={onGoToTeacherPage}
            className="text-xs text-slate-400 hover:text-slate-700 font-medium transition-colors"
          >
            강사용 포털(/teacher) →
          </button>
        </div>
      </div>
    </div>
  );
};
