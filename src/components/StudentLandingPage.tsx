import React, { useState } from 'react';
import { Sprout, ArrowRight, KeyRound, User, Hash, Sparkles } from 'lucide-react';

interface StudentLandingPageProps {
  initialRoomCode?: string;
  onJoinStudent: (roomCode: string, studentId: string, studentName: string) => void;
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !studentId.trim() || !studentName.trim()) {
      alert('선생님이 알려준 수업 코드, 학번, 이름을 모두 입력해 주세요.');
      return;
    }
    onJoinStudent(roomCode.trim(), studentId.trim(), studentName.trim());
  };

  return (
    <div className="h-screen w-screen overflow-y-auto bg-gradient-to-br from-sky-50 via-white to-emerald-50 text-slate-800 flex flex-col items-center justify-center p-6 relative">
      {/* Cheerful Pastel Background Blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-20 left-1/4 w-[380px] h-[380px] rounded-full bg-sky-200/50 blur-3xl" />
        <div className="absolute -bottom-24 right-1/4 w-[420px] h-[420px] rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="absolute top-1/2 -left-20 w-[260px] h-[260px] rounded-full bg-amber-200/40 blur-3xl" />
      </div>

      {/* Centered Student Entry Card */}
      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-emerald-400 via-teal-400 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-200 rotate-3">
            <Sprout className="w-9 h-9 text-white" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold mb-1.5">
              <Sparkles className="w-3 h-3" />
              재미있는 피지컬 코딩 실습실
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900">
              피코 클래스
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Physical Coding Class
            </p>
          </div>
        </div>

        {/* Join Form Card */}
        <form
          onSubmit={handleSubmit}
          className="p-7 rounded-3xl bg-white/95 border-2 border-sky-100 shadow-xl shadow-sky-200/50 space-y-4"
        >
          <div className="text-center pb-1">
            <h2 className="text-base font-extrabold text-slate-900">수업 방 입장하기 🚀</h2>
            <p className="text-xs text-slate-500 mt-1">
              선생님이 알려준 코드와 내 학번·이름을 입력해요!
            </p>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
              수업 방 코드
            </label>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="예: 4821"
              autoFocus={!initialRoomCode}
              className="w-full px-4 py-3 rounded-2xl bg-sky-50/70 border-2 border-sky-200 text-slate-900 font-mono text-xl font-extrabold tracking-[0.25em] text-center placeholder:tracking-normal placeholder:font-medium placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100 transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                <Hash className="w-3.5 h-3.5 text-sky-500" />
                학번
              </label>
              <input
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="예: 20315"
                autoFocus={Boolean(initialRoomCode)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border-2 border-slate-200 text-slate-900 text-sm font-medium placeholder:text-slate-400 focus:outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100 transition-all"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                <User className="w-3.5 h-3.5 text-sky-500" />
                이름
              </label>
              <input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="예: 김민준"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border-2 border-slate-200 text-slate-900 text-sm font-medium placeholder:text-slate-400 focus:outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100 transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full mt-2 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-extrabold text-sm shadow-lg shadow-emerald-200 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            수업 입장하기
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Subtle instructor link at the bottom */}
        <div className="text-center">
          <button
            type="button"
            onClick={onGoToTeacherPage}
            className="text-xs text-slate-400 hover:text-sky-600 font-medium transition-colors"
          >
            강사님이신가요? 강사용 포털(/teacher)로 이동 →
          </button>
        </div>
      </div>
    </div>
  );
};
