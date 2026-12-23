import React, { useEffect, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  SpeakerGender,
} from '../types';
import {
  Play,
  CheckCircle,
  Volume2,
  BookOpen,
  Mic,
  Snail,
  Loader2,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { PicoAvatar } from './PicoAvatar';
import { getSpeakingForGender } from '../utils/gender';
import { playThaiAudio } from '../services/tts';

interface HomeViewProps {
  lessons: OneDayLesson[];
  progressMap: Record<string, LessonProgress>;
  gender: SpeakerGender;
  onStartLesson: (
    lesson: OneDayLesson,
    mode?: 'today' | 'specific',
    initialArea?: 'speaking' | 'reading' | 'listening'
  ) => void;
  onOpenSettings: () => void;
}

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function calculateStreak(progressMap: Record<string, LessonProgress>): number {
  const completedDates = new Set(
    Object.values(progressMap)
      .filter((p) => p.isCompleted && p.completedAt)
      .map((p) => toLocalDateKey(new Date(p.completedAt!)))
  );

  if (completedDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayKey = toLocalDateKey(cursor);
  if (!completedDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = toLocalDateKey(cursor);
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
  const [cardOffset, setCardOffset] = useState<number>(0);
  const [isCardRevealed, setIsCardRevealed] = useState<boolean>(false);
  const [playingQuickKey, setPlayingQuickKey] = useState<'normal' | 'slow' | null>(null);
  const todayKeyInit = toLocalDateKey(new Date());
  const [quickCardDoneToday, setQuickCardDoneToday] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(`sawasdee_quick_done_${todayKeyInit}`) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const lastLesson = lessons[lessons.length - 1];
  const nextSpeakingLesson =
    lessons.find((l) => !progressMap[l.id]?.speakingCompleted) || lastLesson;
  const nextReadingLesson =
    lessons.find((l) => !progressMap[l.id]?.readingCompleted) || lastLesson;
  const nextListeningLesson =
    lessons.find((l) => !progressMap[l.id]?.listeningCompleted) || lastLesson;

  const allSpeakingDone =
    lessons.length > 0 && lessons.every((l) => Boolean(progressMap[l.id]?.speakingCompleted));
  const allReadingDone =
    lessons.length > 0 && lessons.every((l) => Boolean(progressMap[l.id]?.readingCompleted));
  const allListeningDone =
    lessons.length > 0 && lessons.every((l) => Boolean(progressMap[l.id]?.listeningCompleted));
  const allAreasCaughtUp = allSpeakingDone && allReadingDone && allListeningDone;

  const baseDay = lessons.length > 0
    ? Math.min(
        nextSpeakingLesson?.day || 1,
        nextReadingLesson?.day || 1,
        nextListeningLesson?.day || 1
      )
    : 1;

  const currentLesson =
    lessons.find((l) => l.day === baseDay) || nextSpeakingLesson || lessons[0];

  const isSameDayAcrossAreas =
    nextSpeakingLesson?.day === nextReadingLesson?.day &&
    nextReadingLesson?.day === nextListeningLesson?.day;

  const completedCount = Object.values(progressMap).filter((p) => p.isCompleted).length;
  const totalDays = lessons.length || 1;
  const progressPercent = Math.round((completedCount / totalDays) * 100);
  const streakDays = calculateStreak(progressMap);

  const hasAnyLearningData = Object.values(progressMap).some(
    (p) => p.speakingCompleted || p.readingCompleted || p.listeningCompleted || p.isCompleted
  );

  const todayKey = toLocalDateKey(new Date());
  const completedAnyLessonToday = Object.values(progressMap).some(
    (p) => p.isCompleted && p.completedAt && toLocalDateKey(new Date(p.completedAt)) === todayKey
  );

  const isPast6PM = currentHour >= 18;
  const isTodayCompleted = completedAnyLessonToday || allAreasCaughtUp;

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
      picoMoodSub = '오후 6시가 지났어요. 남은 챕터를 가볍게 마무리해볼까요?';
      picoMood = 'sad';
    } else {
      picoMoodMessage = '오늘도 같이 태국어 공부할까요?';
      picoMoodSub = '회화, 읽기, 듣기 중 부담 없는 챕터부터 시작해보세요.';
      picoMood = 'curious';
    }
  }

  // Cyclic 1-minute daily sentence card (never dead-ends after Day 30)
  const totalLessons = lessons.length || 1;
  const baseCardIdx = Math.max(
    0,
    lessons.findIndex((l) => l.id === nextSpeakingLesson?.id)
  );
  const quickCardIdx = ((baseCardIdx + cardOffset) % totalLessons + totalLessons) % totalLessons;
  const quickLesson = lessons[quickCardIdx] || currentLesson;
  const quickSpeaking = quickLesson
    ? getSpeakingForGender(quickLesson.speaking, gender)
    : null;
  const isReviewLoopCard = quickLesson
    ? Boolean(progressMap[quickLesson.id]?.speakingCompleted)
    : false;

  const handlePlayQuickAudio = async (slow: boolean) => {
    if (!quickSpeaking) return;
    setPlayingQuickKey(slow ? 'slow' : 'normal');
    await playThaiAudio(quickSpeaking.phrase, gender, { slow });
    setPlayingQuickKey(null);
  };

  const handleToggleQuickDone = () => {
    const next = !quickCardDoneToday;
    setQuickCardDoneToday(next);
    try {
      if (next) {
        window.localStorage.setItem(`sawasdee_quick_done_${todayKey}`, '1');
      } else {
        window.localStorage.removeItem(`sawasdee_quick_done_${todayKey}`);
      }
    } catch {
      // ignore storage errors
    }
  };

  // Rolling 10-day curriculum window starting from the current base day (e.g. Day 1~10, Day 2~11)
  const WINDOW_SIZE = 10;
  const baseIdx = Math.max(0, lessons.findIndex((l) => l.day >= baseDay));
  const maxStart = Math.max(0, lessons.length - WINDOW_SIZE);
  const startIdx = Math.min(baseIdx, maxStart);
  const visibleLessons = lessons.slice(startIdx, startIdx + WINDOW_SIZE);

  const firstUnfinishedArea: 'speaking' | 'reading' | 'listening' = !allSpeakingDone
    ? 'speaking'
    : !allReadingDone
    ? 'reading'
    : 'listening';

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

      {/* 2. 1-MINUTE TODAY'S SENTENCE FLIP CARD */}
      {quickLesson && quickSpeaking && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-[#E8753D] shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[#E8753D] tracking-wide">
              1분 오늘의 문장{isReviewLoopCard ? ' (복습)' : ''}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="이전 문장"
                onClick={() => {
                  setCardOffset((o) => o - 1);
                  setIsCardRevealed(false);
                }}
                className="p-1.5 rounded-lg bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="다음 문장"
                onClick={() => {
                  setCardOffset((o) => o + 1);
                  setIsCardRevealed(false);
                }}
                className="p-1.5 rounded-lg bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={() => setIsCardRevealed((r) => !r)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsCardRevealed((r) => !r);
              }
            }}
            className="bg-[#F7F3E9] rounded-2xl p-4 sm:p-5 border border-[#E9DFCD] text-center space-y-2.5 cursor-pointer hover:border-[#E8753D] transition-colors"
          >
            <p className="text-[11px] font-bold text-[#292923]/60">
              {quickLesson.speaking.title}
            </p>
            <p
              style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
              className="text-2xl sm:text-3xl font-bold text-[#365B45] leading-snug break-words"
            >
              {quickSpeaking.phrase}
            </p>

            {isCardRevealed ? (
              <div className="pt-2 border-t border-[#E9DFCD] space-y-1">
                <p className="text-base font-black text-[#292923]">
                  [{quickSpeaking.koreanPronunciation}]
                </p>
                <p className="text-sm font-extrabold text-[#E8753D]">
                  {quickLesson.speaking.meaning}
                </p>
                <p className="text-[11px] font-semibold text-[#292923]/65 inline-flex items-center gap-1 pt-1">
                  <EyeOff className="w-3.5 h-3.5" /> 다시 가리기
                </p>
              </div>
            ) : (
              <p className="text-xs font-extrabold text-[#365B45]/80 inline-flex items-center gap-1 pt-1">
                <Eye className="w-3.5 h-3.5" /> 탭해서 발음·뜻 확인하기
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={playingQuickKey !== null}
              onClick={() => handlePlayQuickAudio(false)}
              className="py-2.5 px-2 min-h-[44px] bg-[#365B45] text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {playingQuickKey === 'normal' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              <span>듣기</span>
            </button>

            <button
              type="button"
              disabled={playingQuickKey !== null}
              onClick={() => handlePlayQuickAudio(true)}
              className="py-2.5 px-2 min-h-[44px] bg-[#F7F3E9] border border-[#E9DFCD] text-[#292923] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {playingQuickKey === 'slow' ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#E8753D]" />
              ) : (
                <Snail className="w-4 h-4 text-[#E8753D]" />
              )}
              <span>천천히</span>
            </button>

            <button
              type="button"
              onClick={handleToggleQuickDone}
              className={`py-2.5 px-2 min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all border ${
                quickCardDoneToday
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#E8753D] border-[#E8753D] text-white'
              }`}
            >
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{quickCardDoneToday ? '완료!' : '봤어요'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. TODAY'S LESSON LAUNCHER CARD */}
      {currentLesson && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-[#365B45] tracking-wide">
              {isSameDayAcrossAreas
                ? `오늘의 학습 · Day ${currentLesson.day}`
                : '오늘의 학습 · 챕터별 이어하기'}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs font-bold text-[#365B45] underline"
            >
              화자 설정: {gender === 'male' ? '남성' : '여성'}
            </button>
          </div>

          <h2 className="text-lg sm:text-xl font-black text-[#292923] tracking-tight break-keep">
            {currentLesson.theme}
          </h2>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => nextSpeakingLesson && onStartLesson(nextSpeakingLesson, 'today', 'speaking')}
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                allSpeakingDone
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
              }`}
            >
              <Mic className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#E8753D]" />
              <span className="text-xs font-black">회화</span>
              <span className="text-[11px] font-bold text-[#292923]/65 mt-0.5 flex items-center gap-0.5">
                {allSpeakingDone ? (
                  <>
                    <CheckCircle className="w-3.5 h-3.5 text-[#365B45]" />
                    <span>완료</span>
                  </>
                ) : (
                  `Day ${nextSpeakingLesson?.day}`
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => nextReadingLesson && onStartLesson(nextReadingLesson, 'today', 'reading')}
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                allReadingDone
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
              }`}
            >
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#365B45]" />
              <span className="text-xs font-black">읽기</span>
              <span className="text-[11px] font-bold text-[#292923]/65 mt-0.5 flex items-center gap-0.5">
                {allReadingDone ? (
                  <>
                    <CheckCircle className="w-3.5 h-3.5 text-[#365B45]" />
                    <span>완료</span>
                  </>
                ) : (
                  `Day ${nextReadingLesson?.day}`
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => nextListeningLesson && onStartLesson(nextListeningLesson, 'today', 'listening')}
              className={`p-3 sm:p-4 rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all ${
                allListeningDone
                  ? 'bg-[#365B45]/10 border-[#365B45] text-[#365B45]'
                  : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
              }`}
            >
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 mb-1 text-[#E8753D]" />
              <span className="text-xs font-black">듣기</span>
              <span className="text-[11px] font-bold text-[#292923]/65 mt-0.5 flex items-center gap-0.5">
                {allListeningDone ? (
                  <>
                    <CheckCircle className="w-3.5 h-3.5 text-[#365B45]" />
                    <span>완료</span>
                  </>
                ) : (
                  `Day ${nextListeningLesson?.day}`
                )}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onStartLesson(currentLesson, 'today', firstUnfinishedArea)}
            className="w-full py-3.5 px-5 min-h-[48px] bg-[#E8753D] hover:bg-[#d4662f] text-white font-black rounded-2xl shadow-sm flex items-center justify-center gap-2.5 transition-all text-sm sm:text-base"
          >
            <Play className="w-5 h-5 fill-white shrink-0" />
            <span>
              {allAreasCaughtUp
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

      {/* 4. ROLLING 10-DAY CURRICULUM LIST */}
      {visibleLessons.length > 0 && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs">
          <h4 className="font-extrabold text-[#292923] mb-4 text-sm">
            커리큘럼 (Day {visibleLessons[0].day} - Day {visibleLessons[visibleLessons.length - 1].day})
          </h4>
          <div className="space-y-2">
            {visibleLessons.map((lesson) => {
              const p = progressMap[lesson.id];
              const isDone = Boolean(p && p.isCompleted);
              return (
                <button
                  type="button"
                  key={lesson.id}
                  onClick={() => onStartLesson(lesson, 'specific', 'speaking')}
                  className={`w-full flex items-center justify-between p-3.5 min-h-[50px] rounded-2xl border text-left cursor-pointer transition-all ${
                    isDone
                      ? 'bg-[#365B45]/10 border-[#365B45]/40 text-[#365B45]'
                      : 'bg-[#F7F3E9]/60 border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#365B45] text-white shadow-xs shrink-0">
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
      )}
    </div>
  );
};
