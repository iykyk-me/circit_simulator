import React from 'react';
import {
  Play,
  FolderKanban,
  Radio,
  Calendar,
  ArrowRight,
  Check,
  ExternalLink,
  Lock,
  LogOut,
  Usb,
  Download,
  FileSpreadsheet,
  Code2,
  Cpu,
  SlidersHorizontal,
  ShieldCheck,
  Clock,
  FileText,
  Video,
  Puzzle,
} from 'lucide-react';
import { ClassSchedule, Lesson } from '../types/circuit';
import { TeacherAuthSession } from '../engine/supabaseClassroom';
import { PicoLogo } from './PicoLogo';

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
    <div className="h-screen w-screen overflow-y-auto bg-white text-slate-900 scroll-smooth">
      {/* Top Minimal Navigation */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2.5 shrink-0">
            <PicoLogo className="w-7 h-7" />
            <span className="text-[15px] font-bold tracking-tight text-slate-900">
              피코 클래스
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-500">
            <a href="#solutions" className="hover:text-slate-900 transition-colors">
              솔루션
            </a>
            <a href="#features" className="hover:text-slate-900 transition-colors">
              주요 기능
            </a>
            <a href="#schedules" className="hover:text-slate-900 transition-colors">
              수업 편성
            </a>
            <button
              type="button"
              onClick={onGoToStudentPage}
              className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
            >
              학생 입장
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isLoggedIn ? (
              <>
                <span className="hidden lg:inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium">
                  {teacherAuth?.email}
                </span>
                <button
                  type="button"
                  onClick={onOpenLessonStudio}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  수업 스튜디오
                </button>
                <button
                  type="button"
                  onClick={onStartTeacherSimulator}
                  className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold shadow-sm transition-colors"
                >
                  시뮬레이터
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="강사 로그아웃"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onStartDemoPreview}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                  예시 미리보기
                </button>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="px-4 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold shadow-sm transition-colors"
                >
                  강사 로그인
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-20 space-y-24">
        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden rounded-[28px] border border-slate-200/80 clean-dot-bg px-6 py-20 sm:py-28 lg:py-32">
          {/* Top-Left Floating Note + Check Squircle */}
          <div className="hidden lg:block absolute top-10 left-8 select-none pointer-events-none">
            <div className="relative w-52 p-4 rounded-xl bg-[#FEF08A] text-slate-800 soft-float-shadow -rotate-3 border border-amber-200/70">
              <div className="w-2.5 h-2.5 rounded-full bg-rose-500 mx-auto -mt-5 mb-2 shadow-sm" />
              <p className="text-[12px] font-medium leading-relaxed text-slate-800/90">
                코딩 전 회로와 하드웨어 연결 상태를 웹에서 먼저 확인하세요.
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-100 soft-float-shadow flex items-center justify-center -mt-4 ml-4 rotate-3">
              <div className="w-7 h-7 rounded-lg bg-[#02A2EC] text-white flex items-center justify-center">
                <Check className="w-4 h-4 stroke-[2.8]" />
              </div>
            </div>
          </div>

          {/* Top-Right Floating Class Reminder + USB Squircle */}
          <div className="hidden lg:block absolute top-10 right-8 select-none pointer-events-none">
            <div className="relative">
              <div className="w-56 p-4 rounded-2xl bg-white/95 border border-slate-200/80 soft-float-shadow rotate-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-900">오늘의 수업</span>
                  <span className="text-[10px] font-mono font-semibold text-[#0284C7] bg-[#E0F5FE] px-2 py-0.5 rounded-md">
                    교실 {schedules[0]?.roomCode ?? '4821'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-800 truncate">
                    {schedules[0]?.schoolName ?? '피지컬 코딩 기초반'}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500">
                    <Clock className="w-3 h-3 text-[#02A2EC]" />
                    <span>{schedules[0]?.classGroup ?? '1회차 · 실습'}</span>
                  </div>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-100 soft-float-shadow flex items-center justify-center absolute -left-6 top-6 -rotate-6">
                <Usb className="w-5 h-5 text-slate-800" />
              </div>
            </div>
          </div>

          {/* Bottom-Left Floating Progress Card */}
          <div className="hidden lg:block absolute bottom-8 left-10 select-none pointer-events-none">
            <div className="w-60 p-4 rounded-2xl bg-white/95 border border-slate-200/80 soft-float-shadow -rotate-2 space-y-3">
              <div className="text-[11px] font-semibold text-slate-900">실습 진행 현황</div>
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-slate-700">회로 연결·검증</span>
                    <span className="font-mono text-slate-400">100%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full w-full rounded-full bg-[#02A2EC]" />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-slate-700">텍스트 코딩 테스트</span>
                    <span className="font-mono text-slate-400">78%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full w-[78%] rounded-full bg-[#2DD48F]" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-Right Floating Export / Tools Card */}
          <div className="hidden lg:block absolute bottom-8 right-10 select-none pointer-events-none">
            <div className="w-56 p-4 rounded-2xl bg-white/95 border border-slate-200/80 soft-float-shadow rotate-2 space-y-3">
              <div className="text-[11px] font-semibold text-slate-900">웹 테스트 · 내보내기</div>
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center -rotate-6">
                  <Code2 className="w-5 h-5 text-[#02A2EC]" />
                </div>
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center">
                  <Download className="w-5 h-5 text-[#0F172A]" />
                </div>
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center rotate-6">
                  <FileSpreadsheet className="w-5 h-5 text-[#2DD48F]" />
                </div>
              </div>
            </div>
          </div>

          {/* Center Hero Content */}
          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-7">
            <div className="w-20 h-20 mx-auto rounded-[22px] bg-white p-1.5 border border-slate-200/70 soft-float-shadow flex items-center justify-center">
              <PicoLogo className="w-full h-full" />
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.15]">
                <span className="block text-[#0F172A]">회로 검증과 코딩 실습</span>
                <span className="block text-slate-400">하나의 화면에서</span>
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-500 font-normal">
                피지컬 코딩, 회로 시뮬레이션·검증, 실습, 평가 기록까지 한 번에.
              </p>
            </div>

            <div className="pt-1 flex items-center justify-center">
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={onStartTeacherSimulator}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  시뮬레이터 열기
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  강사 로그인
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 2. SOLUTIONS & WORKSPACE SHOWCASE */}
        <section id="solutions" className="space-y-10">
          <div className="text-center space-y-3">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-white border border-slate-200/80 text-[11px] font-semibold text-slate-600 soft-pill-shadow">
              Solutions
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900">
              수업 준비와 진행을 간결하게
            </h2>
          </div>

          {/* 3-Column Core Value Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 border-y border-slate-200/80 bg-white">
            <div className="p-6 space-y-2">
              <ShieldCheck className="w-4 h-4 text-[#02A2EC]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">회로 시뮬레이션·검증</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                오배선과 합선 여부를 실시간으로 확인합니다.
              </p>
            </div>
            <div className="p-6 space-y-2">
              <Usb className="w-4 h-4 text-[#02A2EC]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">코딩 전 하드웨어 연결 확인</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                실물 하드웨어를 연결해 코딩 전 정상 연결 상태를 웹에서 바로 확인합니다.
              </p>
            </div>
            <div className="p-6 space-y-2">
              <Code2 className="w-4 h-4 text-[#02A2EC]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">텍스트 코딩 테스트·내보내기</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                웹에서 코드를 바로 테스트하고 다운로드해 다른 IDE에서 이어서 사용할 수 있습니다.
              </p>
            </div>
          </div>

          {/* Pico Sky Framed Workspace Mockup */}
          <div className="relative rounded-[28px] bg-gradient-to-b from-[#38BDF8] via-[#02A2EC] to-[#0284C7] p-4 sm:p-8 lg:p-10 overflow-hidden">
            {/* Floating Side Badges */}
            <div className="hidden md:flex w-11 h-11 rounded-2xl bg-white soft-float-shadow items-center justify-center absolute left-4 top-1/2 -translate-y-1/2 -rotate-6 z-20 text-xs font-bold text-[#0F172A]">
              OK
            </div>
            <div className="hidden md:flex w-11 h-11 rounded-2xl bg-white soft-float-shadow items-center justify-center absolute right-4 top-1/3 rotate-6 z-20">
              <div className="w-6 h-6 rounded-md bg-[#2DD48F] text-white flex items-center justify-center">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>

            {/* Clean Light App Mockup Window */}
            <div className="relative z-10 rounded-2xl bg-white border border-white/60 shadow-2xl overflow-hidden">
              {/* Mockup Header */}
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <PicoLogo className="w-6 h-6" />
                  <span className="text-xs font-bold text-[#0F172A]">피코 클래스 워크스페이스</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2DD48F]" />
                    하드웨어 연결 확인됨
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#02A2EC] text-white text-[11px] font-semibold">
                    <Play className="w-3 h-3 fill-current" />
                    실행
                  </span>
                </div>
              </div>

              {/* Mockup Body */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                {/* Left Parts List */}
                <div className="lg:col-span-3 p-4 space-y-3 bg-slate-50/40">
                  <div className="text-[11px] font-semibold text-slate-400">부품 목록</div>
                  <div className="space-y-1.5 text-xs">
                    {['컨트롤러 보드', 'LED 모듈', '센서 모듈', '저항 · 배선'].map((part, i) => (
                      <div
                        key={part}
                        className={`px-3 py-2 rounded-lg flex items-center justify-between ${
                          i === 0
                            ? 'bg-white border border-slate-200 font-semibold text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        <span>{part}</span>
                        <Cpu className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Center Circuit Verification Canvas */}
                <div className="lg:col-span-5 p-5 clean-dot-bg flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">회로 시뮬레이션 · 검증</span>
                    <span className="text-[11px] font-medium text-emerald-600 bg-white px-2.5 py-0.5 rounded-full border border-emerald-200">
                      정상 배선
                    </span>
                  </div>

                  {/* Minimal Circuit Diagram Representation */}
                  <div className="my-2 p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-[#0F172A]">PIN 13 → LED</span>
                      <span className="px-2 py-0.5 rounded bg-[#E0F5FE] text-[#0284C7] font-mono font-semibold">
                        HIGH
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white font-mono text-[10px]">
                        MCU
                      </div>
                      <div className="flex-1 h-0.5 bg-[#02A2EC] relative">
                        <span className="w-2 h-2 rounded-full bg-[#02A2EC] absolute right-0 -top-[3px]" />
                      </div>
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#FBBF24]/60 text-amber-800 font-mono text-[10px] font-semibold">
                        OUTPUT
                      </div>
                      <div className="flex-1 h-0.5 bg-slate-300" />
                      <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 font-mono text-[10px]">
                        GND
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>합선 · 오배선 감지 대기 중</span>
                    <span className="font-mono text-slate-700">5.0V · 정상</span>
                  </div>
                </div>

                {/* Right Text Code Test & Export */}
                <div className="lg:col-span-4 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-400">텍스트 코딩 테스트</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0284C7]">
                      <Download className="w-3 h-3" />
                      코드 다운로드
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0F172A] text-slate-200 font-mono text-[11px] leading-relaxed space-y-1">
                    <div>
                      <span className="text-sky-400">void</span> setup() {'{'}
                    </div>
                    <div className="pl-3">pinMode(13, OUTPUT);</div>
                    <div>{'}'}</div>
                    <div>
                      <span className="text-sky-400">void</span> loop() {'{'}
                    </div>
                    <div className="pl-3">digitalWrite(13, HIGH);</div>
                    <div>{'}'}</div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>웹 테스트 후 외부 IDE로 내보내기</span>
                    <span className="font-semibold text-slate-800">준비됨</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. FEATURES BENTO GRID */}
        <section
          id="features"
          className="rounded-[32px] bg-[#F7F8FA] border border-slate-200/70 px-5 sm:px-8 py-14 space-y-10"
        >
          <div className="text-center space-y-3">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-white border border-slate-200/80 text-[11px] font-semibold text-slate-600 soft-pill-shadow">
              Features
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900">
              수업에 필요한 모든 도구를 한곳에
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Row 1 Left (Narrow): Live Broadcast */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/70 p-6 flex flex-col justify-between gap-6">
              <div className="space-y-2.5 pt-2">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#E0F5FE] text-[#02A2EC] flex items-center justify-center">
                      <Radio className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#0F172A]">실시간 방 연결</div>
                      <div className="text-[11px] text-slate-400">학생 24명 접속 중</div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#0284C7] bg-white px-2.5 py-1 rounded-lg border border-slate-200/80">
                    4821
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm ml-6 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700">김민준 · 제출 완료</span>
                    <span className="text-emerald-600 font-semibold">검증 통과</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700">이서연 · 실습 중</span>
                    <span className="text-slate-400">진행 중</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">실시간 수업 방송</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  교실 코드로 화면을 동기화하고 학생 제출을 받습니다.
                </p>
              </div>
            </div>

            {/* Row 1 Right (Wide): School & Date Scheduling */}
            <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/70 p-6 flex flex-col justify-between gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
                <div className="sm:col-span-7 p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                    <span>학교 · 날짜별 편성</span>
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  {(schedules.slice(0, 2).length > 0
                    ? schedules.slice(0, 2)
                    : [
                        { id: 'ex1', date: '2026-04-12', schoolName: '기초반', roomCode: '4821' },
                        { id: 'ex2', date: '2026-04-19', schoolName: '심화반', roomCode: '7392' },
                      ]
                  ).map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200/70 flex items-center justify-between text-[11px]"
                    >
                      <span className="font-medium text-slate-800 truncate">{item.schoolName}</span>
                      <span className="font-mono text-slate-400 shrink-0">{item.date}</span>
                    </div>
                  ))}
                </div>

                <div className="sm:col-span-5 p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-center justify-center gap-2">
                  <div className="w-20 h-20 rounded-full border-[6px] border-slate-200 border-t-[#02A2EC] border-r-[#02A2EC] flex items-center justify-center">
                    <span className="text-sm font-bold text-[#0F172A]">85%</span>
                  </div>
                  <span className="text-[11px] text-slate-500">차시 평균 완료율</span>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">학교·날짜별 편성</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  일정별 커리큘럼과 전용 교실 코드를 미리 구성해 바로 시작합니다.
                </p>
              </div>
            </div>

            {/* Row 2 Left (Wide): Step-by-step Practice & CSV Evaluation */}
            <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/70 p-6 flex flex-col justify-between gap-6">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">실습 · 평가 타임라인</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 font-medium">
                    <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
                    CSV 내보내기
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] w-14 text-slate-400 font-mono">STEP 01</span>
                    <div className="flex-1 h-6 rounded-lg bg-[#E0F5FE] border border-[#02A2EC]/30 px-2.5 flex items-center text-[11px] font-medium text-[#0284C7]">
                      회로 연결 및 오배선 검증
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] w-14 text-slate-400 font-mono">STEP 02</span>
                    <div className="flex-1 h-6 rounded-lg bg-[#2DD48F]/15 border border-[#2DD48F]/40 px-2.5 flex items-center text-[11px] font-medium text-emerald-700 ml-6">
                      코딩 테스트 · 루브릭 평가 기록
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">실습 · 평가 기록</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  단계별 실습 결과, 루브릭 퀴즈 점수, 학생 소감을 CSV로 자동 정리합니다.
                </p>
              </div>
            </div>

            {/* Row 2 Right (Narrow, Dashed Accent): Lesson Studio */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-dashed border-slate-300 p-6 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-center gap-3 pt-4">
                <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center gap-1 -rotate-6">
                  <Video className="w-4 h-4 text-slate-700" />
                  <span className="text-[9px] text-slate-500">영상</span>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-[#02A2EC] text-white shadow-md flex flex-col items-center justify-center gap-1">
                  <SlidersHorizontal className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">스튜디오</span>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center gap-1 rotate-6">
                  <FileText className="w-4 h-4 text-slate-700" />
                  <span className="text-[9px] text-slate-500">PDF</span>
                </div>
              </div>

              <div className="space-y-1 text-center">
                <h3 className="text-base font-bold text-slate-900">수업 스튜디오</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  이론 자료와 커스텀 부품을 수업에 맞게 자유롭게 구성합니다.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. SCHEDULED CLASSES (LIVE DATA) */}
        <section id="schedules" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                준비된 수업
              </h2>
              <p className="text-xs text-slate-500">
                {isLoggedIn
                  ? '편성된 수업을 선택하면 해당 차시와 교실 코드가 바로 열립니다.'
                  : '강사 로그인 후 수업 교실을 열고 편성을 관리할 수 있습니다.'}
              </p>
            </div>
            <button
              type="button"
              onClick={isLoggedIn ? onOpenLessonStudio : onOpenLogin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:text-[#02A2EC] transition-colors"
            >
              {isLoggedIn ? (
                <>
                  <FolderKanban className="w-3.5 h-3.5" />
                  수업 편성 관리
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  로그인 후 편성
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {schedules.map((s) => (
              <div
                key={s.id}
                className="p-5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-slate-400">{s.date}</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-semibold">
                      교실 {s.roomCode}
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{s.schoolName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{s.classGroup}</div>
                  </div>
                  {s.memo && <p className="text-xs text-slate-500 line-clamp-2">{s.memo}</p>}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {s.lessonIds.map((lid, idx) => {
                      const found = lessons.find((l) => l.id === lid);
                      if (!found) return null;
                      return (
                        <span
                          key={lid}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 text-slate-600"
                        >
                          {idx + 1}. {found.title.replace(/^\d+단계\.\s*/, '')}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (isLoggedIn ? onActivateSchedule(s) : onOpenLogin())}
                  className={`w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-semibold text-xs transition-colors ${
                    isLoggedIn
                      ? 'bg-[#02A2EC] hover:bg-[#0284C7] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {isLoggedIn ? (
                    <>
                      <Radio className="w-3.5 h-3.5" />
                      수업 시작
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      로그인 후 시작
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="pt-8 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Puzzle className="w-3.5 h-3.5 text-slate-400" />
            <span>피코 클래스 · Physical Coding Class</span>
          </div>
          <button
            type="button"
            onClick={onGoToStudentPage}
            className="hover:text-slate-600 transition-colors"
          >
            학생 입장 화면(/) →
          </button>
        </footer>
      </main>
    </div>
  );
};
