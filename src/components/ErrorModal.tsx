import React, { useState } from 'react';
import { AlertTriangle, X, Loader2 } from 'lucide-react';

interface ErrorModalProps {
  isOpen: boolean;
  dayNumber: number;
  onClose: () => void;
  onSubmitReport: (dayNumber: number, reason: string, comment: string) => Promise<void>;
}

export const ErrorModal: React.FC<ErrorModalProps> = ({
  isOpen,
  dayNumber,
  onClose,
  onSubmitReport,
}) => {
  const [selectedReason, setSelectedReason] = useState('태국어 표현이 잘못된 것 같음');
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const reasons = [
    '태국어 표현이 잘못된 것 같음',
    '한국어 해석이 이상함',
    '발음이나 음성이 이상함',
    '설명이 이해되지 않음',
    '기존 콘텐츠와 중복되는 것 같음',
    '전체적으로 콘텐츠가 이상함',
    '기타 의견',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmitReport(dayNumber, selectedReason, comment);
      setComment('');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-[#E9DFCD] space-y-5">
        <div className="flex items-center justify-between border-b border-[#E9DFCD] pb-3.5">
          <div className="flex items-center gap-2 text-red-600 font-extrabold text-sm sm:text-base">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>Day {dayNumber} 콘텐츠 오류 신고</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-xl hover:bg-[#F7F3E9]"
          >
            <X className="w-5 h-5 text-[#292923]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#292923] block">
              신고 사유 선택
            </label>
            <select
              value={selectedReason}
              onChange={(e) => setSelectedReason(e.target.value)}
              className="w-full px-3 py-3 min-h-[44px] rounded-2xl border border-[#E9DFCD] bg-[#F7F3E9] text-xs font-extrabold text-[#292923]"
            >
              {reasons.map((r, i) => (
                <option key={i} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#292923] block">
              추가 의견 (선택사항)
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="수정이나 확인이 필요한 부분을 남겨주시면 AI가 전체 3영역을 검수합니다."
              rows={3}
              className="w-full px-3 py-3 rounded-2xl border border-[#E9DFCD] bg-[#F7F3E9] text-xs font-bold text-[#292923]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 min-h-[48px] bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-2xl shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSubmitting ? 'AI 검수 및 기록 중...' : '신고 접수 및 AI 재검수 요청'}
          </button>
        </form>
      </div>
    </div>
  );
};
