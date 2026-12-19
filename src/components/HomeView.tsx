import React, { useEffect, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  SpeakerGender,
} from '../types';
import { Play, CheckCircle, Volume2, BookOpen, Mic } from 'lucide-react';
import { PicoAvatar } from './PicoAvatar';
import { getSpeakingForGender } from '../utils/gender';

interface HomeViewProps {
  lessons: OneDayLesson[];
  progressMap: Record<string, LessonProgress>;
  gender: SpeakerGender;
  onStartLesson: (lesson: OneDayLesson) => void;
  onOpenSettings: () => void;
}

function calculateStreak(progressMap: Record<string, LessonProgress>): number {
  const completedDates = new Set(
    Object.values(progressMap)
      .filter((p) => p.isCompleted && p.completedAt)
      .map((p) => {
        const d = new Date(p.completedAt!);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      })
  );

  if (completedDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
  if (!completedDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (completedDates.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export const HomeView: React.FC<HomeViewProps> = ({
  lessons,
  progressMap,
  gender,
  onStartLesson,
  onOpenSettings,
}) => {
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const currentLesson =
    lessons.find((l) => {
      const p = progressMap[l.id];
      return !p || !p.isCompleted;
    }) || lessons[0];

  const currentProgress = progressMap[currentLesson?.id] || {
    speakingCompleted: false,
    readingCompleted: false,
    listeningCompleted: false,
    isCompleted: false,
  };

  const completedCount = Object.values(progressMap).filter((p) => p.isCompleted).length;
  const totalDays = lessons.length || 1;
  const progressPercent = Math.round((completedCount / totalDays) * 100);
  const streakDays = calculateStreak(progressMap);

  const hasAnyLearningData = Object.values(progressMap).some(
    (p) => p.speakingCompleted || p.readingCompleted || p.listeningCompleted || p.isCompleted
  );

  const isPast6PM = currentHour >= 18;
  const isTodayCompleted =
    currentProgress.speakingCompleted &&
    currentProgress.readingCompleted &&
    currentProgress.listeningCompleted &&
    currentProgress.isCompleted;

  let picoMoodMessage = 'SAWASDEE PICO에 오신 걸 환영해요!';
  let picoMoodSub = '매일 회화·읽기·듣기로 실생활 태국어를 가볍게 익혀보세요.';
  let picoMood: 'normal' | 'curious' | 'sad' | 'happy' = 'normal';

  if (hasAnyLearningData) {
    if (isTodayCompleted) {
      picoMoodMessage = '오늘의 학습 완료! 정말 멋져요!';
      picoMoodSub = '회화, 읽기, 듣기를 모두 마쳤어요.';
      picoMood = 'happy';
    } else if (isPast6PM) {
      picoMoodMessage = '오늘의 학습이 아직 남아 있어요';
      picoMoodSub = '오후 6시가 지났어요. 남은 영역을 가볍게 마무리해볼까요?';
      picoMood = 'sad';
    } else {
      picoMoodMessage = '오늘도 같이 태국어 공부할까요?';
      picoMoodSub = '회화, 읽기, 듣기 중 편한 영역부터 시작해보세요.';
      picoMood = 'curious';
    }
  }

  const previewSpeaking = currentLesson
    ? getSpeakingForGender(currentLesson.speaking, gender)
    : null;

  return (
    <div className="space-y-4 pb-28 max-w-full overflow-x-hidden font-sans">
      {/* 1. COMPACT BORDERLESS PICO BANNER AT THE VERY TOP */}
      <div className="bg-[#E9DFCD] rounded-2xl px-4 py-3 text-[#292923] shadow-xs flex items-center gap-3">
        <PicoAvatar mood={picoMood} size="sm" />
        <div className="flex-1 min-w-0 space-y-0.5">
          <h3 className="text-sm sm:text-base font-black text-[#365B45] leading-snug break-keep">
            {picoMoodMessage}
          </h3>
          <p className="text-[11px] sm:text-xs text-[#292923]/80 font-bold leading-snug break-keep">
            {picoMoodSub}
          </p>
        </div>
      </div>

      {/* 2. TODAY'S LESSON CARD */}
      {currentLesson && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-[#E8753D] shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-[#E8753D] tracking-wide">
              오늘의 학습 · Day {currentLesson.day}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs font-bold text-[#365B45] underline"
            >
              화자 설정: {gender === 'male' ? '남성' : '여성'}
            </button>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-black text-[#292923] tracking-tight break-keep">
              {currentLesson.theme}
            </h2>
            {previewSpeaking && (
              <p className="text-xs sm:text-sm text-[#365B45] font-bold">
                오늘의 한 마디: <span style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}>{previewSpeaking.phrase}</span> [{previewSpeaking.koreanPronunciation}]
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                currentProgress.speakingCompleted
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
              }`}
            >
              <Mic className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#E8753D]" />
              <span className="text-xs font-black">회화</span>
              {currentProgress.speakingCompleted && (
                <CheckCircle className="w-4 h-4 mt-1 text-[#365B45]" />
              )}
            </div>

            <div
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                currentProgress.readingCompleted
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
              }`}
            >
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#365B45]" />
              <span className="text-xs font-black">읽기</span>
              {currentProgress.readingCompleted && (
                <CheckCircle className="w-4 h-4 mt-1 text-[#365B45]" />
              )}
            </div>

            <div
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                currentProgress.listeningCompleted
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
              }`}
            >
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#E8753D]" />
              <span className="text-xs font-black">듣기</span>
              {currentProgress.listeningCompleted && (
                <CheckCircle className="w-4 h-4 mt-1 text-[#365B45]" />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStartLesson(currentLesson)}
            className="w-full py-3.5 px-5 min-h-[48px] bg-[#E8753D] hover:bg-[#d4662f] text-white font-black rounded-2xl shadow-sm flex items-center justify-center gap-2.5 transition-all text-sm sm:text-base"
          >
            <Play className="w-5 h-5 fill-white shrink-0" />
            <span>
              {currentProgress.isCompleted
                ? '오늘의 학습 복습하기'
                : '오늘의 학습 바로 시작하기'}
            </span>
          </button>
        </div>
      )}

      {/* 3. PROGRESS OVERVIEW */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs text-[#292923]/65 block font-extrabold">전체 학습 진도</span>
            <span className="text-xl sm:text-2xl font-black text-[#292923] mt-0.5 block">
              {completedCount}일 완료 <span className="text-sm font-black text-[#E8753D]">({progressPercent}%)</span>
            </span>
          </div>
          <div className="text-right">
            <span className="text-xs text-[#292923]/65 block font-extrabold">연속 학습</span>
            <span className="text-base sm:text-xl font-black text-[#365B45] mt-0.5 block">
              {streakDays}일
            </span>
          </div>
        </div>
        <div className="w-full bg-[#E9DFCD] h-3 rounded-full overflow-hidden p-0.5">
          <div
            className="bg-[#E8753D] h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* 4. FULL CURRICULUM LIST (NO NESTED SCROLL, CLEAN ROWS) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs">
        <h4 className="font-extrabold text-[#292923] mb-4 text-sm">
          전체 커리큘럼 (Day 1 - Day {lessons.length})
        </h4>
        <div className="space-y-2">
          {lessons.map((lesson) => {
            const p = progressMap[lesson.id];
            const isDone = Boolean(p && p.isCompleted);
            return (
              <button
                type="button"
                key={lesson.id}
                onClick={() => onStartLesson(lesson)}
                className={`w-full flex items-center justify-between p-3.5 min-h-[50px] rounded-2xl border text-left cursor-pointer transition-all ${
                  isDone
                    ? 'bg-[#365B45]/10 border-[#365B45]/40 text-[#365B45]'
                    : 'bg-[#F7F3E9]/60 border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-white shadow-xs shrink-0">
                    Day {lesson.day}
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold truncate">
                    {lesson.theme}
                  </span>
                </div>
                {isDone && <CheckCircle className="w-5 h-5 text-[#365B45] shrink-0 ml-2" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
