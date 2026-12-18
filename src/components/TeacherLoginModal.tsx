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
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden text-slate-900">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E0F5FE] text-[#02A2EC] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">강사 로그인</h2>
              <p className="text-[11px] text-slate-500">
                수업 편성, 실시간 방송, 평가 기록을 관리합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Mode Tabs */}
        <div className="flex border-b border-slate-100 text-xs font-semibold bg-slate-50/60">
          <button
            type="button"
            onClick={() => {
              setMode('supabase');
              setError(null);
            }}
            className={`flex-1 py-2.5 border-b-2 transition-colors ${
              mode === 'supabase'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            이메일 계정
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError(null);
            }}
            className={`flex-1 py-2.5 border-b-2 transition-colors ${
              mode === 'pin'
                ? 'border-[#02A2EC] text-[#0284C7] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            강사 PIN
          </button>
        </div>

        <div className="p-5 text-xs space-y-4">
          {mode === 'supabase' ? (
            <form onSubmit={handleSupabaseLogin} className="space-y-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  이메일
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teacher@school.kr"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  비밀번호
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all"
                />
              </div>
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-sm transition-colors disabled:opacity-50"
              >
                {loading ? '확인 중...' : '로그인'}
              </button>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Supabase Authentication에 등록된 강사 이메일·비밀번호로 로그인합니다.
              </p>
            </form>
          ) : (
            <form onSubmit={handlePinLogin} className="space-y-3">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  강사 PIN
                </label>
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="PIN 입력 (기본값: 1234)"
                  autoFocus
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono text-center tracking-[0.25em] focus:outline-none focus:border-[#02A2EC] focus:bg-white focus:ring-4 focus:ring-[#02A2EC]/15 transition-all"
                />
              </div>
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                  {error}
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold text-sm transition-colors"
              >
                PIN으로 로그인
              </button>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                환경변수 <code>VITE_TEACHER_PIN</code>으로 강사 PIN을 설정할 수 있습니다. (미설정 시
                기본값 <code>1234</code>)
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
