import React, { useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Link2,
  Copy,
  Trash2,
  Download,
  Upload,
  LogOut,
  Eye,
  Cloud,
  HardDrive,
  Package,
  BookOpen,
  Cpu,
  Check,
  X,
} from 'lucide-react';
import { CircuitCourse, CircuitModule } from '../types/circuit';
import { PicoLogo } from './PicoLogo';

interface TeacherHomePageProps {
  courses: CircuitCourse[];
  modules: CircuitModule[];
  dataSource: 'supabase' | 'local';
  teacherLabel: string;
  onCreateCourse: (title: string, description: string) => void;
  onEditCourse: (courseId: string) => void;
  onDuplicateCourse: (courseId: string) => void;
  onDeleteCourse: (courseId: string) => void;
  onTogglePublishCourse: (courseId: string) => void;
  onCopyStudentLink: (courseId: string) => void;
  onCreateTemplate: (title: string) => void;
  onEditTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
  onGoToStudentView: () => void;
  onLogout: () => void;
}

export const TeacherHomePage: React.FC<TeacherHomePageProps> = ({
  courses,
  modules,
  dataSource,
  teacherLabel,
  onCreateCourse,
  onEditCourse,
  onDuplicateCourse,
  onDeleteCourse,
  onTogglePublishCourse,
  onCopyStudentLink,
  onCreateTemplate,
  onEditTemplate,
  onDeleteTemplate,
  onExportJson,
  onImportJson,
  onGoToStudentView,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'courses' | 'library'>('courses');
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [copiedCourseId, setCopiedCourseId] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const templates = modules.filter((m) => m.isTemplate);

  const handleCopyLink = (courseId: string) => {
    onCopyStudentLink(courseId);
    setCopiedCourseId(courseId);
    window.setTimeout(() => setCopiedCourseId(null), 1800);
  };

  const handleSubmitNewCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newCourseTitle.trim();
    if (!title) return;
    onCreateCourse(title, newCourseDesc.trim());
    setNewCourseTitle('');
    setNewCourseDesc('');
    setShowNewCourse(false);
  };

  const handleSubmitNewTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTemplateTitle.trim();
    if (!title) return;
    onCreateTemplate(title);
    setNewTemplateTitle('');
    setShowNewTemplate(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onImportJson(text);
  };

  return (
    <div className="h-screen w-screen overflow-y-auto bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Dark Navy Instructor Header */}
      <header className="sticky top-0 z-20 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 shrink-0">
          <PicoLogo className="w-8 h-8 shrink-0" />
          <span className="font-extrabold text-sm sm:text-base tracking-tight">피코 클래스</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#0F172A] text-[11px] font-extrabold">
            강사 모드
          </span>
        </div>

        <nav className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-xl border border-slate-700/70">
          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              activeTab === 'courses'
                ? 'bg-white text-[#0F172A]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            내 수업 ({courses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              activeTab === 'library'
                ? 'bg-white text-[#0F172A]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            모듈 보관함 ({templates.length})
          </button>
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={importRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={onExportJson}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            JSON 백업
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <Upload className="w-3.5 h-3.5" />
            불러오기
          </button>
          <button
            type="button"
            onClick={onGoToStudentView}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">학생 화면</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            title={`${teacherLabel} 로그아웃`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">로그아웃</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 flex-1">
        {activeTab === 'courses' ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
                  내 회로 수업
                </h1>
                <p className="text-sm text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                  <span>수업마다 모듈을 조합하고, 학생 링크 하나로 바로 공유하세요.</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      dataSource === 'supabase'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {dataSource === 'supabase' ? (
                      <>
                        <Cloud className="w-3 h-3" /> Supabase DB 연동됨
                      </>
                    ) : (
                      <>
                        <HardDrive className="w-3 h-3" /> 로컬 저장 모드
                      </>
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCourse(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-sm font-bold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                새 회로 수업 만들기
              </button>
            </div>

            {showNewCourse && (
              <form
                onSubmit={handleSubmitNewCourse}
                className="p-5 rounded-2xl bg-white border-2 border-[#02A2EC]/40 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#0F172A]">새 회로 수업 만들기</h2>
                  <button
                    type="button"
                    onClick={() => setShowNewCourse(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={newCourseTitle}
                    onChange={(e) => setNewCourseTitle(e.target.value)}
                    placeholder="수업 이름 (예: 스마트시티 신호등)"
                    autoFocus
                    required
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#02A2EC] text-sm font-semibold focus:outline-none"
                  />
                  <input
                    value={newCourseDesc}
                    onChange={(e) => setNewCourseDesc(e.target.value)}
                    placeholder="간단한 설명 (선택)"
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#02A2EC] text-sm focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCourse(false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-xs font-bold"
                  >
                    만들고 바로 편집하기
                  </button>
                </div>
              </form>
            )}

            {/* Course Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {courses.map((course) => {
                const orderedMods = course.moduleIds
                  .map((id) => modules.find((m) => m.id === id))
                  .filter((m): m is CircuitModule => Boolean(m));
                const isCopied = copiedCourseId === course.id;

                return (
                  <div
                    key={course.id}
                    className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onTogglePublishCourse(course.id)}
                            title="클릭하여 공개/비공개 전환"
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition-colors ${
                              course.isPublished
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            {course.isPublished ? '공개 중' : '작성 중'}
                          </button>
                          <span className="text-xs font-semibold text-slate-400">
                            {orderedMods.length}단계
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            /?course={course.id}
                          </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-[#0F172A] truncate">
                          {course.title}
                        </h3>
                        {course.description && (
                          <p className="text-xs text-slate-500 line-clamp-2">
                            {course.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Step Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {orderedMods.length === 0 ? (
                        <span className="text-xs text-slate-400">아직 추가된 단계가 없습니다.</span>
                      ) : (
                        orderedMods.map((m, idx) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E0F5FE]/70 text-[#0369A1] text-[11px] font-bold"
                          >
                            {m.title || `${idx + 1}단계`}
                            {m.hexContent && (
                              <Cpu
                                className="w-3 h-3 text-emerald-600"
                                aria-label="보드용 .hex 첨부됨"
                              />
                            )}
                          </span>
                        ))
                      )}
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditCourse(course.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white text-xs font-bold transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          회로 편집
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(course.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition-colors"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              복사됨!
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" />
                              학생 링크 복사
                            </>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDuplicateCourse(course.id)}
                          title="이 수업 복제"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          복제
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`'${course.title}' 수업을 삭제할까요?`)) {
                              onDeleteCourse(course.id);
                            }
                          }}
                          title="이 수업 삭제"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-xs font-semibold text-slate-600 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          삭제
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Shared Module Template Preview Strip */}
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-500" />
                  공용 모듈 보관함
                  <span className="text-xs font-normal text-slate-500">
                    (수업에 불러오면 독립 사본으로 복제되어 핀을 바꿔도 다른 수업이 안 깨집니다)
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('library')}
                  className="text-xs font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                >
                  전체 관리 →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {templates.slice(0, 5).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onEditTemplate(tpl.id)}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#02A2EC] hover:shadow-sm text-left transition-all space-y-1"
                  >
                    <div className="text-xs font-extrabold text-[#0F172A] truncate">
                      {tpl.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {tpl.subtitle || `${tpl.wires.length}개 연결선`}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* Library Tab */
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
                  공용 모듈 보관함
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  자주 쓰는 회로 모듈을 저장해 두고, 새 수업에 독립 사본으로 복제해 재사용하세요.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewTemplate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                새 보관함 모듈 만들기
              </button>
            </div>

            {showNewTemplate && (
              <form
                onSubmit={handleSubmitNewTemplate}
                className="p-4 rounded-2xl bg-white border-2 border-amber-300 flex flex-wrap items-center gap-3"
              >
                <input
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="모듈 이름 (예: 초음파 센서 HC-SR04)"
                  autoFocus
                  required
                  className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-400 text-sm font-semibold focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                >
                  만들고 편집
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewTemplate(false)}
                  className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-600"
                >
                  취소
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#0F172A] truncate">
                        {tpl.title}
                      </h3>
                      {tpl.hexContent && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                          .hex
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {tpl.subtitle || '설명 없음'} · 부품 {tpl.parts.length}개 · 선 {tpl.wires.length}개
                    </p>
                  </div>
                  <div className="mt-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditTemplate(tpl.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      편집
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`보관함에서 '${tpl.title}' 모듈을 삭제할까요? (이미 수업에 복제된 사본은 유지됩니다)`)) {
                          onDeleteTemplate(tpl.id);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
};
