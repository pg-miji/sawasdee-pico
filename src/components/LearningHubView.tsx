import React, { useEffect, useRef, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  SpeakerGender,
  ExtraPracticeRecord,
} from '../types';
import {
  Mic,
  BookOpen,
  Volume2,
  CheckCircle,
  ArrowLeft,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Snail,
  PlusCircle,
  X,
  ArrowRight,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { PicoAvatar } from './PicoAvatar';
import { getSpeakingForGender } from '../utils/gender';
import {
  getLetterSpeakText,
  analyzeThaiWordCharacters,
  CharBreakdownPart,
} from '../utils/thaiLetters';
import { playThaiAudio, stopActiveAudio } from '../services/tts';

type LearningArea = 'speaking' | 'reading' | 'listening';

interface LearningHubViewProps {
  lesson: OneDayLesson;
  lessons: OneDayLesson[];
  progressMap: Record<string, LessonProgress>;
  lessonMode: 'today' | 'specific';
  initialArea: LearningArea;
  gender: SpeakerGender;
  onSaveProgress: (updated: LessonProgress) => void;
  onSaveExtraPractice: (record: ExtraPracticeRecord) => Promise<void>;
  onBack: () => void;
  onReportError: (dayNumber: number) => void;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

interface WordExplanation {
  word: string;
  phonetic: string;
  koreanPronunciation?: string;
  meaning: string;
  usage?: string;
  letterBreakdown?: string;
  charParts?: CharBreakdownPart[];
}

function resolveInitialAreaLessons(
  lesson: OneDayLesson,
  lessons: OneDayLesson[],
  progressMap: Record<string, LessonProgress>,
  lessonMode: 'today' | 'specific'
): Record<LearningArea, OneDayLesson> {
  if (lessonMode === 'specific' || lessons.length === 0) {
    return { speaking: lesson, reading: lesson, listening: lesson };
  }
  const fallback = lessons[lessons.length - 1] || lesson;
  return {
    speaking: lessons.find((l) => !progressMap[l.id]?.speakingCompleted) || fallback,
    reading: lessons.find((l) => !progressMap[l.id]?.readingCompleted) || fallback,
    listening: lessons.find((l) => !progressMap[l.id]?.listeningCompleted) || fallback,
  };
}

export const LearningHubView: React.FC<LearningHubViewProps> = ({
  lesson,
  lessons,
  progressMap,
  lessonMode,
  initialArea,
  gender,
  onSaveProgress,
  onSaveExtraPractice,
  onBack,
  onReportError,
  onNotify,
}) => {
  const [activeArea, setActiveArea] = useState<LearningArea>(initialArea);

  // Pin each area's lesson on entry so completing one area does not abruptly jump away before the user sees feedback.
  // In 'today' mode, each area independently starts on its own next uncompleted Day.
  const [areaLessons, setAreaLessons] = useState<Record<LearningArea, OneDayLesson>>(() =>
    resolveInitialAreaLessons(lesson, lessons, progressMap, lessonMode)
  );

  // Reading step progression for absolute beginners
  const [readingStep, setReadingStep] = useState<'letters' | 'words' | 'sentence'>('letters');

  // Audio playback state (per button key for crisp feedback)
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);
  const [audioSourceNote, setAudioSourceNote] = useState<string>('');

  // Speaking interactive recall & 3-tap shadowing state
  const [revealSpeakingHint, setRevealSpeakingHint] = useState(true);
  const [shadowCount, setShadowCount] = useState(0);

  // Reading word analysis modal state
  const [selectedWord, setSelectedWord] = useState<WordExplanation | null>(null);
  const [isAnalyzingWord, setIsAnalyzingWord] = useState(false);

  // Reading Step 1 mini-quiz state
  const [letterQuizIdx, setLetterQuizIdx] = useState(0);
  const [letterQuizSelected, setLetterQuizSelected] = useState<string | null>(null);

  // Listening state (hidden script first)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [listeningSubmitted, setListeningSubmitted] = useState(false);
  const [listeningErrorHint, setListeningErrorHint] = useState<string>('');
  const [revealScript, setRevealScript] = useState(false);
  const [hasListenedOnce, setHasListenedOnce] = useState(false);

  const currentLesson = areaLessons[activeArea];
  const currentProgress = progressMap[currentLesson.id] || null;

  const speakingLesson = areaLessons.speaking;
  const readingLesson = areaLessons.reading;
  const listeningLesson = areaLessons.listening;

  const speakingDone = Boolean(progressMap[speakingLesson.id]?.speakingCompleted);
  const readingDone = Boolean(progressMap[readingLesson.id]?.readingCompleted);
  const listeningDone = Boolean(progressMap[listeningLesson.id]?.listeningCompleted);

  // Active interaction time tracker (counts only while user actively interacts)
  const activeSecondsRef = useRef<number>(currentProgress?.studySeconds || 0);
  const lastInteractionAtRef = useRef<number>(Date.now());

  const markInteractiveActivity = () => {
    lastInteractionAtRef.current = Date.now();
  };

  useEffect(() => {
    setAreaLessons(resolveInitialAreaLessons(lesson, lessons, progressMap, lessonMode));
    setActiveArea(initialArea);
    // Intentionally only re-seed when switching entry lesson/mode/initialArea from Home
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, lessonMode, initialArea]);

  useEffect(() => {
    activeSecondsRef.current = progressMap[currentLesson.id]?.studySeconds || 0;
  }, [currentLesson.id, progressMap]);

  // Reset per-lesson transient UI whenever the listening or reading lesson changes
  useEffect(() => {
    setSelectedAnswer(null);
    setListeningSubmitted(false);
    setListeningErrorHint('');
    setRevealScript(false);
    setHasListenedOnce(false);
  }, [listeningLesson.id]);

  useEffect(() => {
    setReadingStep('letters');
    setSelectedWord(null);
    setLetterQuizIdx(0);
    setLetterQuizSelected(null);
  }, [readingLesson.id]);

  useEffect(() => {
    setShadowCount(0);
    setRevealSpeakingHint(true);
  }, [speakingLesson.id]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (Date.now() - lastInteractionAtRef.current <= 45000 && !document.hidden) {
        activeSecondsRef.current += 1;
      }
    }, 1000);
    return () => {
      window.clearInterval(interval);
      stopActiveAudio();
    };
  }, []);

  const genderSpeaking = getSpeakingForGender(speakingLesson.speaking, gender);

  const saveAreaCompletion = (area: LearningArea) => {
    markInteractiveActivity();
    const targetLesson = areaLessons[area];
    const existing = progressMap[targetLesson.id];

    const sDone = area === 'speaking' ? true : Boolean(existing?.speakingCompleted);
    const rDone = area === 'reading' ? true : Boolean(existing?.readingCompleted);
    const lDone = area === 'listening' ? true : Boolean(existing?.listeningCompleted);
    const isNowCompleted = sDone && rDone && lDone;
    const now = new Date().toISOString();

    const updated: LessonProgress = {
      dayId: targetLesson.id,
      dayNumber: targetLesson.day,
      speakingCompleted: sDone,
      readingCompleted: rDone,
      listeningCompleted: lDone,
      isCompleted: isNowCompleted,
      studySeconds: activeSecondsRef.current,
      completedAt: isNowCompleted && !existing?.isCompleted ? now : existing?.completedAt,
      updatedAt: now,
    };

    onSaveProgress(updated);

    if (isNowCompleted && !existing?.isCompleted) {
      confetti({
        particleCount: 90,
        spread: 68,
        origin: { y: 0.6 },
      });
      onNotify(`Day ${targetLesson.day} 오늘의 학습을 모두 완료했어요!`, 'success');
    }
  };

  const handleSpeakAudio = async (text: string, slow = false, key = 'default') => {
    markInteractiveActivity();
    setPlayingAudioKey(key);
    const result = await playThaiAudio(text, gender, { slow });
    setPlayingAudioKey(null);

    if (result.ok) {
      setHasListenedOnce(true);
      setAudioSourceNote(
        result.source === 'ai' ? 'AI 태국어 음성' : '기기 내장 태국어 음성'
      );
    } else if (result.message) {
      onNotify(result.message, 'error');
    }
  };

  const getNextUnfinishedLessonForArea = (area: LearningArea): OneDayLesson | null => {
    const currentIdx = lessons.findIndex((l) => l.id === areaLessons[area].id);
    if (currentIdx === -1) return null;
    for (let i = currentIdx + 1; i < lessons.length; i += 1) {
      const candidate = lessons[i];
      const p = progressMap[candidate.id];
      const areaDone =
        area === 'speaking'
          ? Boolean(p?.speakingCompleted)
          : area === 'reading'
          ? Boolean(p?.readingCompleted)
          : Boolean(p?.listeningCompleted);
      if (!areaDone) return candidate;
    }
    return null;
  };

  const handleAdvanceAreaLesson = (area: LearningArea) => {
    const next = getNextUnfinishedLessonForArea(area);
    if (!next) return;
    markInteractiveActivity();
    setAreaLessons((prev) => ({ ...prev, [area]: next }));
  };

  const handleWordClick = async (
    word: string,
    phonetic: string,
    meaning: string,
    koreanPronunciation?: string,
    roleInSentence?: string
  ) => {
    markInteractiveActivity();
    const charParts = analyzeThaiWordCharacters(word, readingLesson.reading.letterGuides || []);
    setSelectedWord({
      word,
      phonetic,
      koreanPronunciation,
      meaning,
      usage: roleInSentence,
      charParts,
    });
    setIsAnalyzingWord(true);
    try {
      const res = await fetch('/api/gemini/explain-word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word, sentence: readingLesson.reading.text, gender }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.meaning) {
          setSelectedWord((prev) =>
            prev && prev.word === word
              ? {
                  ...prev,
                  ...data,
                  charParts: prev.charParts,
                }
              : prev
          );
        }
      }
    } catch {
      // keep instant offline character breakdown when running without a backend
    } finally {
      setIsAnalyzingWord(false);
    }
  };

  const handleCompleteSpeaking = () => {
    saveAreaCompletion('speaking');
    if (!readingDone) setActiveArea('reading');
  };

  const handleCompleteReading = () => {
    saveAreaCompletion('reading');
    if (!listeningDone) setActiveArea('listening');
  };

  const handleSubmitListening = () => {
    markInteractiveActivity();
    if (selectedAnswer === null) {
      setListeningErrorHint('먼저 들은 내용에 맞는 보기를 하나 선택해 주세요.');
      return;
    }
    setListeningErrorHint('');
    setListeningSubmitted(true);
    setRevealScript(true);

    if (selectedAnswer === listeningLesson.listening.answerIndex) {
      saveAreaCompletion('listening');
    }
  };

  const handleRecordExtraPractice = async (type: LearningArea) => {
    markInteractiveActivity();
    const target = areaLessons[type];
    const titles = {
      speaking: `${target.theme} — 회화 추가 발화 연습`,
      reading: `${target.theme} — 자모·단어 추가 읽기`,
      listening: `${target.theme} — 듣기 쉐도잉 추가 연습`,
    };
    await onSaveExtraPractice({
      id: `extra_${target.day}_${type}_${Date.now()}`,
      dayNumber: target.day,
      type,
      title: titles[type],
      summary: `Day ${target.day} ${type} 복습 완료`,
      completedAt: new Date().toISOString(),
    });
    onNotify('추가 학습 기록이 별도로 저장되었습니다.', 'success');
  };

  const nextSpeakingCandidate = lessonMode === 'today' ? getNextUnfinishedLessonForArea('speaking') : null;
  const nextReadingCandidate = lessonMode === 'today' ? getNextUnfinishedLessonForArea('reading') : null;
  const nextListeningCandidate = lessonMode === 'today' ? getNextUnfinishedLessonForArea('listening') : null;
  const isPlayingAny = playingAudioKey !== null;

  return (
    <div className="space-y-5 pb-28 max-w-full overflow-x-hidden">
      {/* Top Action Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#292923] hover:text-[#E8753D] transition-colors bg-white px-3 py-2 min-h-[44px] rounded-xl border border-[#E9DFCD] shadow-xs whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>학습 홈</span>
        </button>
        <button
          type="button"
          onClick={() => onReportError(currentLesson.day)}
          className="flex items-center gap-1.5 text-xs text-[#292923]/80 hover:text-[#E8753D] transition-colors font-semibold bg-white px-3 py-2 min-h-[44px] rounded-xl border border-[#E9DFCD] whitespace-nowrap"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#E8753D] shrink-0" />
          <span>오류 신고</span>
        </button>
      </div>

      {/* Lesson Header & Tabs */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-[#E8753D]">
            Day {currentLesson.day} · {gender === 'male' ? '남성 화자(ครับ/ผม)' : '여성 화자(ค่ะ/ฉัน)'}
          </span>
          {currentProgress?.isCompleted && (
            <span className="text-xs font-extrabold text-[#365B45] flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> 오늘의 학습 완료됨
            </span>
          )}
        </div>
        <h2 className="text-lg sm:text-2xl font-black text-[#292923] leading-snug break-keep">
          {currentLesson.theme}
        </h2>

        <div className="grid grid-cols-3 gap-1.5 bg-[#F7F3E9] p-1.5 rounded-2xl border border-[#E9DFCD]">
          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('speaking');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[52px] py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'speaking'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <span className="flex items-center gap-1">
              <Mic className="w-3.5 h-3.5 text-[#E8753D] shrink-0" />
              <span>회화</span>
              {speakingDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
            </span>
            {lessonMode === 'today' && (
              <span className="text-[10px] font-bold text-[#292923]/55">D{speakingLesson.day}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('reading');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[52px] py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'reading'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <span className="flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-[#365B45] shrink-0" />
              <span>읽기</span>
              {readingDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
            </span>
            {lessonMode === 'today' && (
              <span className="text-[10px] font-bold text-[#292923]/55">D{readingLesson.day}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('listening');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[52px] py-2 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'listening'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <span className="flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-[#E8753D] shrink-0" />
              <span>듣기</span>
              {listeningDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
            </span>
            {lessonMode === 'today' && (
              <span className="text-[10px] font-bold text-[#292923]/55">D{listeningLesson.day}</span>
            )}
          </button>
        </div>
      </div>

      {/* ================= SPEAKING ================= */}
      {activeArea === 'speaking' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-6">
          <div className="border-b border-[#E9DFCD] pb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-extrabold text-[#E8753D] block mb-1">
                실생활 상황 · {speakingLesson.speaking.title}
              </span>
              <p className="text-sm sm:text-base text-[#292923] font-bold leading-relaxed break-keep">
                {speakingLesson.speaking.situation}
              </p>
            </div>
            <PicoAvatar mood="curious" size="sm" />
          </div>

          <div className="text-center bg-[#F7F3E9] p-5 sm:p-6 rounded-3xl border border-[#E9DFCD] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#365B45] font-extrabold">
                {genderSpeaking.particleLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  markInteractiveActivity();
                  setRevealSpeakingHint((prev) => !prev);
                }}
                className="text-[11px] font-bold text-[#365B45] underline inline-flex items-center gap-1"
              >
                {revealSpeakingHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealSpeakingHint ? '발음·뜻 가리기' : '발음·뜻 보기'}
              </button>
            </div>

            <div
              onClick={() => {
                markInteractiveActivity();
                setRevealSpeakingHint((prev) => !prev);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setRevealSpeakingHint((prev) => !prev);
                }
              }}
              className="space-y-2.5 cursor-pointer py-1"
            >
              <h3
                style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                className="text-2xl sm:text-3xl font-bold text-[#365B45] leading-snug break-words"
              >
                {genderSpeaking.phrase}
              </h3>

              {revealSpeakingHint ? (
                <>
                  <p className="text-base sm:text-lg font-black text-[#292923]">
                    [{genderSpeaking.koreanPronunciation}]
                  </p>
                  <p className="text-xs font-mono text-[#292923]/65 font-semibold">
                    {genderSpeaking.phonetic}
                  </p>
                  <p className="text-sm font-extrabold text-[#E8753D] pt-1">
                    뜻: {speakingLesson.speaking.meaning}
                  </p>
                </>
              ) : (
                <p className="text-xs font-extrabold text-[#365B45]/80 py-3">
                  스스로 떠올려 본 뒤 카드를 탭해 발음과 뜻을 확인해보세요
                </p>
              )}
            </div>

            {revealSpeakingHint && speakingLesson.speaking.contextNote && (
              <p className="text-xs text-[#292923]/80 font-medium bg-white/80 rounded-2xl p-3 text-left leading-relaxed">
                {speakingLesson.speaking.contextNote}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isPlayingAny}
                onClick={() => handleSpeakAudio(genderSpeaking.phrase, false, 'speaking-normal')}
                className="px-4 py-2.5 min-h-[44px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs hover:bg-[#2d4d3b] disabled:opacity-60"
              >
                {playingAudioKey === 'speaking-normal' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                원어민 발음 듣기
              </button>
              <button
                type="button"
                disabled={isPlayingAny}
                onClick={() => handleSpeakAudio(genderSpeaking.phrase, true, 'speaking-slow')}
                className="px-4 py-2.5 min-h-[44px] bg-white text-[#292923] border border-[#E9DFCD] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#E8753D] disabled:opacity-60"
              >
                {playingAudioKey === 'speaking-slow' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#E8753D]" />
                ) : (
                  <Snail className="w-4 h-4 text-[#E8753D]" />
                )}
                천천히 듣기
              </button>
            </div>
            {audioSourceNote && (
              <span className="text-[11px] text-[#292923]/55 font-semibold block">
                음성 출처: {audioSourceNote}
              </span>
            )}
          </div>

          {/* 3-Tap Shadowing Practice */}
          <div className="bg-[#F7F3E9]/70 border border-[#E9DFCD] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#292923]">
                소리 내어 3번 따라 말하기
              </span>
              <span className="text-xs font-black text-[#E8753D]">
                {shadowCount} / 3
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((step) => {
                const checked = shadowCount >= step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => {
                      markInteractiveActivity();
                      setShadowCount((prev) => (prev === step ? step - 1 : step));
                    }}
                    className={`py-3 min-h-[46px] rounded-xl border-2 text-xs font-black flex items-center justify-center gap-1 transition-all ${
                      checked
                        ? 'bg-[#365B45] border-[#365B45] text-white shadow-xs'
                        : 'bg-white border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]'
                    }`}
                  >
                    {checked && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{step}회</span>
                  </button>
                );
              })}
            </div>
            {shadowCount >= 3 && (
              <p className="text-xs font-extrabold text-[#365B45] text-center">
                3번 따라 말하기 완료! 아래 버튼으로 마무리해요.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleCompleteSpeaking}
              className={`w-full py-4 px-6 min-h-[50px] rounded-2xl text-sm font-extrabold shadow-sm transition-all flex items-center justify-center gap-2 ${
                speakingDone
                  ? 'bg-[#365B45] text-white hover:bg-[#2d4d3b]'
                  : 'bg-[#292923] text-white hover:bg-[#3d3d35]'
              }`}
            >
              <CheckCircle className="w-5 h-5" />
              {speakingDone ? '회화 영역 완료됨 (읽기로 이동)' : '회화 영역 완료하기'}
            </button>

            {speakingDone && nextSpeakingCandidate && (
              <button
                type="button"
                onClick={() => handleAdvanceAreaLesson('speaking')}
                className="w-full py-3 px-4 rounded-2xl bg-[#E8753D]/10 border border-[#E8753D]/30 text-xs font-extrabold text-[#E8753D] hover:bg-[#E8753D]/20 flex items-center justify-center gap-1.5"
              >
                <span>다음 회화 학습하기 (Day {nextSpeakingCandidate.day})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {progressMap[speakingLesson.id]?.isCompleted && (
              <button
                type="button"
                onClick={() => handleRecordExtraPractice('speaking')}
                className="w-full py-3 px-4 rounded-2xl border border-[#E9DFCD] text-xs font-bold text-[#365B45] hover:bg-[#F7F3E9] flex items-center justify-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" /> 추가 회화 연습 기록하기
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= READING (3-STEP BEGINNER FLOW) ================= */}
      {activeArea === 'reading' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-5">
          <div className="border-b border-[#E9DFCD] pb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-extrabold text-[#365B45] block mb-1">
                기초 읽기 스텝 · {readingLesson.reading.contextType || '실생활'}
              </span>
              <p className="text-base sm:text-lg font-extrabold text-[#292923] break-keep">
                {readingLesson.reading.title}
              </p>
            </div>
            <PicoAvatar mood="peek" size="sm" />
          </div>

          {/* 3-step guide selector */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#F7F3E9] p-1.5 rounded-2xl border border-[#E9DFCD]">
            <button
              type="button"
              onClick={() => {
                markInteractiveActivity();
                setReadingStep('letters');
              }}
              className={`py-2 px-1.5 min-h-[42px] rounded-xl text-[11px] sm:text-xs font-extrabold transition-all ${
                readingStep === 'letters'
                  ? 'bg-[#365B45] text-white shadow-xs'
                  : 'text-[#292923]/75 hover:text-[#292923]'
              }`}
            >
              1. 글자·규칙
            </button>
            <button
              type="button"
              onClick={() => {
                markInteractiveActivity();
                setReadingStep('words');
              }}
              className={`py-2 px-1.5 min-h-[42px] rounded-xl text-[11px] sm:text-xs font-extrabold transition-all ${
                readingStep === 'words'
                  ? 'bg-[#365B45] text-white shadow-xs'
                  : 'text-[#292923]/75 hover:text-[#292923]'
              }`}
            >
              2. 단어 조합
            </button>
            <button
              type="button"
              onClick={() => {
                markInteractiveActivity();
                setReadingStep('sentence');
              }}
              className={`py-2 px-1.5 min-h-[42px] rounded-xl text-[11px] sm:text-xs font-extrabold transition-all ${
                readingStep === 'sentence'
                  ? 'bg-[#365B45] text-white shadow-xs'
                  : 'text-[#292923]/75 hover:text-[#292923]'
              }`}
            >
              3. 실생활 문장
            </button>
          </div>

          {/* Step 1: Letters & Rules */}
          {readingStep === 'letters' && (
            <div className="space-y-4">
              <p className="text-xs font-bold text-[#292923]/75 leading-relaxed">
                오늘 문장을 읽기 전에 꼭 필요한 태국 문자 {readingLesson.reading.letterGuides?.length || 0}개부터 먼저 눈과 귀로 익혀요.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(readingLesson.reading.letterGuides || []).map((lg, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#F7F3E9] border border-[#E9DFCD] space-y-2 flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                        className="text-4xl font-bold text-[#365B45] leading-none"
                      >
                        {lg.char}
                      </span>
                      <span className="text-[11px] font-extrabold text-[#E8753D]">
                        {lg.category}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-black text-[#292923]">
                        소리: {lg.soundKo} <span className="font-mono text-xs text-[#292923]/65">({lg.roman})</span>
                      </p>
                      <p className="text-[11px] font-bold text-[#365B45] mt-0.5">{lg.name}</p>
                    </div>
                    <p className="text-xs text-[#292923]/80 font-medium leading-relaxed">{lg.tip}</p>
                    <button
                      type="button"
                      disabled={isPlayingAny}
                      onClick={() => handleSpeakAudio(getLetterSpeakText(lg), true, `letter-${idx}`)}
                      className="w-full py-2 min-h-[38px] bg-white border border-[#E9DFCD] hover:border-[#E8753D] rounded-xl text-xs font-bold text-[#292923] flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {playingAudioKey === `letter-${idx}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E8753D]" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#E8753D]" />
                      )}
                      글자 소리 듣기
                    </button>
                  </div>
                ))}
              </div>

              {/* Quick Letter Sound Matching Mini-Quiz */}
              {(readingLesson.reading.letterGuides || []).length >= 2 && (() => {
                const guides = readingLesson.reading.letterGuides || [];
                const target = guides[letterQuizIdx % guides.length];
                const fallbackChars = ['ก', 'น', 'ม', 'า', 'ี', 'โ'];
                const optionChars = [target.char];
                for (const g of guides) {
                  if (optionChars.length < 3 && !optionChars.includes(g.char)) {
                    optionChars.push(g.char);
                  }
                }
                for (const fc of fallbackChars) {
                  if (optionChars.length < 3 && !optionChars.includes(fc)) {
                    optionChars.push(fc);
                  }
                }
                // Deterministic rotation per question so options don't jump on re-render
                const rotateBy = letterQuizIdx % optionChars.length;
                const displayOptions = [
                  ...optionChars.slice(rotateBy),
                  ...optionChars.slice(0, rotateBy),
                ];
                const isAnswered = letterQuizSelected !== null;
                const isCorrect = letterQuizSelected === target.char;

                return (
                  <div className="p-4 rounded-2xl bg-[#365B45]/5 border border-[#365B45]/25 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#365B45]">
                        미니 퀴즈 · 소리에 맞는 글자 고르기 ({(letterQuizIdx % guides.length) + 1}/{guides.length})
                      </span>
                      <button
                        type="button"
                        disabled={isPlayingAny}
                        onClick={() => handleSpeakAudio(getLetterSpeakText(target), true, 'letter-quiz')}
                        className="px-3 py-1.5 bg-[#365B45] text-white rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {playingAudioKey === 'letter-quiz' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        소리 듣기
                      </button>
                    </div>
                    <p className="text-xs font-bold text-[#292923]/80">
                      힌트: 소리 <strong>[{target.soundKo}]</strong> · {target.category}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {displayOptions.map((ch) => {
                        const chosen = letterQuizSelected === ch;
                        const right = ch === target.char;
                        let style = 'bg-white border-[#E9DFCD] text-[#292923] hover:border-[#E8753D]';
                        if (isAnswered) {
                          if (right) {
                            style = 'bg-[#365B45] border-[#365B45] text-white';
                          } else if (chosen && !right) {
                            style = 'bg-red-500/15 border-red-500 text-red-700';
                          }
                        }
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => {
                              markInteractiveActivity();
                              setLetterQuizSelected(ch);
                              const clickedGuide = guides.find((g) => g.char === ch);
                              if (clickedGuide) {
                                handleSpeakAudio(getLetterSpeakText(clickedGuide), true, `letter-opt-${ch}`);
                              }
                            }}
                            style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                            className={`py-3.5 min-h-[56px] rounded-2xl border-2 text-2xl font-bold transition-all ${style}`}
                          >
                            {ch}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className={`text-xs font-extrabold ${isCorrect ? 'text-[#365B45]' : 'text-red-600'}`}>
                          {isCorrect ? `정답! ${target.name}` : `아쉽네요! 정답은 ${target.char} (${target.name})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setLetterQuizIdx((i) => i + 1);
                            setLetterQuizSelected(null);
                          }}
                          className="text-xs font-extrabold text-[#E8753D] underline shrink-0"
                        >
                          다음 문제 →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setReadingStep('words')}
                className="w-full py-3.5 bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-2xl shadow-xs"
              >
                다음 단계: 핵심 단어 조합 보기 →
              </button>
            </div>
          )}

          {/* Step 2: Word Breakdown */}
          {readingStep === 'words' && (
            <div className="space-y-4">
              <p className="text-xs font-bold text-[#292923]/75 leading-relaxed">
                방금 본 글자들이 모여 단어가 되었어요. 발음을 듣고 글자·쓰임새 분석 버튼으로 상세 해설을 확인해보세요.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {readingLesson.reading.vocabulary.map((vocab, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#F7F3E9] border border-[#E9DFCD] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                        className="text-xl font-bold text-[#365B45]"
                      >
                        {vocab.word}
                      </span>
                      <button
                        type="button"
                        disabled={isPlayingAny}
                        aria-label={`${vocab.word} 발음 듣기`}
                        onClick={() => handleSpeakAudio(vocab.word, false, `vocab-${idx}`)}
                        className="p-2 rounded-xl bg-white border border-[#E9DFCD] text-[#E8753D] hover:border-[#E8753D] disabled:opacity-60"
                      >
                        {playingAudioKey === `vocab-${idx}` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-sm font-black text-[#292923]">
                      [{vocab.koreanPronunciation || vocab.phonetic}]
                    </p>
                    <p className="text-[11px] font-mono text-[#292923]/65 font-semibold">{vocab.phonetic}</p>
                    <p className="text-xs font-extrabold text-[#E8753D]">{vocab.meaning}</p>
                    <button
                      type="button"
                      onClick={() =>
                        handleWordClick(
                          vocab.word,
                          vocab.phonetic,
                          vocab.meaning,
                          vocab.koreanPronunciation,
                          vocab.roleInSentence
                        )
                      }
                      className="w-full py-2 min-h-[38px] bg-white border border-[#E9DFCD] hover:border-[#365B45] rounded-xl text-[11px] font-extrabold text-[#365B45]"
                    >
                      글자·쓰임새 분석
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setReadingStep('sentence')}
                className="w-full py-3.5 bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-2xl shadow-xs"
              >
                다음 단계: 실생활 문장 읽기 →
              </button>
            </div>
          )}

          {/* Step 3: Real-Life Sentence */}
          {readingStep === 'sentence' && (
            <div className="space-y-4">
              <div className="bg-[#F7F3E9] p-5 sm:p-6 rounded-3xl border border-[#E9DFCD] text-center space-y-3">
                <span className="text-xs font-extrabold text-[#365B45] block">
                  {readingLesson.reading.contextType || '실생활'} 실제 문장
                </span>
                <p
                  style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                  className="text-2xl sm:text-3xl font-bold text-[#292923] tracking-wide leading-relaxed break-words"
                >
                  {readingLesson.reading.text}
                </p>
                {readingLesson.reading.koreanPronunciation && (
                  <p className="text-sm sm:text-base font-black text-[#365B45]">
                    [{readingLesson.reading.koreanPronunciation}]
                  </p>
                )}
                <p className="text-sm font-extrabold text-[#E8753D]">{readingLesson.reading.translation}</p>

                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={isPlayingAny}
                    onClick={() => handleSpeakAudio(readingLesson.reading.text, false, 'reading-normal')}
                    className="px-4 py-2.5 min-h-[42px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {playingAudioKey === 'reading-normal' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    문장 전체 듣기
                  </button>
                  <button
                    type="button"
                    disabled={isPlayingAny}
                    onClick={() => handleSpeakAudio(readingLesson.reading.text, true, 'reading-slow')}
                    className="px-4 py-2.5 min-h-[42px] bg-white text-[#292923] border border-[#E9DFCD] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {playingAudioKey === 'reading-slow' ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#E8753D]" />
                    ) : (
                      <Snail className="w-4 h-4 text-[#E8753D]" />
                    )}
                    천천히 듣기
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-extrabold text-[#292923] block">
                  문장 속 단어 눌러서 의미·글자 분석 보기
                </span>
                <div className="flex flex-wrap gap-2">
                  {readingLesson.reading.vocabulary.map((vocab, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() =>
                        handleWordClick(
                          vocab.word,
                          vocab.phonetic,
                          vocab.meaning,
                          vocab.koreanPronunciation,
                          vocab.roleInSentence
                        )
                      }
                      className="px-3.5 py-2.5 min-h-[42px] rounded-2xl bg-[#F7F3E9] border border-[#E9DFCD] hover:border-[#E8753D] text-xs font-extrabold text-[#365B45] transition-all"
                    >
                      <span style={{ fontFamily: "'Noto Sans Thai', sans-serif" }} className="text-sm mr-1.5">
                        {vocab.word}
                      </span>
                      <span className="text-[#292923]/75">({vocab.meaning})</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={handleCompleteReading}
              className={`w-full py-4 px-6 min-h-[50px] rounded-2xl text-sm font-extrabold shadow-sm transition-all flex items-center justify-center gap-2 ${
                readingDone
                  ? 'bg-[#365B45] text-white hover:bg-[#2d4d3b]'
                  : 'bg-[#292923] text-white hover:bg-[#3d3d35]'
              }`}
            >
              <CheckCircle className="w-5 h-5" />
              {readingDone ? '읽기 영역 완료됨 (듣기로 이동)' : '읽기 영역 완료하기'}
            </button>

            {readingDone && nextReadingCandidate && (
              <button
                type="button"
                onClick={() => handleAdvanceAreaLesson('reading')}
                className="w-full py-3 px-4 rounded-2xl bg-[#E8753D]/10 border border-[#E8753D]/30 text-xs font-extrabold text-[#E8753D] hover:bg-[#E8753D]/20 flex items-center justify-center gap-1.5"
              >
                <span>다음 읽기 학습하기 (Day {nextReadingCandidate.day})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {progressMap[readingLesson.id]?.isCompleted && (
              <button
                type="button"
                onClick={() => handleRecordExtraPractice('reading')}
                className="w-full py-3 px-4 rounded-2xl border border-[#E9DFCD] text-xs font-bold text-[#365B45] hover:bg-[#F7F3E9] flex items-center justify-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" /> 추가 읽기 연습 기록하기
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= READING WORD ANALYSIS MODAL ================= */}
      {selectedWord && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setSelectedWord(null)}
          role="dialog"
          aria-modal="true"
          aria-label="글자·쓰임새 분석"
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xl space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E9DFCD] pb-3">
              <span className="text-xs font-extrabold text-[#365B45]">
                {isAnalyzingWord ? '글자·쓰임새 분석 중...' : '글자·쓰임새 분석'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedWord(null)}
                aria-label="닫기"
                className="p-1.5 rounded-xl bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center bg-[#F7F3E9] rounded-2xl p-4 space-y-1.5">
              <p
                style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                className="text-3xl font-bold text-[#365B45]"
              >
                {selectedWord.word}
              </p>
              <p className="text-base font-black text-[#292923]">
                [{selectedWord.koreanPronunciation || selectedWord.phonetic}]
              </p>
              <p className="text-xs font-mono text-[#292923]/65 font-semibold">
                {selectedWord.phonetic}
              </p>
              <p className="text-sm font-extrabold text-[#E8753D] pt-0.5">
                {selectedWord.meaning}
              </p>
              <div className="flex justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isPlayingAny}
                  onClick={() => handleSpeakAudio(selectedWord.word, false, 'modal-normal')}
                  className="px-3.5 py-2 bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {playingAudioKey === 'modal-normal' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  듣기
                </button>
                <button
                  type="button"
                  disabled={isPlayingAny}
                  onClick={() => handleSpeakAudio(selectedWord.word, true, 'modal-slow')}
                  className="px-3.5 py-2 bg-white border border-[#E9DFCD] text-[#292923] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {playingAudioKey === 'modal-slow' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E8753D]" />
                  ) : (
                    <Snail className="w-3.5 h-3.5 text-[#E8753D]" />
                  )}
                  천천히
                </button>
              </div>
            </div>

            {selectedWord.charParts && selectedWord.charParts.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-extrabold text-[#292923] block">글자별 구성</span>
                <div className="space-y-1.5">
                  {selectedWord.charParts.map((part, idx) => (
                    <div
                      key={`${part.char}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F7F3E9]/70 border border-[#E9DFCD]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                          className="text-xl font-bold text-[#365B45] w-7 text-center shrink-0"
                        >
                          {part.char}
                        </span>
                        <span className="text-xs font-bold text-[#292923] truncate">
                          {part.label}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-[#E8753D] shrink-0">
                        {part.soundKo}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedWord.letterBreakdown && (
              <p className="text-xs font-bold text-[#365B45] leading-relaxed bg-[#365B45]/10 p-3 rounded-xl">
                자모 분해: {selectedWord.letterBreakdown}
              </p>
            )}

            {selectedWord.usage && (
              <p className="text-xs font-semibold text-[#292923]/85 leading-relaxed bg-[#F7F3E9]/60 p-3 rounded-xl">
                쓰임새: {selectedWord.usage}
              </p>
            )}

            <button
              type="button"
              onClick={() => setSelectedWord(null)}
              className="w-full py-3 bg-[#292923] text-white rounded-2xl text-xs font-extrabold hover:bg-[#3d3d35]"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/* ================= LISTENING (AUDIO-FIRST -> REVEAL) ================= */}
      {activeArea === 'listening' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-6">
          <div className="border-b border-[#E9DFCD] pb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PicoAvatar mood="relax" size="sm" />
              <div className="min-w-0">
                <span className="text-xs font-extrabold text-[#E8753D] block mb-1">
                  청해 연습 · 먼저 귀로 듣고 맞혀보세요
                </span>
                <p className="text-base sm:text-lg font-extrabold text-[#292923] leading-snug break-keep">
                  {listeningLesson.listening.title}
                </p>
              </div>
            </div>
          </div>

          {/* Audio Player Box */}
          <div className="bg-[#F7F3E9] p-5 rounded-3xl border border-[#E9DFCD] space-y-3 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isPlayingAny}
                onClick={() => handleSpeakAudio(listeningLesson.listening.script, false, 'listening-normal')}
                className="px-5 py-3 min-h-[46px] bg-[#E8753D] text-white rounded-2xl shadow-sm hover:bg-[#d4662f] inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold disabled:opacity-60"
              >
                {playingAudioKey === 'listening-normal' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                {hasListenedOnce ? '태국어 다시 듣기' : '태국어 음성 듣기'}
              </button>
              <button
                type="button"
                disabled={isPlayingAny}
                onClick={() => handleSpeakAudio(listeningLesson.listening.script, true, 'listening-slow')}
                className="px-4 py-3 min-h-[46px] bg-white text-[#292923] border border-[#E9DFCD] hover:border-[#E8753D] rounded-2xl inline-flex items-center gap-1.5 text-xs font-extrabold disabled:opacity-60"
              >
                {playingAudioKey === 'listening-slow' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#E8753D]" />
                ) : (
                  <Snail className="w-4 h-4 text-[#E8753D]" />
                )}
                천천히 듣기
              </button>
            </div>
            <p className="text-[11px] font-semibold text-[#292923]/65">
              {audioSourceNote ? `${audioSourceNote} · ` : ''}먼저 대본 없이 뜻을 추론해보세요.
            </p>
          </div>

          {/* Script & Translation (Hidden until submitted or manually toggled) */}
          <div className="bg-[#F7F3E9]/70 p-4 sm:p-5 rounded-2xl border border-[#E9DFCD] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#292923]/80 font-extrabold">
                대본 및 한국어 해석
              </span>
              <button
                type="button"
                onClick={() => setRevealScript(!revealScript)}
                className="text-xs font-bold text-[#365B45] inline-flex items-center gap-1 underline"
              >
                {revealScript ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealScript ? '대본 숨기기' : '대본 먼저 보기'}
              </button>
            </div>

            {revealScript ? (
              <div className="space-y-1.5 pt-1">
                <p
                  style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                  className="text-lg font-bold text-[#292923]"
                >
                  {listeningLesson.listening.script}
                </p>
                {listeningLesson.listening.koreanPronunciation && (
                  <p className="text-xs font-extrabold text-[#365B45]">
                    [{listeningLesson.listening.koreanPronunciation}]
                  </p>
                )}
                <p className="text-sm text-[#E8753D] font-extrabold">
                  {listeningLesson.listening.translation}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#292923]/60 font-medium">
                아래 청해 문제를 풀고 제출하면 태국어 대본과 한글 발음이 자동으로 열립니다.
              </p>
            )}
          </div>

          {/* Comprehension Quiz */}
          <div className="space-y-4">
            <h4 className="text-sm sm:text-base font-extrabold text-[#292923] leading-snug break-keep">
              청해 확인 문제: {listeningLesson.listening.question}
            </h4>

            <div className="space-y-2.5">
              {listeningLesson.listening.options.map((option, idx) => {
                const isSelected = selectedAnswer === idx;
                const isCorrectAnswer = idx === listeningLesson.listening.answerIndex;
                let btnStyle = 'bg-[#F7F3E9]/50 border-[#E9DFCD] text-[#292923]';
                if (listeningSubmitted) {
                  if (isCorrectAnswer) {
                    btnStyle = 'bg-[#365B45]/15 border-[#365B45] text-[#365B45] font-extrabold';
                  } else if (isSelected && !isCorrectAnswer) {
                    btnStyle = 'bg-red-500/15 border-red-500 text-red-700';
                  }
                } else if (isSelected) {
                  btnStyle = 'bg-[#E8753D]/10 border-[#E8753D] text-[#E8753D] font-extrabold';
                }

                return (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      if (!listeningSubmitted) {
                        setSelectedAnswer(idx);
                        setListeningErrorHint('');
                      }
                    }}
                    className={`w-full p-4 min-h-[48px] rounded-2xl border text-left text-sm font-bold transition-all flex items-center justify-between gap-2 ${btnStyle}`}
                  >
                    <span className="break-keep">
                      {idx + 1}. {option}
                    </span>
                    {listeningSubmitted && isCorrectAnswer && (
                      <CheckCircle className="w-4 h-4 text-[#365B45] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {listeningErrorHint && (
              <p className="text-xs font-extrabold text-red-600">{listeningErrorHint}</p>
            )}

            {!listeningSubmitted ? (
              <button
                type="button"
                onClick={handleSubmitListening}
                className="w-full py-4 min-h-[50px] bg-[#E8753D] text-white rounded-2xl text-sm font-extrabold shadow-sm hover:bg-[#d4662f] transition-colors"
              >
                정답 제출하기
              </button>
            ) : (
              <div className="text-center pt-2 space-y-3">
                {selectedAnswer === listeningLesson.listening.answerIndex ? (
                  <p className="text-sm font-extrabold text-[#365B45]">
                    정답입니다! 대본을 보며 한 번 더 귀로 확인해보세요.
                  </p>
                ) : (
                  <p className="text-sm font-extrabold text-red-600">
                    아쉽네요! 정답은 {listeningLesson.listening.answerIndex + 1}번입니다. 대본과 함께 다시 들어보세요.
                  </p>
                )}

                {listeningDone && nextListeningCandidate && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceAreaLesson('listening')}
                    className="w-full py-3.5 px-4 rounded-2xl bg-[#E8753D] text-white text-xs font-extrabold hover:bg-[#d4662f] flex items-center justify-center gap-1.5"
                  >
                    <span>다음 듣기 학습하기 (Day {nextListeningCandidate.day})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setListeningSubmitted(false);
                      setSelectedAnswer(null);
                      setListeningErrorHint('');
                    }}
                    className="text-xs font-bold underline text-[#292923]/75"
                  >
                    다시 풀기
                  </button>
                  {progressMap[listeningLesson.id]?.isCompleted && (
                    <button
                      type="button"
                      onClick={() => handleRecordExtraPractice('listening')}
                      className="text-xs font-bold text-[#365B45] underline inline-flex items-center gap-1"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> 추가 듣기 연습 기록
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
