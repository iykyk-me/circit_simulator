import React from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FileText,
  Sprout,
  Save,
} from 'lucide-react';
import {
  CropResearch,
  Lesson,
  ProjectReflection,
  ValidationResult,
} from '../types/circuit';
import {
  countFilledReflectionFields,
  PROJECT_REFLECTION_FIELDS,
} from '../engine/projectReflection';

interface ProjectCompleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  lesson: Lesson;
  validation: ValidationResult;
  quizCorrect: number;
  quizTotal: number;
  cropResearch: CropResearch;
  onCropResearchChange: (next: CropResearch) => void;
  projectReflection: ProjectReflection;
  onProjectReflectionChange: (next: ProjectReflection) => void;
  isSaving: boolean;
  onConfirmSave: () => void | Promise<void>;
}

export const ProjectCompleteModal: React.FC<ProjectCompleteModalProps> = ({
  isOpen,
  onClose,
  lesson,
  validation,
  quizCorrect,
  quizTotal,
  cropResearch,
  onCropResearchChange,
  projectReflection,
  onProjectReflectionChange,
  isSaving,
  onConfirmSave,
}) => {
  if (!isOpen) return null;

  const filledCount = countFilledReflectionFields(projectReflection);
  const totalFields = PROJECT_REFLECTION_FIELDS.length;
  const hasEmptyFields = filledCount < totalFields;
  const isMod07 = lesson.id === 'mod07-my-crop-project';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <FileText className="w-4.5 h-4.5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A]">프로젝트 완료 저장</h2>
              <p className="text-[11px] text-slate-500 truncate">{lesson.title}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 bg-slate-50/50 text-xs">
          {/* Status Summary Bar */}
          <div className="p-3 rounded-xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">회로 완성도</span>
                {validation.hasShortCircuit ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    <AlertTriangle className="w-3 h-3" />
                    합선 주의
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold border ${
                      validation.score === 100
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-[#E0F5FE] border-[#02A2EC]/30 text-[#0284C7]'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {validation.score}% ({validation.passedRules}/{validation.totalRules})
                  </span>
                )}
              </div>
              {quizTotal > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">퀴즈</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                    {quizCorrect}/{quizTotal}
                  </span>
                </div>
              )}
            </div>
            <span className="text-[11px] text-slate-400">
              회로 · 코드 · 작성 기록이 함께 저장됩니다.
            </span>
          </div>

          {/* Crop Research Section (mod07 only) */}
          {isMod07 && (
            <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-[#2DD48F]/60 space-y-2.5">
              <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                <Sprout className="w-4 h-4 text-emerald-600" />
                <span>내 작물 조사 기록</span>
                <span className="text-[10.5px] font-normal text-emerald-800/80">
                  (수정 시 코드 상단 주석도 함께 반영됩니다)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-emerald-800 mb-1">
                    적용할 작물 이름
                  </label>
                  <input
                    type="text"
                    value={cropResearch.cropName}
                    onChange={(e) =>
                      onCropResearchChange({ ...cropResearch, cropName: e.target.value })
                    }
                    placeholder="예: 딸기, 바질, 다육이"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-emerald-800 mb-1">
                    조사 출처
                  </label>
                  <input
                    type="text"
                    value={cropResearch.cropSource}
                    onChange={(e) =>
                      onCropResearchChange({ ...cropResearch, cropSource: e.target.value })
                    }
                    placeholder="예: 농사로 딸기 재배기술"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-emerald-800 mb-1">
                  적정 수분 기준 (최소 % ~ 최대 %, 초과 시 과습)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cropResearch.moistureMin}
                    onChange={(e) =>
                      onCropResearchChange({ ...cropResearch, moistureMin: e.target.value })
                    }
                    placeholder="예: 35"
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                  />
                  <span className="font-bold text-emerald-900">% ~</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cropResearch.moistureMax}
                    onChange={(e) =>
                      onCropResearchChange({ ...cropResearch, moistureMax: e.target.value })
                    }
                    placeholder="예: 70"
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#02A2EC]"
                  />
                  <span className="font-bold text-emerald-900">%</span>
                </div>
              </div>
            </div>
          )}

          {/* Project Reflection Section */}
          <div className="p-3.5 rounded-xl bg-white border border-[#BAE6FD] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                <span>📝 프로젝트 마무리 기록</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                  filledCount === totalFields
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-[#E0F5FE] border-[#02A2EC]/30 text-[#0284C7]'
                }`}
              >
                {filledCount}/{totalFields} 작성됨
              </span>
            </div>

            {hasEmptyFields && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-snug">
                아직 비어 있는 항목이 있어요. 간단하게라도 적어 두면 활동 정리에 도움이 됩니다.{' '}
                <span className="font-semibold">(비워 두어도 저장할 수 있어요)</span>
              </div>
            )}

            <div className="space-y-3">
              {PROJECT_REFLECTION_FIELDS.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`modal-reflection-${field.key}`}
                    className="block text-[11px] font-bold text-slate-800 mb-1"
                  >
                    {field.label}
                  </label>
                  <textarea
                    id={`modal-reflection-${field.key}`}
                    rows={3}
                    value={projectReflection[field.key]}
                    onChange={(e) =>
                      onProjectReflectionChange({
                        ...projectReflection,
                        [field.key]: e.target.value,
                      })
                    }
                    placeholder={field.placeholder}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50/70 focus:bg-white border border-slate-200 text-xs text-[#0F172A] leading-relaxed resize-y focus:outline-none focus:border-[#02A2EC] transition-colors"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs transition-colors disabled:opacity-40"
          >
            취소
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => {
              void onConfirmSave();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors disabled:bg-emerald-400 disabled:cursor-wait"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                저장 중...
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                프로젝트 완료 저장하기
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
