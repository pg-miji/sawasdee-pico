import React, { useMemo, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  QuizRecord,
  SpeakerGender,
} from '../types';
import { Award, RefreshCw, Sparkles, Volume2, BookOpen, Lock } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PicoAvatar } from './PicoAvatar';
import { getSpeakingForGender } from '../utils/gender';
import { playThaiAudio } from '../services/tts';

interface QuizViewProps {
  lessons: OneDayLesson[];
  progressMap: Record<string, LessonProgress>;
  quizRecords: QuizRecord[];
  gender: SpeakerGender;
  onSaveQuizRecord: (record: QuizRecord) => void;
  onGoHome: () => void;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

type QuizMode = 'comprehensive' | 'speaking' | 'reading' | 'listening' | 'wrong-review';

interface GeneratedQuestion {
  tag: string;
  question: string;
  audioText?: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.abs((seed * (i + 7) + 13) % (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOptions(correct: string, distractors: string[], seed: number): { options: string[]; answerIndex: number } {
  const uniqueDistractors = Array.from(new Set(distractors.filter((d) => d && d !== correct))).slice(0, 3);
  const fallbacks = ['마이 뺀 라이 (괜찮아요)', '커톳 카 (죄송합니다)', '타오라이 카 (얼마인가요?)', '아러이 막 (매우 맛있어요)'];
  for (const fb of fallbacks) {
    if (uniqueDistractors.length >= 3) break;
    if (fb !== correct && !uniqueDistractors.includes(fb)) {
      uniqueDistractors.push(fb);
    }
  }
  const combined = deterministicShuffle([correct, ...uniqueDistractors.slice(0, 3)], seed);
  return {
    options: combined,
    answerIndex: combined.indexOf(correct),
  };
}

export const QuizView: React.FC<QuizViewProps> = ({
  lessons,
  progressMap,
  quizRecords,
  gender,
  onSaveQuizRecord,
  onGoHome,
  onNotify,
}) => {
  const completedLessons = useMemo(
    () => lessons.filter((l) => progressMap[l.id]?.isCompleted),
    [lessons, progressMap]
  );

  const pastWrongItems = useMemo(() => {
    const list: {
      question: string;
      correctAnswer: string;
      explanation: string;
      dayNumber: number;
    }[] = [];
    const seen = new Set<string>();
    quizRecords.forEach((rec) => {
      rec.incorrectQuestions.forEach((inc) => {
        if (!seen.has(inc.question)) {
          seen.add(inc.question);
          list.push({ ...inc, dayNumber: rec.dayNumber });
        }
      });
    });
    return list;
  }, [quizRecords]);

  const [selectedDayNum, setSelectedDayNum] = useState<number>(() => completedLessons[0]?.day || 1);
  const [quizMode, setQuizMode] = useState<QuizMode>('comprehensive');
  const [currentQuizStarted, setCurrentQuizStarted] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [validationHint, setValidationHint] = useState('');
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [incorrectList, setIncorrectList] = useState<QuizRecord['incorrectQuestions']>([]);

  const activeCompletedDay = completedLessons.find((l) => l.day === selectedDayNum) || completedLessons[0];

  const questions: GeneratedQuestion[] = useMemo(() => {
    if (!activeCompletedDay) return [];

    const otherLessons = lessons.filter((l) => l.day !== activeCompletedDay.day);
    const otherPhrases = otherLessons.map((l) => getSpeakingForGender(l.speaking, gender).phrase);
    const otherTranslations = otherLessons.map((l) => l.reading.translation);
    const otherVocabMeanings = otherLessons.flatMap((l) => l.reading.vocabulary.map((v) => v.meaning));

    const gSpeaking = getSpeakingForGender(activeCompletedDay.speaking, gender);

    if (quizMode === 'wrong-review' && pastWrongItems.length > 0) {
      return pastWrongItems.slice(0, 5).map((item, idx) => {
        const pool = [...otherPhrases, ...otherTranslations, ...otherVocabMeanings];
        const { options, answerIndex } = buildOptions(item.correctAnswer, pool, idx + 41);
        return {
          tag: `오답 복습 · Day ${item.dayNumber}`,
          question: item.question,
          options,
          answerIndex,
          explanation: item.explanation,
        };
      });
    }

    const qSpeakingMeaning: GeneratedQuestion = (() => {
      const { options, answerIndex } = buildOptions(
        gSpeaking.phrase,
        otherPhrases,
        activeCompletedDay.day * 3
      );
      return {
        tag: '회화 · 상황 표현',
        question: `"${activeCompletedDay.speaking.situation}" 상황에서 말하는 알맞은 태국어 표현은?`,
        audioText: gSpeaking.phrase,
        options,
        answerIndex,
        explanation: `${gSpeaking.phrase} [${gSpeaking.koreanPronunciation}] = ${activeCompletedDay.speaking.meaning}`,
      };
    })();

    const qBlankParticle: GeneratedQuestion = (() => {
      const expectedParticle = gender === 'male' ? 'ครับ (크랍)' : 'ค่ะ / คะ (카)';
      const { options, answerIndex } = buildOptions(
        expectedParticle,
        [
          gender === 'male' ? 'ค่ะ / คะ (카)' : 'ครับ (크랍)',
          'ไหม (마이)',
          'ไม่ (마이)',
        ],
        activeCompletedDay.day * 5
      );
      return {
        tag: '빈칸 채우기 · 성별 종결어미',
        question: `현재 설정된 화자 성별(${gender === 'male' ? '남성' : '여성'})에 맞게 문장 끝에 붙이는 정중한 종결어미는?`,
        options,
        answerIndex,
        explanation:
          gender === 'male'
            ? '남성 화자는 정중한 평서문·의문문 끝에 ครับ(크랍)을 붙입니다.'
            : '여성 화자는 정중한 평서문에 ค่ะ(카), 의문문에는 คะ(카)를 붙입니다.',
      };
    })();

    const qReadingSentence: GeneratedQuestion = (() => {
      const { options, answerIndex } = buildOptions(
        activeCompletedDay.reading.translation,
        otherTranslations,
        activeCompletedDay.day * 7
      );
      return {
        tag: '읽기 · 문장 의미',
        question: `태국어 문장 "${activeCompletedDay.reading.text}"의 올바른 한국어 뜻은?`,
        audioText: activeCompletedDay.reading.text,
        options,
        answerIndex,
        explanation: `${activeCompletedDay.reading.text} = ${activeCompletedDay.reading.translation}`,
      };
    })();

    const qVocab: GeneratedQuestion | null = activeCompletedDay.reading.vocabulary[0]
      ? (() => {
          const targetV = activeCompletedDay.reading.vocabulary[0];
          const { options, answerIndex } = buildOptions(
            targetV.meaning,
            otherVocabMeanings,
            activeCompletedDay.day * 11
          );
          return {
            tag: '읽기 · 핵심 단어',
            question: `단어 "${targetV.word}" [${targetV.koreanPronunciation || targetV.phonetic}]의 뜻은 무엇인가요?`,
            audioText: targetV.word,
            options,
            answerIndex,
            explanation: `${targetV.word} = ${targetV.meaning}`,
          };
        })()
      : null;

    const qListening: GeneratedQuestion = {
      tag: '듣기 · 청해 확인',
      question: activeCompletedDay.listening.question,
      audioText: activeCompletedDay.listening.script,
      options: activeCompletedDay.listening.options,
      answerIndex: activeCompletedDay.listening.answerIndex,
      explanation: `대본: "${activeCompletedDay.listening.script}" (${activeCompletedDay.listening.translation})`,
    };

    if (quizMode === 'speaking') return [qSpeakingMeaning, qBlankParticle];
    if (quizMode === 'reading') return [qReadingSentence, ...(qVocab ? [qVocab] : [])];
    if (quizMode === 'listening') return [qListening];
    return [qSpeakingMeaning, qReadingSentence, ...(qVocab ? [qVocab] : []), qListening, qBlankParticle];
  }, [activeCompletedDay, gender, lessons, pastWrongItems, quizMode]);

  const handleStartQuiz = () => {
    if (questions.length === 0) return;
    setCurrentQuizStarted(true);
    setQuestionIndex(0);
    setScore(0);
    setQuizFinished(false);
    setSelectedOption(null);
    setValidationHint('');
    setIncorrectList([]);
  };

  const handleAnswerSubmit = () => {
    if (selectedOption === null) {
      setValidationHint('정답 보기를 하나 선택해주세요.');
      return;
    }
    setValidationHint('');

    const q = questions[questionIndex];
    const isCorrect = selectedOption === q.answerIndex;
    let newScore = score;
    const newIncorrects = [...incorrectList];

    if (isCorrect) {
      newScore += 1;
      setScore(newScore);
    } else {
      newIncorrects.push({
        question: q.question,
        userAnswer: q.options[selectedOption],
        correctAnswer: q.options[q.answerIndex],
        explanation: q.explanation,
      });
      setIncorrectList(newIncorrects);
    }

    if (questionIndex + 1 < questions.length) {
      setQuestionIndex(questionIndex + 1);
      setSelectedOption(null);
    } else {
      setQuizFinished(true);
      const finalRecord: QuizRecord = {
        id: `quiz_day_${activeCompletedDay?.day || 0}_${Date.now()}`,
        dayNumber: activeCompletedDay?.day || 0,
        mode: quizMode,
        score: Math.round((newScore / questions.length) * 100),
        totalQuestions: questions.length,
        incorrectQuestions: newIncorrects,
        completedAt: new Date().toISOString(),
      };
      onSaveQuizRecord(finalRecord);

      if (newScore === questions.length) {
        confetti({ particleCount: 80, spread: 60 });
      }
    }
  };

  const handleListenQuestionAudio = async (text: string) => {
    const res = await playThaiAudio(text, gender, { slow: false });
    if (!res.ok && res.message) {
      onNotify(res.message, 'error');
    }
  };

  // Strict Gating: If 0 completed lessons, do not show uncompleted days as quizzable
  if (completedLessons.length === 0) {
    return (
      <div className="space-y-6 pb-28 max-w-full overflow-x-hidden">
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E9DFCD] shadow-sm text-center space-y-5">
          <div className="flex justify-center">
            <PicoAvatar mood="curious" size="lg" />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#E8753D]">
              <Lock className="w-4 h-4" /> 학습 완료 후 퀴즈 잠금 해제
            </div>
            <h2 className="text-xl font-black text-[#292923]">
              아직 완료한 데일리 학습이 없어요
            </h2>
            <p className="text-xs sm:text-sm text-[#292923]/75 font-semibold leading-relaxed max-w-md mx-auto break-keep">
              퀴즈는 실제로 학습을 완료한 날짜의 표현만 복습할 수 있도록 설계되어 있어요. 먼저 Day 1의 회화·읽기·듣기를 완료하면 퀴즈가 열립니다!
            </p>
          </div>
          <button
            type="button"
            onClick={onGoHome}
            className="w-full sm:w-auto px-6 py-4 min-h-[48px] bg-[#E8753D] hover:bg-[#d4662f] text-white font-black rounded-2xl shadow-sm inline-flex items-center justify-center gap-2 text-sm"
          >
            <BookOpen className="w-4 h-4" />
            학습 홈으로 이동하기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28 max-w-full overflow-x-hidden">
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E8753D]/10 flex items-center justify-center text-[#E8753D] shrink-0">
          <Award className="w-7 h-7" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#292923]">태국어 복습 퀴즈</h2>
          <p className="text-xs text-[#292923]/70 font-semibold break-keep">
            완료한 {completedLessons.length}일치 학습 내용을 바탕으로 실력을 점검합니다.
          </p>
        </div>
      </div>

      {!currentQuizStarted ? (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-5">
          <div className="space-y-2">
            <label className="text-xs font-extrabold text-[#292923] block">
              복습할 Day 선택 (완료한 학습만 표시)
            </label>
            <select
              value={activeCompletedDay?.day || completedLessons[0].day}
              onChange={(e) => setSelectedDayNum(Number(e.target.value))}
              className="w-full px-4 py-3 min-h-[46px] rounded-2xl border border-[#E9DFCD] bg-[#F7F3E9] text-sm font-extrabold text-[#292923]"
            >
              {completedLessons.map((l) => (
                <option key={l.id} value={l.day}>
                  Day {l.day}: {l.theme}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-extrabold text-[#292923] block">퀴즈 유형 선택</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'comprehensive', label: '종합 퀴즈' },
                { id: 'speaking', label: '회화 중심' },
                { id: 'reading', label: '읽기·단어' },
                { id: 'listening', label: '듣기 청해' },
                ...(pastWrongItems.length > 0
                  ? [{ id: 'wrong-review', label: `오답 복습 (${pastWrongItems.length})` }]
                  : []),
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setQuizMode(m.id as QuizMode)}
                  className={`py-3 px-3 min-h-[44px] rounded-2xl border text-xs font-extrabold transition-all ${
                    quizMode === m.id
                      ? 'bg-[#365B45] text-white border-[#365B45]'
                      : 'bg-[#F7F3E9]/70 text-[#292923] border-[#E9DFCD] hover:border-[#E8753D]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartQuiz}
            className="w-full py-4 min-h-[50px] bg-[#E8753D] hover:bg-[#d4662f] text-white font-extrabold rounded-2xl shadow-sm transition-all flex items-center justify-center gap-2 text-sm"
          >
            <Sparkles className="w-5 h-5" />
            퀴즈 시작하기 (총 {questions.length}문항)
          </button>
        </div>
      ) : !quizFinished ? (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-[#E9DFCD] pb-3 gap-2">
            <span className="text-xs font-extrabold text-[#E8753D]">
              {questions[questionIndex]?.tag}
            </span>
            <span className="text-xs text-[#292923]/70 font-extrabold">
              {questionIndex + 1} / {questions.length}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="space-y-3 min-w-0 flex-1">
              <h3 className="text-base sm:text-lg font-extrabold text-[#292923] leading-relaxed break-keep">
                {questions[questionIndex]?.question}
              </h3>
              {questions[questionIndex]?.audioText && (
                <button
                  type="button"
                  onClick={() => handleListenQuestionAudio(questions[questionIndex].audioText!)}
                  className="px-4 py-2 min-h-[40px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" /> 태국어 음성 듣기
                </button>
              )}
            </div>
            <PicoAvatar mood="think" size="sm" />
          </div>

          <div className="space-y-2.5">
            {questions[questionIndex]?.options.map((opt, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => {
                  setSelectedOption(idx);
                  setValidationHint('');
                }}
                className={`w-full p-4 min-h-[48px] rounded-2xl border text-left text-sm font-bold transition-all flex items-center justify-between gap-2 ${
                  selectedOption === idx
                    ? 'bg-[#E8753D]/10 border-[#E8753D] text-[#E8753D] shadow-xs'
                    : 'bg-[#F7F3E9]/60 border-[#E9DFCD] text-[#292923] hover:border-[#365B45]'
                }`}
              >
                <span className="break-keep">
                  {idx + 1}. {opt}
                </span>
              </button>
            ))}
          </div>

          {validationHint && (
            <p className="text-xs font-extrabold text-red-600">{validationHint}</p>
          )}

          <button
            type="button"
            onClick={handleAnswerSubmit}
            className="w-full py-4 min-h-[50px] bg-[#365B45] hover:bg-[#2d4d3b] text-white font-extrabold rounded-2xl shadow-sm transition-all text-sm"
          >
            {questionIndex + 1 === questions.length ? '결과 확인하기' : '다음 문제'}
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-6 text-center">
          <div className="flex justify-center">
            <PicoAvatar mood={score === questions.length ? 'celebrate' : 'thumbsUp'} size="lg" />
          </div>

          <div>
            <h3 className="text-xl font-extrabold text-[#292923]">퀴즈 완료!</h3>
            <p className="text-3xl font-black text-[#E8753D] mt-1">
              {Math.round((score / questions.length) * 100)}점{' '}
              <span className="text-sm font-bold text-[#292923]/60">
                ({score} / {questions.length}문항 정답)
              </span>
            </p>
          </div>

          {incorrectList.length > 0 && (
            <div className="text-left space-y-3 bg-[#F7F3E9] p-5 rounded-2xl border border-[#E9DFCD]">
              <h4 className="text-xs font-extrabold text-[#E8753D]">틀린 문제 오답 노트 (자동 저장됨)</h4>
              {incorrectList.map((inc, i) => (
                <div key={i} className="text-xs space-y-1 border-b border-[#E9DFCD] pb-3 last:border-0">
                  <p className="font-extrabold text-[#292923]">{inc.question}</p>
                  <p className="text-red-600 font-bold">내 답변: {inc.userAnswer}</p>
                  <p className="text-[#365B45] font-extrabold">{inc.explanation}</p>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setCurrentQuizStarted(false)}
            className="w-full py-4 min-h-[50px] bg-[#E8753D] hover:bg-[#d4662f] text-white font-extrabold rounded-2xl shadow-sm transition-all flex items-center justify-center gap-2 text-sm"
          >
            <RefreshCw className="w-4 h-4" /> 다른 퀴즈 선택하기
          </button>
        </div>
      )}
    </div>
  );
};
