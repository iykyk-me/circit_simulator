import React, { useState } from 'react';
import { Sprout, ArrowRight, KeyRound, User, Hash } from 'lucide-react';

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
    <div className="h-screen w-screen overflow-y-auto bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 relative">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-[420px] h-[420px] rounded-full bg-sky-500/12 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-[420px] h-[420px] rounded-full bg-emerald-500/12 blur-3xl" />
      </div>

      {/* Centered Student Entry Card */}
      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-xl shadow-emerald-500/20">
            <Sprout className="w-8 h-8 text-slate-950" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              피코 클래스
            </h1>
            <p className="text-xs text-emerald-400 font-semibold mt-0.5">
              Physical Coding Class · 학생 실습실
            </p>
          </div>
        </div>

        {/* Join Form Card */}
        <form
          onSubmit={handleSubmit}
          className="p-7 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl space-y-4"
        >
          <div className="text-center pb-1">
            <h2 className="text-base font-bold text-white">수업 방 입장하기</h2>
            <p className="text-xs text-slate-400 mt-1">
              선생님이 화면에 띄워준 코드와 내 학번·이름을 입력하세요.
            </p>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              수업 방 코드
            </label>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              placeholder="예: 4821"
              autoFocus={!initialRoomCode}
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-lg font-bold tracking-[0.25em] text-center placeholder:tracking-normal placeholder:font-normal placeholder:text-sm placeholder:text-slate-600 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
                <Hash className="w-3.5 h-3.5 text-sky-400" />
                학번
              </label>
              <input
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="예: 20315"
                autoFocus={Boolean(initialRoomCode)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
                <User className="w-3.5 h-3.5 text-sky-400" />
                이름
              </label>
              <input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="예: 김민준"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full mt-2 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all"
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
            className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
          >
            강사님이신가요? 강사용 페이지(/teacher)로 이동 →
          </button>
        </div>
      </div>
    </div>
  );
};
