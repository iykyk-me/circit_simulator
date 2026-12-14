import React from 'react';
import {
  Sprout,
  Play,
  FolderKanban,
  Radio,
  Presentation,
  Cpu,
  FileSpreadsheet,
  Award,
  Calendar,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  Eye,
} from 'lucide-react';
import { ClassSchedule, Lesson } from '../types/circuit';
import { TeacherAuthSession } from '../engine/supabaseClassroom';

interface LandingPageProps {
  lessons: Lesson[];
  schedules: ClassSchedule[];
  teacherAuth: TeacherAuthSession | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  onStartDemoPreview: () => void;
  onStartTeacherSimulator: () => void;
  onOpenLessonStudio: () => void;
  onActivateSchedule: (schedule: ClassSchedule) => void;
  onGoToStudentPage: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lessons,
  schedules,
  teacherAuth,
  onOpenLogin,
  onLogout,
  onStartDemoPreview,
  onStartTeacherSimulator,
  onOpenLessonStudio,
  onActivateSchedule,
  onGoToStudentPage,
}) => {
  const isLoggedIn = Boolean(teacherAuth);

  return (
    <div className="h-screen w-screen overflow-y-auto bg-gradient-to-b from-sky-50/80 via-white to-emerald-50/60 text-slate-800 relative">
      {/* Cheerful Soft Background Blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 w-[500px] h-[500px] rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="absolute top-20 -right-32 w-[460px] h-[460px] rounded-full bg-sky-200/40 blur-3xl" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center shadow-md shadow-emerald-200">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-tight text-slate-900">
                  피코 클래스
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-700 font-bold">
                  강사용 포털
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Physical Coding Class</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onGoToStudentPage}
              className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition-colors"
            >
              학생 입장 화면(/)
              <ExternalLink className="w-3 h-3" />
            </button>

            {isLoggedIn ? (
              <>
                <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                  👨‍🏫 {teacherAuth?.email}
                </span>
                <button
                  onClick={onOpenLessonStudio}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition-colors"
                >
                  <FolderKanban className="w-3.5 h-3.5 text-sky-500" />
                  수업 스튜디오
                </button>
                <button
                  onClick={onStartTeacherSimulator}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-md shadow-emerald-200 transition-all"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  시뮬레이터 열기
                </button>
                <button
                  onClick={onLogout}
                  title="강사 로그아웃"
                  className="p-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-500 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={onStartDemoPreview}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-sm transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-500" />
                  예시 미리보기
                </button>
                <button
                  onClick={onOpenLogin}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-md shadow-emerald-200 transition-all"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  강사 로그인
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Instructor Content */}
      <main className="relative z-10 max-w-6xl mx-auto px-6 py-12 space-y-16">
        {/* Clean Centered Instructor Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-100/80 border border-emerald-200 text-emerald-700 text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            초·중·고 피지컬 코딩 수업을 한 화면으로 통합한 플랫폼
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.2]">
            회로 연결부터{' '}
            <span className="bg-gradient-to-r from-emerald-500 to-sky-500 bg-clip-text text-transparent">
              생기부 세특
            </span>
            까지,
            <br />
            쉽고 즐거운 피지컬 코딩 교실
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            이론 자료(유튜브·슬라이드·PDF)를 보여주고, 브레드보드 시뮬레이션과 실물 아두이노 테스트를
            마친 뒤, 루브릭 퀴즈와 학생 소감까지{' '}
            <strong className="text-slate-900">학교·날짜별 생기부 엑셀(CSV)</strong>로 자동 정리하세요.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isLoggedIn ? (
              <>
                <button
                  onClick={onOpenLessonStudio}
                  className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-extrabold text-sm shadow-lg shadow-emerald-200 transition-all"
                >
                  <FolderKanban className="w-4 h-4" />
                  학교·날짜별 수업 편성 & 컨텐츠 관리
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onStartTeacherSimulator}
                  className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-sky-50 border-2 border-slate-200 text-slate-800 font-bold text-sm shadow-sm transition-colors"
                >
                  <Cpu className="w-4 h-4 text-sky-500" />
                  시뮬레이터 바로 열기
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={onOpenLogin}
                  className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-extrabold text-sm shadow-lg shadow-emerald-200 transition-all"
                >
                  <LogIn className="w-4 h-4" />
                  강사 로그인하고 내 수업 열기
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onStartDemoPreview}
                  className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-sky-50 border-2 border-slate-200 text-slate-800 font-bold text-sm shadow-sm transition-colors"
                >
                  <Eye className="w-4 h-4 text-sky-500" />
                  로그인 없이 예시 시뮬레이터 체험하기
                </button>
              </>
            )}
          </div>

          {/* Quick Stats */}
          <div className="inline-flex flex-wrap items-center justify-center gap-6 px-6 py-3 rounded-2xl bg-white/90 border border-slate-200 shadow-sm text-xs text-slate-500">
            <div>
              <span className="text-base font-black text-slate-900">{lessons.length}</span>개 컨텐츠 라이브러리
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <div>
              <span className="text-base font-black text-slate-900">{schedules.length}</span>개 학교·날짜 수업 편성
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <div>
              학생 입장 <span className="font-mono text-sky-600 font-bold">/ (방 코드 입력)</span>
            </div>
          </div>
        </section>

        {/* Scheduled Classes by School & Date */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-500" />
                {isLoggedIn
                  ? '학교·날짜별 준비된 수업 바로 시작'
                  : '학교·날짜별 수업 편성 예시 (강사 로그인 시 관리 가능)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isLoggedIn
                  ? '미리 편성해 둔 학교 수업을 클릭하면 해당 차시 흐름과 전용 방 코드가 즉시 열립니다.'
                  : '비로그인 상태에서는 예시 구성을 확인할 수 있으며, 강사 로그인 후 실제 수업 방을 열 수 있습니다.'}
              </p>
            </div>
            <button
              onClick={isLoggedIn ? onOpenLessonStudio : onOpenLogin}
              className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
            >
              {isLoggedIn ? '+ 새 학교 수업 편성 →' : '🔒 로그인 후 편성하기 →'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {schedules.map((s) => (
              <div
                key={s.id}
                className="p-5 rounded-3xl bg-white border-2 border-slate-100 hover:border-emerald-300 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold text-sky-600">{s.date}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-mono font-bold">
                      방 {s.roomCode}
                    </span>
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {s.schoolName}{' '}
                    <span className="text-slate-500 font-medium text-xs">· {s.classGroup}</span>
                  </div>
                  {s.memo && <p className="text-xs text-slate-500 line-clamp-2">{s.memo}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.lessonIds.map((lid, idx) => {
                      const found = lessons.find((l) => l.id === lid);
                      if (!found) return null;
                      return (
                        <span
                          key={lid}
                          className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-medium"
                        >
                          {idx + 1}. {found.title.replace(/^\d+단계\.\s*/, '')}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <button
                  onClick={() => (isLoggedIn ? onActivateSchedule(s) : onOpenLogin())}
                  className={`w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold text-xs transition-colors ${
                    isLoggedIn
                      ? 'bg-emerald-50 hover:bg-emerald-500 text-emerald-700 hover:text-white border border-emerald-200'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  {isLoggedIn ? (
                    <>
                      <Radio className="w-3.5 h-3.5" />이 수업 바로 시작 (실시간 방 열기)
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-500" />강사 로그인 후 수업 시작
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 4 Core Platform Pillars */}
        <section className="space-y-5">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-extrabold text-slate-900">강사님을 위해 설계된 4단계 수업 흐름</h2>
            <p className="text-xs text-slate-500">
              외부 도구로 이동하지 않고 하나의 브라우저 탭에서 모든 수업 활동을 완결합니다.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Presentation,
                color: 'text-sky-600',
                bg: 'bg-sky-100',
                step: 'STEP 01',
                title: '멀티미디어 수업 이론',
                desc: '유튜브 영상, MP4 파일, 구글 슬라이드, PDF, PPTX를 이론 탭에 바로 임베드해 설명합니다.',
              },
              {
                icon: Cpu,
                color: 'text-emerald-600',
                bg: 'bg-emerald-100',
                step: 'STEP 02',
                title: '회로 시뮬레이션 · 실물 제어',
                desc: '브레드보드 자동 스냅, 합선·오배선 판별, 웹 3초 브릿지 설치로 실물 아두이노까지 테스트합니다.',
              },
              {
                icon: FileSpreadsheet,
                color: 'text-amber-600',
                bg: 'bg-amber-100',
                step: 'STEP 03',
                title: '엑셀·구글시트 루브릭 평가',
                desc: '엑셀 양식이나 구글 시트 링크로 루브릭 기준과 형성평가 문항을 한 번에 업로드하고 자동 채점합니다.',
              },
              {
                icon: Award,
                color: 'text-purple-600',
                bg: 'bg-purple-100',
                step: 'STEP 04',
                title: '생기부 세특 자동 정리',
                desc: '학생별 회로 완성도·퀴즈 점수·수정 코드·소감을 바탕으로 세특 참고 초안이 담긴 엑셀(CSV)을 추출합니다.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="p-5 rounded-3xl bg-white border-2 border-slate-100 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${item.bg}`}>
                      <Icon className={`w-5 h-5 ${item.color}`} />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-slate-400">{item.step}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="pt-6 pb-10 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>피코 클래스 · Physical Coding Class</span>
          <span>초·중·고 피지컬 코딩 통합 실습 플랫폼</span>
        </footer>
      </main>
    </div>
  );
};
