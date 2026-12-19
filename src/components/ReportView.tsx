import React, { useMemo, useState } from 'react';
import {
  LessonProgress,
  QuizRecord,
  ExtraPracticeRecord,
  OneDayLesson,
} from '../types';
import { BarChart2, Download, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ReportViewProps {
  lessons: OneDayLesson[];
  progressList: LessonProgress[];
  quizRecords: QuizRecord[];
  extraPracticeList: ExtraPracticeRecord[];
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export const ReportView: React.FC<ReportViewProps> = ({
  lessons,
  progressList,
  quizRecords,
  extraPracticeList,
  onNotify,
}) => {
  const now = new Date();
  const [viewScope, setViewScope] = useState<'monthly' | 'annual'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(formatMonthKey(now));
  const [isExporting, setIsExporting] = useState(false);

  const selectedYear = Number(selectedMonth.split('-')[0]) || now.getFullYear();

  const stats = useMemo(() => {
    const matchesPeriod = (iso?: string) => {
      if (!iso) return false;
      const d = new Date(iso);
      if (viewScope === 'annual') {
        return d.getFullYear() === selectedYear;
      }
      return formatMonthKey(d) === selectedMonth;
    };

    const filteredCompleted = progressList.filter(
      (p) => p.isCompleted && matchesPeriod(p.completedAt || p.updatedAt)
    );
    const filteredQuizzes = quizRecords.filter((q) => matchesPeriod(q.completedAt));
    const filteredExtra = extraPracticeList.filter((e) => matchesPeriod(e.completedAt));

    const totalCompletedDays = filteredCompleted.length;
    const speakingCompletedCount = progressList.filter(
      (p) => p.speakingCompleted && matchesPeriod(p.updatedAt)
    ).length;
    const readingCompletedCount = progressList.filter(
      (p) => p.readingCompleted && matchesPeriod(p.updatedAt)
    ).length;
    const listeningCompletedCount = progressList.filter(
      (p) => p.listeningCompleted && matchesPeriod(p.updatedAt)
    ).length;

    const totalActiveSeconds = progressList
      .filter((p) => matchesPeriod(p.completedAt || p.updatedAt))
      .reduce((sum, p) => {
        if (typeof p.studySeconds === 'number' && p.studySeconds > 0) {
          return sum + p.studySeconds;
        }
        const areaFallback =
          (p.speakingCompleted ? 300 : 0) +
          (p.readingCompleted ? 300 : 0) +
          (p.listeningCompleted ? 300 : 0);
        return sum + areaFallback;
      }, 0);

    const totalStudyMinutes = Math.round(totalActiveSeconds / 60);
    const avgQuizScore =
      filteredQuizzes.length > 0
        ? Math.round(
            filteredQuizzes.reduce((acc, q) => acc + q.score, 0) / filteredQuizzes.length
          )
        : 0;

    // Previous month comparison
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, (m || 1) - 2, 1);
    const prevMonthKey = formatMonthKey(prevDate);
    const prevCompletedDays = progressList.filter(
      (p) => p.isCompleted && formatMonthKey(new Date(p.completedAt || p.updatedAt)) === prevMonthKey
    ).length;

    const latestCompletedDay = filteredCompleted[filteredCompleted.length - 1]?.dayNumber;
    const topTheme =
      lessons.find((l) => l.day === latestCompletedDay)?.theme ||
      lessons[0]?.theme ||
      '태국어 기초 생활 표현';

    return {
      totalCompletedDays,
      speakingCompletedCount,
      readingCompletedCount,
      listeningCompletedCount,
      totalStudyMinutes,
      totalQuizzes: filteredQuizzes.length,
      avgQuizScore,
      extraCount: filteredExtra.length,
      prevCompletedDays,
      topTheme,
    };
  }, [extraPracticeList, lessons, progressList, quizRecords, selectedMonth, selectedYear, viewScope]);

  const handleDownloadCard = async () => {
    setIsExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas를 초기화할 수 없습니다.');

      // Background gradient (#365B45 -> #244030)
      const grad = ctx.createLinearGradient(0, 0, 0, 1350);
      grad.addColorStop(0, '#365B45');
      grad.addColorStop(1, '#244030');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Warm Cream accent frame
      ctx.strokeStyle = 'rgba(247, 243, 233, 0.28)';
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, 984, 1254);

      // Header Tag & Title
      ctx.fillStyle = '#E8753D';
      ctx.fillRect(96, 108, 410, 52);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(
        viewScope === 'annual' ? `SAWASDEE PICO ${selectedYear} ANNUAL` : `SAWASDEE PICO ${selectedMonth}`,
        118,
        143
      );

      ctx.fillStyle = '#F7F3E9';
      ctx.font = '900 58px sans-serif';
      ctx.fillText(
        viewScope === 'annual' ? `${selectedYear}년 연간 학습 리포트` : `${selectedMonth} 월간 학습 리포트`,
        96,
        246
      );

      ctx.fillStyle = '#E9DFCD';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('Learn Thai, Live Thai.', 96, 298);

      // Stats panel
      ctx.fillStyle = 'rgba(247, 243, 233, 0.12)';
      ctx.fillRect(96, 420, 888, 600);

      const rows = [
        ['오늘의 학습 완료', `${stats.totalCompletedDays}일`],
        ['실제 누적 학습 시간', `${stats.totalStudyMinutes}분`],
        ['퀴즈 평균 점수', `${stats.avgQuizScore}점 (${stats.totalQuizzes}회)`],
        ['영역 완료 (회/독/듣)', `${stats.speakingCompletedCount} / ${stats.readingCompletedCount} / ${stats.listeningCompletedCount}`],
        ['추가 자율 학습', `${stats.extraCount}회`],
      ];

      rows.forEach(([label, val], idx) => {
        const yPos = 515 + idx * 105;
        ctx.fillStyle = '#E9DFCD';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText(label, 144, yPos);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 40px sans-serif';
        const metrics = ctx.measureText(val);
        ctx.fillText(val, 936 - metrics.width, yPos);

        if (idx < rows.length - 1) {
          ctx.strokeStyle = 'rgba(247, 243, 233, 0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(144, yPos + 34);
          ctx.lineTo(936, yPos + 34);
          ctx.stroke();
        }
      });

      // Theme highlight
      ctx.fillStyle = '#E8753D';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('최근 학습 주제', 96, 1110);
      ctx.fillStyle = '#F7F3E9';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(stats.topTheme.slice(0, 28), 96, 1160);

      // Footer
      ctx.fillStyle = 'rgba(233, 223, 205, 0.72)';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('#SAWASDEE_PICO  #매일15분태국어  #1년완성태국어', 96, 1254);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `sawasdee_pico_report_${viewScope === 'annual' ? selectedYear : selectedMonth}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      confetti({ particleCount: 55, spread: 55 });
      onNotify('1080×1350px 4:5 리포트 이미지가 저장되었습니다!', 'success');
    } catch {
      onNotify('리포트 이미지 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4 pb-28 max-w-full overflow-x-hidden">
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8753D]/10 flex items-center justify-center text-[#E8753D] shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#292923]">학습 리포트</h2>
              <p className="text-xs text-[#292923]/70 font-semibold">
                실제 학습 시간과 성취도를 카드로 저장하세요.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownloadCard}
            className="px-3.5 py-2.5 min-h-[40px] bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-colors shrink-0 disabled:opacity-60"
          >
            {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            PNG 이미지 저장 (1080×1350)
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <div className="grid grid-cols-2 gap-1.5 bg-[#F7F3E9] p-1 rounded-2xl border border-[#E9DFCD] flex-1">
            <button
              type="button"
              onClick={() => setViewScope('monthly')}
              className={`py-2 min-h-[40px] rounded-xl text-xs font-extrabold ${
                viewScope === 'monthly' ? 'bg-[#365B45] text-white' : 'text-[#292923]/75'
              }`}
            >
              월간 리포트
            </button>
            <button
              type="button"
              onClick={() => setViewScope('annual')}
              className={`py-2 min-h-[40px] rounded-xl text-xs font-extrabold ${
                viewScope === 'annual' ? 'bg-[#365B45] text-white' : 'text-[#292923]/75'
              }`}
            >
              {selectedYear}년 연간 리포트
            </button>
          </div>

          {viewScope === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 min-h-[42px] rounded-2xl border border-[#E9DFCD] bg-[#F7F3E9] text-xs font-extrabold text-[#292923]"
            />
          )}
        </div>
      </div>

      {/* Preview Card (Compact 4:5 ratio) */}
      <div className="flex justify-center">
        <div
          className="w-full max-w-[272px] bg-gradient-to-b from-[#365B45] to-[#244030] rounded-2xl p-5 text-white shadow-lg flex flex-col justify-between gap-5"
        >
          <div>
            <span className="text-[10px] bg-[#E8753D] text-white px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider inline-block">
              {viewScope === 'annual' ? `${selectedYear} ANNUAL` : selectedMonth}
            </span>
            <h3 className="text-lg font-extrabold mt-1.5 leading-tight">
              {viewScope === 'annual' ? '연간 학습 리포트' : '월간 학습 리포트'}
            </h3>
            <p className="text-[11px] text-white/80 font-bold">Learn Thai, Live Thai</p>
          </div>

          <div className="space-y-2 bg-white/10 p-3.5 rounded-xl border border-white/10">
            <div className="flex justify-between text-xs">
              <span className="text-white/80 font-bold">오늘의 학습 완료</span>
              <span className="font-extrabold">{stats.totalCompletedDays}일</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-white/80 font-bold">실제 학습 시간</span>
              <span className="font-extrabold">{stats.totalStudyMinutes}분</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-white/80 font-bold">퀴즈 평균 점수</span>
              <span className="font-extrabold">{stats.avgQuizScore}점</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-white/80 font-bold">추가 자율 학습</span>
              <span className="font-extrabold">{stats.extraCount}회</span>
            </div>
          </div>

          <div className="text-center text-[10px] text-white/65 font-bold">
            #SAWASDEE_PICO #태국어스터디 #1년완성태국어
          </div>
        </div>
      </div>

      {/* Stat Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-[#E9DFCD] shadow-xs">
          <span className="text-[11px] text-[#292923]/70 block font-extrabold">완료일 수</span>
          <span className="text-xl font-black text-[#365B45] mt-0.5 block">{stats.totalCompletedDays}일</span>
          {viewScope === 'monthly' && (
            <span className="text-[11px] font-bold text-[#292923]/60 block mt-0.5">
              전월 대비 {stats.totalCompletedDays - stats.prevCompletedDays >= 0 ? '+' : ''}
              {stats.totalCompletedDays - stats.prevCompletedDays}일
            </span>
          )}
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-[#E9DFCD] shadow-xs">
          <span className="text-[11px] text-[#292923]/70 block font-extrabold">실제 학습 시간</span>
          <span className="text-xl font-black text-[#E8753D] mt-0.5 block">{stats.totalStudyMinutes}분</span>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-[#E9DFCD] shadow-xs">
          <span className="text-[11px] text-[#292923]/70 block font-extrabold">퀴즈 참여 횟수</span>
          <span className="text-xl font-black text-[#365B45] mt-0.5 block">{stats.totalQuizzes}회</span>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-[#E9DFCD] shadow-xs">
          <span className="text-[11px] text-[#292923]/70 block font-extrabold">영역 완료 (회/독/듣)</span>
          <span className="text-sm font-black text-[#292923] mt-1.5 block">
            {stats.speakingCompletedCount} / {stats.readingCompletedCount} / {stats.listeningCompletedCount}
          </span>
        </div>
      </div>
    </div>
  );
};
