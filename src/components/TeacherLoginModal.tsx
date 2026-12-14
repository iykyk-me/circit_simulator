import React, { useState } from 'react';
import { X, Lock, Mail, KeyRound, ShieldCheck } from 'lucide-react';
import {
  getSupabaseConfig,
  signInTeacherWithPin,
  signInTeacherWithSupabase,
  TeacherAuthSession,
} from '../engine/supabaseClassroom';

interface TeacherLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoggedIn: (session: TeacherAuthSession) => void;
}

export const TeacherLoginModal: React.FC<TeacherLoginModalProps> = ({
  isOpen,
  onClose,
  onLoggedIn,
}) => {
  const sbConfigured = getSupabaseConfig().isConfigured;
  const [mode, setMode] = useState<'supabase' | 'pin'>(sbConfigured ? 'supabase' : 'pin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('이메일과 비밀번호를 입력해 주세요.');
      return;
    }
    setLoading(true);
    const res = await signInTeacherWithSupabase(email, password);
    setLoading(false);
    if (res.ok && res.session) {
      onLoggedIn(res.session);
      onClose();
    } else {
      setError(res.error || '로그인 실패');
    }
  };

  const handlePinLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = signInTeacherWithPin(pin);
    if (res.ok && res.session) {
      onLoggedIn(res.session);
      onClose();
    } else {
      setError(res.error || '인증 실패');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-white">피코 클래스 강사 로그인</h2>
              <p className="text-[11px] text-slate-400">
                로그인 후 수업 편성·실시간 방송·생기부 기록을 관리할 수 있습니다.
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

        {/* Auth Mode Tabs */}
        <div className="flex border-b border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('supabase');
              setError(null);
            }}
            className={`flex-1 py-2.5 border-b-2 transition-colors ${
              mode === 'supabase'
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Supabase 강사 계정
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError(null);
            }}
            className={`flex-1 py-2.5 border-b-2 transition-colors ${
              mode === 'pin'
                ? 'border-amber-400 text-amber-300 bg-slate-800/40'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            간편 강사 PIN 로그인
          </button>
        </div>

        <div className="p-5 text-xs space-y-4">
          {mode === 'supabase' ? (
            <form onSubmit={handleSupabaseLogin} className="space-y-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                  <Mail className="w-3.5 h-3.5" />
                  강사 이메일
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teacher@school.kr"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                  <Lock className="w-3.5 h-3.5" />
                  비밀번호
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 text-[11px]">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-50"
              >
                {loading ? '로그인 확인 중...' : '강사 로그인'}
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                💡 Supabase 대시보드 → <code>Authentication → Users → Add user</code>에서 강사
                이메일·비밀번호를 등록해 사용하세요.
              </p>
            </form>
          ) : (
            <form onSubmit={handlePinLogin} className="space-y-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  강사 접속 코드 (PIN)
                </label>
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="PIN 입력 (기본값: 1234)"
                  autoFocus
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-center tracking-[0.25em] focus:outline-none focus:border-amber-400"
                />
              </div>
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 text-[11px]">
                  {error}
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors"
              >
                PIN으로 강사 입장
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                💡 Vercel 환경변수 <code>VITE_TEACHER_PIN</code>으로 나만의 강사 PIN을 설정할 수
                있습니다. (미설정 시 테스트용 기본값 <code>1234</code>)
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
