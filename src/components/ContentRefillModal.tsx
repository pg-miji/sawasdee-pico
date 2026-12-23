import React from 'react';
import { Sparkles, X, Loader2, FolderInput } from 'lucide-react';

interface ContentRefillModalProps {
  isOpen: boolean;
  onClose: (dismissToday: boolean) => void;
  hasAiBackend: boolean;
  remainingLessons: number;
  remainingCulture: number;
  isGenerating: boolean;
  onGenerateMissing: () => Promise<void>;
  onOpenSettings: () => void;
}

export const ContentRefillModal: React.FC<ContentRefillModalProps> = ({
  isOpen,
  onClose,
  hasAiBackend,
  remainingLessons,
  remainingCulture,
  isGenerating,
  onGenerateMissing,
  onOpenSettings,
}) => {
  if (!isOpen) return null;

  const lessonsLow = remainingLessons <= 7;
  const cultureLow = remainingCulture <= 7;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      onClick={() => onClose(false)}
      role="dialog"
      aria-modal="true"
      aria-label="콘텐츠 보충 안내"
    >
      <div
        className="bg-white w-full max-w-sm rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#E8753D]">
            <Sparkles className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-black text-[#292923]">새 콘텐츠가 곧 필요해요</h3>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={() => onClose(false)}
            className="p-1.5 rounded-xl bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#F7F3E9] rounded-2xl p-4 border border-[#E9DFCD] space-y-2 text-xs font-bold text-[#292923]">
          <div className="flex items-center justify-between">
            <span>학습 · 오늘의 문장</span>
            <span className={lessonsLow ? 'text-[#E8753D] font-black' : 'text-[#365B45] font-black'}>
              잔여 {remainingLessons}일 {lessonsLow ? '(보충 필요)' : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>오늘의 문화</span>
            <span className={cultureLow ? 'text-[#E8753D] font-black' : 'text-[#365B45] font-black'}>
              잔여 {remainingCulture}일 {cultureLow ? '(보충 필요)' : ''}
            </span>
          </div>
        </div>

        {hasAiBackend ? (
          <>
            <p className="text-xs text-[#292923]/80 font-medium leading-relaxed break-keep">
              부족한 영역의 새로운 7일치 콘텐츠를 한 번에 이어서 생성할 수 있어요.
            </p>
            <button
              type="button"
              disabled={isGenerating}
              onClick={onGenerateMissing}
              className="w-full py-3.5 min-h-[46px] bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isGenerating ? '생성 중...' : '부족한 콘텐츠 7일치 만들기'}</span>
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-[#292923]/80 font-medium leading-relaxed break-keep">
              현재 GitHub Pages(정적 웹)에서는 보안상 서버 API 키를 쓸 수 없어 AI 콘텐츠를 직접 생성할 수 없습니다.
              AI Studio 주소에서 새 7일치를 생성한 뒤 <strong>설정 → JSON 백업/복원</strong>으로 옮겨오거나, AI Studio 주소를 홈 화면에 추가해 사용하시면 자동 보충됩니다.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose(false);
                onOpenSettings();
              }}
              className="w-full py-3.5 min-h-[46px] bg-[#365B45] hover:bg-[#2d4d3b] text-white text-xs font-extrabold rounded-2xl flex items-center justify-center gap-2"
            >
              <FolderInput className="w-4 h-4" />
              <span>설정에서 백업·복원 열기</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onClose(true)}
          className="w-full py-2.5 text-xs font-bold text-[#292923]/65 underline"
        >
          오늘 하루 다시 보지 않기
        </button>
      </div>
    </div>
  );
};
