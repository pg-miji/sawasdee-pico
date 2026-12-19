import React, { useEffect, useRef, useState } from 'react';
import {
  OneDayLesson,
  LessonProgress,
  QuizRecord,
  ExtraPracticeRecord,
  UserSettings,
  ContentErrorReport,
} from './types';
import {
  ContentRepository,
  LearningRepository,
  QuizRepository,
  SettingsRepository,
  BackupRepository,
  ErrorReportRepository,
  ReportRepository,
} from './services/db';
import { INITIAL_LESSONS } from './services/curriculum';

import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomeView } from './components/HomeView';
import { LearningHubView } from './components/LearningHubView';
import { QuizView } from './components/QuizView';
import { CalendarView } from './components/CalendarView';
import { ReportView } from './components/ReportView';
import { SettingsView } from './components/SettingsView';
import { ErrorModal } from './components/ErrorModal';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import { OfflineBanner } from './components/OfflineBanner';
import { PicoAvatar } from './components/PicoAvatar';

interface ToastState {
  message: string;
  type: 'info' | 'success' | 'error';
}

export default function App() {
  const [lessons, setLessons] = useState<OneDayLesson[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, LessonProgress>>({});
  const [progressList, setProgressList] = useState<LessonProgress[]>([]);
  const [quizRecords, setQuizRecords] = useState<QuizRecord[]>([]);
  const [extraPracticeList, setExtraPracticeList] = useState<ExtraPracticeRecord[]>([]);
  const [settings, setSettings] = useState<UserSettings>({
    startDate: '2026-12-19',
    gender: 'female',
    schemaVersion: 2,
  });

  const [currentTab, setCurrentTab] = useState<string>('home');
  const [activeLesson, setActiveLesson] = useState<OneDayLesson | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
  const [errorDayNumber, setErrorDayNumber] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoRefillCheckedRef = useRef(false);

  const showToast = (message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  useEffect(() => {
    async function initApp() {
      try {
        await BackupRepository.checkAndRunAutoBackup();

        const loadedLessons = await ContentRepository.getAllLessons();
        const loadedProgress = await LearningRepository.getAllProgress();
        const loadedQuizzes = await QuizRepository.getAllQuizRecords();
        const loadedExtra = await LearningRepository.getAllExtraPractice();
        const loadedSettings = await SettingsRepository.getSettings();

        setLessons(loadedLessons);
        setProgressList(loadedProgress);

        const pMap: Record<string, LessonProgress> = {};
        loadedProgress.forEach((p) => {
          pMap[p.dayId] = p;
        });
        setProgressMap(pMap);

        setQuizRecords(loadedQuizzes);
        setExtraPracticeList(loadedExtra);
        setSettings(loadedSettings);
      } catch (e) {
        console.error('App initialization error:', e);
        setLessons(INITIAL_LESSONS);
      } finally {
        setIsLoading(false);
      }
    }

    initApp();
  }, []);

  const handleExtendLessons = async (count = 7) => {
    try {
      const currentLessons = lessons.length > 0 ? lessons : await ContentRepository.getAllLessons();
      const maxDay = currentLessons.reduce((max, l) => Math.max(max, l.day), 0);
      const res = await fetch('/api/gemini/generate-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDay: maxDay + 1,
          count,
          existingThemes: currentLessons.map((l) => l.theme),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast('AI 콘텐츠 생성은 서버 환경에서만 사용할 수 있습니다.', 'info');
        return;
      }
      const data = await res.json();
      if (!res.ok || !Array.isArray(data) || data.length === 0) {
        showToast(data.error || '추가 콘텐츠를 생성하지 못했습니다.', 'error');
        return;
      }

      await ContentRepository.saveLessonsBatch(data);
      const reloaded = await ContentRepository.getAllLessons();
      setLessons(reloaded);
      showToast(`새로운 ${data.length}일치 태국어 학습이 추가되었습니다!`, 'success');
    } catch {
      showToast('네트워크 연결을 확인해주세요.', 'error');
    }
  };

  // Automatic 7-day inventory refill check when <= 7 uncompleted days remain
  useEffect(() => {
    if (isLoading || autoRefillCheckedRef.current || lessons.length === 0) return;
    autoRefillCheckedRef.current = true;

    const completedCount = progressList.filter((p) => p.isCompleted).length;
    const remaining = lessons.length - completedCount;

    if (remaining <= 7) {
      fetch('/api/health')
        .then((r) => {
          const ct = r.headers.get('content-type') || '';
          if (!r.ok || !ct.includes('application/json')) return null;
          return r.json();
        })
        .then((health) => {
          if (health?.hasGeminiKey) {
            handleExtendLessons(7);
          }
        })
        .catch(() => {});
    }
  }, [isLoading, lessons.length, progressList]);

  const handleSaveProgress = async (updated: LessonProgress) => {
    await LearningRepository.saveProgress(updated);
    setProgressMap((prev) => ({ ...prev, [updated.dayId]: updated }));

    const all = await LearningRepository.getAllProgress();
    setProgressList(all);

    // Update current month snapshot
    const now = new Date();
    const mKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const completedThisMonth = all.filter(
      (p) => p.isCompleted && p.completedAt && p.completedAt.startsWith(mKey)
    );
    const totalSec = all.reduce((sum, p) => sum + (p.studySeconds || 0), 0);
    await ReportRepository.saveSnapshot({
      id: mKey,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      completedDays: completedThisMonth.length,
      studyMinutes: Math.round(totalSec / 60),
      quizAverage:
        quizRecords.length > 0
          ? Math.round(quizRecords.reduce((a, q) => a + q.score, 0) / quizRecords.length)
          : 0,
      extraPracticeCount: extraPracticeList.length,
      generatedAt: now.toISOString(),
    });
  };

  const handleSaveExtraPractice = async (record: ExtraPracticeRecord) => {
    await LearningRepository.addExtraPractice(record);
    const all = await LearningRepository.getAllExtraPractice();
    setExtraPracticeList(all);
  };

  const handleSaveQuizRecord = async (record: QuizRecord) => {
    await QuizRepository.saveQuizRecord(record);
    const all = await QuizRepository.getAllQuizRecords();
    setQuizRecords(all);
  };

  const handleUpdateSettings = async (newSettings: UserSettings) => {
    await SettingsRepository.saveSettings(newSettings);
    setSettings(newSettings);
  };

  const handleStartLesson = (lesson: OneDayLesson) => {
    setActiveLesson(lesson);
    setCurrentTab('learningHub');
  };

  const handleReportError = (dayNum: number) => {
    setErrorDayNumber(dayNum);
    setIsErrorModalOpen(true);
  };

  const handleSubmitErrorReport = async (dayNum: number, reason: string, comment: string) => {
    const targetLesson = lessons.find((l) => l.day === dayNum);
    const reportId = `err_day_${dayNum}_${Date.now()}`;
    const baseReport: ContentErrorReport = {
      id: reportId,
      dayNumber: dayNum,
      lessonVersion: targetLesson?.version || 1,
      reason,
      comment,
      status: 'pending',
      reportedAt: new Date().toISOString(),
    };

    await ErrorReportRepository.saveReport(baseReport);

    if (!targetLesson) {
      showToast('오류 신고가 기록되었습니다.', 'info');
      return;
    }

    try {
      const res = await fetch('/api/gemini/review-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lesson: targetLesson,
          reason,
          comment,
          gender: settings.gender,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        showToast('오류 신고가 로컬에 저장되었습니다. AI 자동 검수는 서버 환경에서 실행됩니다.', 'info');
        return;
      }
      const data = await res.json();

      if (res.ok && data.approved && data.revisedLesson) {
        await ContentRepository.saveLesson(data.revisedLesson);
        const updatedLessons = await ContentRepository.getAllLessons();
        setLessons(updatedLessons);
        if (activeLesson?.id === data.revisedLesson.id) {
          setActiveLesson(data.revisedLesson);
        }
        await ErrorReportRepository.saveReport({
          ...baseReport,
          status: 'resolved',
          aiResolutionNote: data.changesSummary,
        });
        showToast(`AI 검수 완료: ${data.changesSummary}`, 'success');
      } else {
        showToast(data.message || data.error || '오류 신고가 저장되었으며 기존 검증 콘텐츠는 보호되었습니다.', 'info');
      }
    } catch {
      showToast('오류 신고가 저장되었습니다. 네트워크 연결 시 AI 검수를 진행할 수 있습니다.', 'info');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F7F3E9] flex items-center justify-center">
        <div className="text-center space-y-3 flex flex-col items-center">
          <PicoAvatar mood="walk" size="md" className="animate-bounce" />
          <p className="text-sm font-bold text-[#292923]">SAWASDEE PICO 로딩 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F3E9] text-[#292923] font-sans antialiased selection:bg-[#E8753D] selection:text-white">
      <OfflineBanner />
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {toast && (
        <div className="fixed top-20 left-4 right-4 z-50 flex justify-center pointer-events-none">
          <div
            role="status"
            className={`max-w-md w-full px-4 py-3 rounded-2xl shadow-lg text-xs font-extrabold text-white text-center pointer-events-auto ${
              toast.type === 'error'
                ? 'bg-red-600'
                : toast.type === 'success'
                ? 'bg-[#365B45]'
                : 'bg-[#292923]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      <main className="max-w-4xl mx-auto px-3 sm:px-4 py-5 sm:py-6">
        {currentTab === 'home' && (
          <HomeView
            lessons={lessons}
            progressMap={progressMap}
            gender={settings.gender}
            onStartLesson={handleStartLesson}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {currentTab === 'learningHub' && activeLesson && (
          <LearningHubView
            lesson={activeLesson}
            progress={progressMap[activeLesson.id] || null}
            gender={settings.gender}
            onSaveProgress={handleSaveProgress}
            onSaveExtraPractice={handleSaveExtraPractice}
            onBack={() => setCurrentTab('home')}
            onReportError={handleReportError}
            onNotify={showToast}
          />
        )}

        {currentTab === 'calendar' && (
          <CalendarView
            progressList={progressList}
            extraPracticeList={extraPracticeList}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {currentTab === 'quiz' && (
          <QuizView
            lessons={lessons}
            progressMap={progressMap}
            quizRecords={quizRecords}
            gender={settings.gender}
            onSaveQuizRecord={handleSaveQuizRecord}
            onGoHome={() => setCurrentTab('home')}
            onNotify={showToast}
          />
        )}

        {currentTab === 'report' && (
          <ReportView
            lessons={lessons}
            progressList={progressList}
            quizRecords={quizRecords}
            extraPracticeList={extraPracticeList}
            onNotify={showToast}
          />
        )}
      </main>

      <BottomNav currentTab={currentTab} setCurrentTab={setCurrentTab} />
      <PWAInstallPrompt />

      <SettingsView
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        lessons={lessons}
        progressList={progressList}
        onExtendLessons={handleExtendLessons}
        onNotify={showToast}
      />

      <ErrorModal
        isOpen={isErrorModalOpen}
        dayNumber={errorDayNumber}
        onClose={() => setIsErrorModalOpen(false)}
        onSubmitReport={handleSubmitErrorReport}
      />
    </div>
  );
}
