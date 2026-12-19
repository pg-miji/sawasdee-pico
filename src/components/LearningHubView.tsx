import React, { useEffect, useRef, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  SpeakerGender,
  ExtraPracticeRecord,
} from '../types';
import {
  Mic,
  Square,
  BookOpen,
  Volume2,
  CheckCircle,
  ArrowLeft,
  Sparkles,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Snail,
  Keyboard,
  PlusCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { PicoAvatar } from './PicoAvatar';
import { getSpeakingForGender } from '../utils/gender';
import { getLetterSpeakText } from '../utils/thaiLetters';
import { playThaiAudio, stopActiveAudio } from '../services/tts';

interface LearningHubViewProps {
  lesson: OneDayLesson;
  progress: LessonProgress | null;
  gender: SpeakerGender;
  onSaveProgress: (updated: LessonProgress) => void;
  onSaveExtraPractice: (record: ExtraPracticeRecord) => Promise<void>;
  onBack: () => void;
  onReportError: (dayNumber: number) => void;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

interface SpeakingFeedbackResult {
  transcript?: string;
  feedback: string;
  structureTip?: string;
  toneNote?: string;
  score: number;
  encouragement: string;
}

interface WordExplanation {
  word: string;
  phonetic: string;
  koreanPronunciation?: string;
  meaning: string;
  usage?: string;
  letterBreakdown?: string;
}

export const LearningHubView: React.FC<LearningHubViewProps> = ({
  lesson,
  progress,
  gender,
  onSaveProgress,
  onSaveExtraPractice,
  onBack,
  onReportError,
  onNotify,
}) => {
  const [activeArea, setActiveArea] = useState<'speaking' | 'reading' | 'listening'>('speaking');

  const [speakingDone, setSpeakingDone] = useState(progress?.speakingCompleted || false);
  const [readingDone, setReadingDone] = useState(progress?.readingCompleted || false);
  const [listeningDone, setListeningDone] = useState(progress?.listeningCompleted || false);

  // Reading step progression for absolute beginners
  const [readingStep, setReadingStep] = useState<'letters' | 'words' | 'sentence'>('letters');

  // Audio playback state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioSourceNote, setAudioSourceNote] = useState<string>('AI 생성 태국어 음성');

  // Speaking recording & STT state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [userSpokenText, setUserSpokenText] = useState('');
  const [feedbackResult, setFeedbackResult] = useState<SpeakingFeedbackResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<any>(null);
  const recordingTimerRef = useRef<number | null>(null);

  // Reading word explain state
  const [selectedWord, setSelectedWord] = useState<WordExplanation | null>(null);
  const [isExplainingWord, setIsExplainingWord] = useState(false);

  // Listening state (hidden script first)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [listeningSubmitted, setListeningSubmitted] = useState(false);
  const [listeningErrorHint, setListeningErrorHint] = useState<string>('');
  const [revealScript, setRevealScript] = useState(false);
  const [hasListenedOnce, setHasListenedOnce] = useState(false);

  // Active interaction time tracker (counts only while user actively interacts)
  const activeSecondsRef = useRef<number>(progress?.studySeconds || 0);
  const lastInteractionAtRef = useRef<number>(Date.now());

  const markInteractiveActivity = () => {
    lastInteractionAtRef.current = Date.now();
  };

  useEffect(() => {
    setSpeakingDone(progress?.speakingCompleted || false);
    setReadingDone(progress?.readingCompleted || false);
    setListeningDone(progress?.listeningCompleted || false);
    activeSecondsRef.current = progress?.studySeconds || 0;
  }, [lesson.id, progress]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (Date.now() - lastInteractionAtRef.current <= 45000 && !document.hidden) {
        activeSecondsRef.current += 1;
      }
    }, 1000);
    return () => {
      window.clearInterval(interval);
      stopActiveAudio();
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const genderSpeaking = getSpeakingForGender(lesson.speaking, gender);

  const checkAndUpdateProgress = (sDone: boolean, rDone: boolean, lDone: boolean) => {
    markInteractiveActivity();
    const isNowCompleted = sDone && rDone && lDone;
    const now = new Date().toISOString();

    const updated: LessonProgress = {
      dayId: lesson.id,
      dayNumber: lesson.day,
      speakingCompleted: sDone,
      readingCompleted: rDone,
      listeningCompleted: lDone,
      isCompleted: isNowCompleted,
      studySeconds: activeSecondsRef.current,
      completedAt: isNowCompleted && !progress?.isCompleted ? now : progress?.completedAt,
      updatedAt: now,
    };

    onSaveProgress(updated);

    if (isNowCompleted && !progress?.isCompleted) {
      confetti({
        particleCount: 90,
        spread: 68,
        origin: { y: 0.6 },
      });
      onNotify(`Day ${lesson.day} 오늘의 학습을 모두 완료했어요!`, 'success');
    }
  };

  const handleSpeakAudio = async (text: string, slow = false) => {
    markInteractiveActivity();
    setIsPlayingAudio(true);
    const result = await playThaiAudio(text, gender, { slow });
    setIsPlayingAudio(false);

    if (result.ok) {
      setHasListenedOnce(true);
      setAudioSourceNote(
        result.source === 'ai' ? 'AI 생성 태국어 음성' : '기기 내장 태국어 음성'
      );
    } else if (result.message) {
      onNotify(result.message, 'error');
    }
  };

  const submitSpeakingAttempt = async (payload: {
    audioBase64?: string;
    audioMimeType?: string;
    userText?: string;
  }) => {
    markInteractiveActivity();
    setIsEvaluating(true);
    try {
      const res = await fetch('/api/gemini/speaking-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPhrase: genderSpeaking.phrase,
          targetMeaning: lesson.speaking.meaning,
          context: lesson.speaking.situation,
          gender,
          ...payload,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        onNotify('AI 음성 분석은 서버 환경에서만 사용할 수 있습니다.', 'info');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'AI 피드백 요청에 실패했습니다.', 'error');
        return;
      }
      setFeedbackResult(data);
    } catch {
      onNotify('네트워크 연결을 확인해주세요.', 'error');
    } finally {
      setIsEvaluating(false);
    }
  };

  const startMicRecording = async () => {
    markInteractiveActivity();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setShowTextFallback(true);
      onNotify('이 브라우저에서는 마이크 녹음을 지원하지 않아 직접 입력으로 전환합니다.', 'info');
      return;
    }

    try {
      stopActiveAudio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        if (speechRecRef.current) {
          try {
            speechRecRef.current.stop();
          } catch {
            // ignore
          }
        }
        setIsRecording(false);

        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          onNotify('녹음된 소리가 너무 짧습니다. 1초 이상 말한 뒤 정지해주세요.', 'info');
          return;
        }

        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          await submitSpeakingAttempt({
            audioBase64: base64,
            audioMimeType: mimeType.split(';')[0],
            userText: userSpokenText.trim() || undefined,
          });
        };
        reader.readAsDataURL(blob);
      };

      // Optional live Web Speech preview alongside MediaRecorder
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.lang = 'th-TH';
          recognition.interimResults = true;
          recognition.onresult = (event: any) => {
            const transcript = Array.from(event.results)
              .map((r: any) => r[0]?.transcript || '')
              .join(' ');
            if (transcript.trim()) {
              setUserSpokenText(transcript.trim());
            }
          };
          recognition.onerror = () => {};
          recognition.start();
          speechRecRef.current = recognition;
        } catch {
          // ignore speech recognition errors, MediaRecorder handles audio
        }
      }

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev + 1 >= 12) {
            recorder.stop();
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setShowTextFallback(true);
      onNotify('마이크 권한이 허용되지 않았습니다. 브라우저 권한을 확인하거나 아래 직접 입력을 사용하세요.', 'error');
    }
  };

  const stopMicRecording = () => {
    markInteractiveActivity();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleWordClick = async (
    word: string,
    phonetic: string,
    meaning: string,
    koreanPronunciation?: string
  ) => {
    markInteractiveActivity();
    setSelectedWord({ word, phonetic, koreanPronunciation, meaning });
    setIsExplainingWord(true);
    try {
      const res = await fetch('/api/gemini/explain-word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word, sentence: lesson.reading.text, gender }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.meaning) {
          setSelectedWord(data);
        }
      }
    } catch {
      // keep instant local dictionary view if offline
    } finally {
      setIsExplainingWord(false);
    }
  };

  const handleCompleteSpeaking = () => {
    setSpeakingDone(true);
    checkAndUpdateProgress(true, readingDone, listeningDone);
    if (!readingDone) setActiveArea('reading');
  };

  const handleCompleteReading = () => {
    setReadingDone(true);
    checkAndUpdateProgress(speakingDone, true, listeningDone);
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

    if (selectedAnswer === lesson.listening.answerIndex) {
      setListeningDone(true);
      checkAndUpdateProgress(speakingDone, readingDone, true);
    }
  };

  const handleRecordExtraPractice = async (type: 'speaking' | 'reading' | 'listening') => {
    markInteractiveActivity();
    const titles = {
      speaking: `${lesson.theme} — 회화 추가 발화 연습`,
      reading: `${lesson.theme} — 자모·단어 추가 읽기`,
      listening: `${lesson.theme} — 듣기 쉐도잉 추가 연습`,
    };
    await onSaveExtraPractice({
      id: `extra_${lesson.day}_${type}_${Date.now()}`,
      dayNumber: lesson.day,
      type,
      title: titles[type],
      summary: `Day ${lesson.day} ${type} 복습 완료`,
      completedAt: new Date().toISOString(),
    });
    onNotify('추가 학습 기록이 별도로 저장되었습니다.', 'success');
  };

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
          onClick={() => onReportError(lesson.day)}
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
            Day {lesson.day} · {gender === 'male' ? '남성 화자(ครับ/ผม)' : '여성 화자(ค่ะ/ฉัน)'}
          </span>
          {progress?.isCompleted && (
            <span className="text-xs font-extrabold text-[#365B45] flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> 오늘의 학습 완료됨
            </span>
          )}
        </div>
        <h2 className="text-lg sm:text-2xl font-black text-[#292923] leading-snug break-keep">
          {lesson.theme}
        </h2>

        <div className="grid grid-cols-3 gap-1.5 bg-[#F7F3E9] p-1.5 rounded-2xl border border-[#E9DFCD]">
          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('speaking');
            }}
            className={`flex items-center justify-center gap-1 min-h-[44px] py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'speaking'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-[#E8753D] shrink-0" />
            <span>회화</span>
            {speakingDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('reading');
            }}
            className={`flex items-center justify-center gap-1 min-h-[44px] py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'reading'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#365B45] shrink-0" />
            <span>읽기</span>
            {readingDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => {
              markInteractiveActivity();
              setActiveArea('listening');
            }}
            className={`flex items-center justify-center gap-1 min-h-[44px] py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${
              activeArea === 'listening'
                ? 'bg-white text-[#292923] shadow-sm border border-[#E9DFCD]'
                : 'text-[#292923]/70 hover:text-[#292923]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5 text-[#E8753D] shrink-0" />
            <span>듣기</span>
            {listeningDone && <CheckCircle className="w-3.5 h-3.5 text-[#365B45] shrink-0" />}
          </button>
        </div>
      </div>

      {/* ================= SPEAKING ================= */}
      {activeArea === 'speaking' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-6">
          <div className="border-b border-[#E9DFCD] pb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-extrabold text-[#E8753D] block mb-1">
                실생활 상황 · {lesson.speaking.title}
              </span>
              <p className="text-sm sm:text-base text-[#292923] font-bold leading-relaxed break-keep">
                {lesson.speaking.situation}
              </p>
            </div>
            <PicoAvatar mood="curious" size="sm" />
          </div>

          <div className="text-center bg-[#F7F3E9] p-5 sm:p-6 rounded-3xl border border-[#E9DFCD] space-y-3">
            <span className="text-[11px] text-[#365B45] font-extrabold block">
              {genderSpeaking.particleLabel}
            </span>
            <h3
              style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
              className="text-2xl sm:text-3xl font-bold text-[#365B45] leading-snug break-words"
            >
              {genderSpeaking.phrase}
            </h3>
            <p className="text-base sm:text-lg font-black text-[#292923]">
              [{genderSpeaking.koreanPronunciation}]
            </p>
            <p className="text-xs font-mono text-[#292923]/65 font-semibold">
              {genderSpeaking.phonetic}
            </p>
            <p className="text-sm font-extrabold text-[#E8753D] pt-1">
              뜻: {lesson.speaking.meaning}
            </p>
            {lesson.speaking.contextNote && (
              <p className="text-xs text-[#292923]/80 font-medium bg-white/80 rounded-2xl p-3 text-left leading-relaxed">
                {lesson.speaking.contextNote}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isPlayingAudio}
                onClick={() => handleSpeakAudio(genderSpeaking.phrase, false)}
                className="px-4 py-2.5 min-h-[44px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs hover:bg-[#2d4d3b] disabled:opacity-60"
              >
                {isPlayingAudio ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
                원어민 발음 듣기
              </button>
              <button
                type="button"
                disabled={isPlayingAudio}
                onClick={() => handleSpeakAudio(genderSpeaking.phrase, true)}
                className="px-4 py-2.5 min-h-[44px] bg-white text-[#292923] border border-[#E9DFCD] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#E8753D] disabled:opacity-60"
              >
                <Snail className="w-4 h-4 text-[#E8753D]" />
                천천히 듣기
              </button>
            </div>
            <span className="text-[11px] text-[#292923]/55 font-semibold block">
              음성 출처: {audioSourceNote}
            </span>
          </div>

          {/* Voice Practice UI */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-extrabold text-[#292923]">
                직접 말하기 연습 (마이크 음성 인식)
              </span>
              <button
                type="button"
                onClick={() => setShowTextFallback(!showTextFallback)}
                className="text-xs font-bold text-[#365B45] underline inline-flex items-center gap-1"
              >
                <Keyboard className="w-3.5 h-3.5" />
                {showTextFallback ? '입력창 닫기' : '말하기 어려울 때 직접 입력'}
              </button>
            </div>

            <div className="bg-[#F7F3E9]/70 border border-[#E9DFCD] rounded-2xl p-4 space-y-3 text-center">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={isEvaluating}
                  onClick={startMicRecording}
                  className="w-full py-4 px-5 min-h-[52px] bg-[#E8753D] hover:bg-[#d4662f] text-white rounded-2xl text-sm font-black shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {isEvaluating ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      음성을 분석하고 있어요...
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5" />
                      마이크 누르고 따라 말하기
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopMicRecording}
                  className="w-full py-4 px-5 min-h-[52px] bg-[#292923] hover:bg-[#3d3d35] text-white rounded-2xl text-sm font-black shadow-sm flex items-center justify-center gap-2 transition-all"
                >
                  <Square className="w-4 h-4 fill-red-500 text-red-500" />
                  녹음 중 ({recordingSeconds}초) · 누르면 분석 시작
                </button>
              )}

              <p className="text-[11px] text-[#292923]/70 font-medium leading-relaxed">
                태국어 글자를 몰라도 위의 한글 발음 <strong>[{genderSpeaking.koreanPronunciation}]</strong>을 보고 소리 내어 말해보세요.
              </p>
            </div>

            {showTextFallback && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={userSpokenText}
                  onChange={(e) => setUserSpokenText(e.target.value)}
                  placeholder={`예: ${genderSpeaking.koreanPronunciation} 또는 태국어 입력`}
                  className="w-full sm:flex-1 min-w-0 px-4 py-3 min-h-[44px] rounded-2xl border border-[#E9DFCD] bg-[#F7F3E9]/50 text-sm font-bold text-[#292923] focus:outline-none focus:border-[#E8753D]"
                />
                <button
                  type="button"
                  onClick={() => submitSpeakingAttempt({ userText: userSpokenText })}
                  disabled={isEvaluating || !userSpokenText.trim()}
                  className="px-5 py-3 min-h-[44px] bg-[#365B45] text-white rounded-2xl text-xs font-extrabold hover:bg-[#2d4d3b] transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  입력 평가받기
                </button>
              </div>
            )}

            {feedbackResult && (
              <div className="bg-[#365B45]/10 border border-[#365B45]/30 p-5 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#365B45]">피코의 회화 피드백</span>
                  <span className="text-xs font-extrabold bg-[#365B45] text-white px-2.5 py-1 rounded-xl">
                    의미 전달 {feedbackResult.score}점
                  </span>
                </div>
                {feedbackResult.transcript && (
                  <p className="text-xs font-bold text-[#292923]/75">
                    인식된 발화: "{feedbackResult.transcript}"
                  </p>
                )}
                <p className="text-sm font-bold text-[#292923] leading-relaxed">
                  {feedbackResult.feedback}
                </p>
                {feedbackResult.structureTip && (
                  <p className="text-xs font-semibold text-[#365B45] leading-relaxed">
                    팁: {feedbackResult.structureTip}
                  </p>
                )}
                {feedbackResult.toneNote && (
                  <p className="text-[11px] font-medium text-[#292923]/65">
                    {feedbackResult.toneNote}
                  </p>
                )}
                <p className="text-xs font-extrabold text-[#E8753D]">{feedbackResult.encouragement}</p>
              </div>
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

            {progress?.isCompleted && (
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
                기초 읽기 스텝 · {lesson.reading.contextType || '실생활'}
              </span>
              <p className="text-base sm:text-lg font-extrabold text-[#292923] break-keep">
                {lesson.reading.title}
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
                오늘 문장을 읽기 전에 꼭 필요한 태국 문자 {lesson.reading.letterGuides?.length || 0}개부터 먼저 눈과 귀로 익혀요.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(lesson.reading.letterGuides || []).map((lg, idx) => (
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
                      disabled={isPlayingAudio}
                      onClick={() => handleSpeakAudio(getLetterSpeakText(lg), true)}
                      className="w-full py-2 min-h-[38px] bg-white border border-[#E9DFCD] hover:border-[#E8753D] rounded-xl text-xs font-bold text-[#292923] flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#E8753D]" />
                      글자 소리 듣기
                    </button>
                  </div>
                ))}
              </div>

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
                방금 본 글자들이 모여 단어가 되었어요. 카드를 눌러 발음을 듣고 AI 상세 해설을 확인해보세요.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {lesson.reading.vocabulary.map((vocab, idx) => (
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
                        aria-label={`${vocab.word} 발음 듣기`}
                        onClick={() => handleSpeakAudio(vocab.word, false)}
                        className="p-2 rounded-xl bg-white border border-[#E9DFCD] text-[#E8753D] hover:border-[#E8753D]"
                      >
                        <Volume2 className="w-4 h-4" />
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
                        handleWordClick(vocab.word, vocab.phonetic, vocab.meaning, vocab.koreanPronunciation)
                      }
                      className="w-full py-2 min-h-[38px] bg-white border border-[#E9DFCD] hover:border-[#365B45] rounded-xl text-[11px] font-extrabold text-[#365B45]"
                    >
                      AI 글자·쓰임새 분석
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
                  {lesson.reading.contextType || '실생활'} 실제 문장
                </span>
                <p
                  style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                  className="text-2xl sm:text-3xl font-bold text-[#292923] tracking-wide leading-relaxed break-words"
                >
                  {lesson.reading.text}
                </p>
                {lesson.reading.koreanPronunciation && (
                  <p className="text-sm sm:text-base font-black text-[#365B45]">
                    [{lesson.reading.koreanPronunciation}]
                  </p>
                )}
                <p className="text-sm font-extrabold text-[#E8753D]">{lesson.reading.translation}</p>

                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={isPlayingAudio}
                    onClick={() => handleSpeakAudio(lesson.reading.text, false)}
                    className="px-4 py-2.5 min-h-[42px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" /> 문장 전체 듣기
                  </button>
                  <button
                    type="button"
                    disabled={isPlayingAudio}
                    onClick={() => handleSpeakAudio(lesson.reading.text, true)}
                    className="px-4 py-2.5 min-h-[42px] bg-white text-[#292923] border border-[#E9DFCD] rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Snail className="w-4 h-4 text-[#E8753D]" /> 천천히 듣기
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-extrabold text-[#292923] block">
                  문장 속 단어 눌러서 의미 확인하기
                </span>
                <div className="flex flex-wrap gap-2">
                  {lesson.reading.vocabulary.map((vocab, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() =>
                        handleWordClick(vocab.word, vocab.phonetic, vocab.meaning, vocab.koreanPronunciation)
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

          {selectedWord && (
            <div className="bg-[#365B45]/10 border border-[#365B45]/30 p-5 rounded-2xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#365B45]">
                  {isExplainingWord ? 'AI 단어 분석 중...' : '단어 상세 해설'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedWord(null)}
                  className="text-xs font-bold underline text-[#292923]"
                >
                  닫기
                </button>
              </div>
              <h5 className="text-base font-extrabold text-[#292923]">
                <span style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}>{selectedWord.word}</span>{' '}
                <span className="text-xs font-bold text-[#365B45]">
                  [{selectedWord.koreanPronunciation || selectedWord.phonetic}]
                </span>
              </h5>
              <p className="text-sm font-extrabold text-[#E8753D]">{selectedWord.meaning}</p>
              {selectedWord.letterBreakdown && (
                <p className="text-xs font-bold text-[#365B45] leading-relaxed">
                  자모 분해: {selectedWord.letterBreakdown}
                </p>
              )}
              {selectedWord.usage && (
                <p className="text-xs font-semibold text-[#292923]/85 leading-relaxed">
                  쓰임새: {selectedWord.usage}
                </p>
              )}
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

            {progress?.isCompleted && (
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
                  {lesson.listening.title}
                </p>
              </div>
            </div>
          </div>

          {/* Audio Player Box */}
          <div className="bg-[#F7F3E9] p-5 rounded-3xl border border-[#E9DFCD] space-y-3 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isPlayingAudio}
                onClick={() => handleSpeakAudio(lesson.listening.script, false)}
                className="px-5 py-3 min-h-[46px] bg-[#E8753D] text-white rounded-2xl shadow-sm hover:bg-[#d4662f] inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold disabled:opacity-60"
              >
                {isPlayingAudio ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
                {hasListenedOnce ? '태국어 다시 듣기' : '태국어 음성 듣기'}
              </button>
              <button
                type="button"
                disabled={isPlayingAudio}
                onClick={() => handleSpeakAudio(lesson.listening.script, true)}
                className="px-4 py-3 min-h-[46px] bg-white text-[#292923] border border-[#E9DFCD] hover:border-[#E8753D] rounded-2xl inline-flex items-center gap-1.5 text-xs font-extrabold disabled:opacity-60"
              >
                <Snail className="w-4 h-4 text-[#E8753D]" />
                천천히 듣기
              </button>
            </div>
            <p className="text-[11px] font-semibold text-[#292923]/65">
              {lesson.listening.audioSource === 'native' ? '원어민 녹음 음성' : audioSourceNote} · 먼저 대본 없이 뜻을 추론해보세요.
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
                  {lesson.listening.script}
                </p>
                {lesson.listening.koreanPronunciation && (
                  <p className="text-xs font-extrabold text-[#365B45]">
                    [{lesson.listening.koreanPronunciation}]
                  </p>
                )}
                <p className="text-sm text-[#E8753D] font-extrabold">
                  {lesson.listening.translation}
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
              청해 확인 문제: {lesson.listening.question}
            </h4>

            <div className="space-y-2.5">
              {lesson.listening.options.map((option, idx) => {
                const isSelected = selectedAnswer === idx;
                const isCorrectAnswer = idx === lesson.listening.answerIndex;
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
                {selectedAnswer === lesson.listening.answerIndex ? (
                  <p className="text-sm font-extrabold text-[#365B45]">
                    정답입니다! 대본을 보며 한 번 더 귀로 확인해보세요.
                  </p>
                ) : (
                  <p className="text-sm font-extrabold text-red-600">
                    아쉽네요! 정답은 {lesson.listening.answerIndex + 1}번입니다. 대본과 함께 다시 들어보세요.
                  </p>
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
                  {progress?.isCompleted && (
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
