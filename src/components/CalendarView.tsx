import React, { useState } from 'react';
import { LessonProgress, ExtraPracticeRecord, UserSettings } from '../types';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Lock } from 'lucide-react';

interface CalendarViewProps {
  progressList: LessonProgress[];
  extraPracticeList: ExtraPracticeRecord[];
  settings: UserSettings;
  onUpdateSettings: (newSettings: UserSettings) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  progressList,
  extraPracticeList,
  settings,
  onUpdateSettings,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isEditingStart, setIsEditingStart] = useState(false);
  const [newStartDate, setNewStartDate] = useState(settings.startDate);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const parseLocalDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };

  const toLocalDateKey = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const completedDateKeys = new Set(
    progressList
      .filter((p) => p.isCompleted && p.completedAt)
      .map((p) => toLocalDateKey(new Date(p.completedAt!)))
  );

  const extraCountByDate = extraPracticeList.reduce<Record<string, number>>((acc, rec) => {
    const key = toLocalDateKey(new Date(rec.completedAt));
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const startDateObj = parseLocalDate(settings.startDate);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const canGoPrev =
    year > startDateObj.getFullYear() ||
    (year === startDateObj.getFullYear() && month > startDateObj.getMonth());

  const canGoNext =
    year < today.getFullYear() ||
    (year === today.getFullYear() && month < today.getMonth());

  const handlePrevMonth = () => {
    if (canGoPrev) setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    if (canGoNext) setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleSaveStartDate = () => {
    if (!newStartDate) return;
    onUpdateSettings({
      ...settings,
      startDate: newStartDate,
    });
    setIsEditingStart(false);
  };

  const getDayNumberForDate = (d: number): number | null => {
    const targetDate = new Date(year, month, d);
    if (targetDate < startDateObj || targetDate > today) return null;
    const diffTime = targetDate.getTime() - startDateObj.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : null;
  };

  return (
    <div className="space-y-5 pb-28 max-w-full overflow-x-hidden">
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#365B45]/10 flex items-center justify-center text-[#365B45] shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#292923]">학습 캘린더</h2>
              <p className="text-xs text-[#292923]/70 font-bold truncate">
                시작일: {settings.startDate}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setNewStartDate(settings.startDate);
              setIsEditingStart(!isEditingStart);
            }}
            className="text-xs font-extrabold text-[#E8753D] underline shrink-0 min-h-[40px] px-2"
          >
            {isEditingStart ? '닫기' : '시작일 변경'}
          </button>
        </div>

        {isEditingStart && (
          <div className="p-4 bg-[#F7F3E9] rounded-2xl border border-[#E9DFCD] space-y-3">
            <label className="text-xs font-extrabold text-[#292923] block">
              학습 시작일 설정 (기본 2026-12-19)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                value={newStartDate}
                onChange={(e) => setNewStartDate(e.target.value)}
                className="w-full sm:flex-1 min-w-0 px-3 py-2.5 min-h-[44px] rounded-xl border border-[#E9DFCD] bg-white text-xs font-bold text-[#292923]"
              />
              <button
                type="button"
                onClick={handleSaveStartDate}
                className="px-4 py-2.5 min-h-[44px] bg-[#365B45] text-white text-xs font-extrabold rounded-xl hover:bg-[#2d4d3b] shrink-0"
              >
                저장
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={!canGoPrev}
            aria-label="이전 달"
            className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD] disabled:opacity-30"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h3 className="text-base sm:text-lg font-extrabold text-[#292923]">
            {year}년 {month + 1}월
          </h3>
          <button
            type="button"
            onClick={handleNextMonth}
            disabled={!canGoNext}
            aria-label="다음 달"
            className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD] disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-extrabold text-[#292923]/60 pb-2 border-b border-[#E9DFCD]">
          <span className="text-red-500">일</span>
          <span>월</span>
          <span>화</span>
          <span>수</span>
          <span>목</span>
          <span>금</span>
          <span className="text-blue-500">토</span>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: firstDayOfMonth }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}

          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1;
            const targetDate = new Date(year, month, dayNum);
            const dateKey = toLocalDateKey(targetDate);
            const correspondingLessonDay = getDayNumberForDate(dayNum);
            const isCompleted = completedDateKeys.has(dateKey);
            const extraCount = extraCountByDate[dateKey] || 0;
            const isFuture = targetDate > today;
            const isBeforeStart = targetDate < startDateObj;

            let cellBg = 'bg-[#F7F3E9]/60 text-[#292923] border-[#E9DFCD]';
            if (isCompleted) {
              cellBg = 'bg-[#365B45] text-white border-[#365B45] font-extrabold shadow-xs';
            } else if (isFuture || isBeforeStart) {
              cellBg = 'opacity-30 bg-[#E9DFCD]/30 border-transparent text-[#292923]/50';
            }

            return (
              <div
                key={`day-${dayNum}`}
                className={`h-14 sm:h-16 rounded-xl sm:rounded-2xl border flex flex-col items-center justify-center p-1 relative transition-all min-w-0 ${cellBg}`}
              >
                <span className="text-xs font-extrabold leading-none">{dayNum}</span>
                {isCompleted ? (
                  <span className="text-[9px] sm:text-[10px] bg-white/20 px-1 py-0.5 rounded mt-1 font-extrabold leading-none">
                    완료
                  </span>
                ) : (
                  correspondingLessonDay !== null &&
                  !isFuture && (
                    <span className="text-[9px] opacity-70 mt-1 font-bold leading-none">
                      D{correspondingLessonDay}
                    </span>
                  )
                )}
                {extraCount > 0 && (
                  <span
                    title={`추가 학습 ${extraCount}회`}
                    className="w-1.5 h-1.5 rounded-full bg-[#E8753D] absolute bottom-1 right-1"
                  />
                )}
                {isFuture && <Lock className="w-2.5 h-2.5 absolute top-1 right-1 opacity-50" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
