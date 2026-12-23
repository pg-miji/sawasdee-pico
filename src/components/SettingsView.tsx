import React, { useState, useEffect } from 'react';
import {
  UserSettings,
  BackupData,
  OneDayLesson,
  LessonProgress,
  SpeakerGender,
} from '../types';
import { BackupRepository, SettingsRepository } from '../services/db';
import {
  Settings,
  Download,
  Upload,
  ShieldCheck,
  RefreshCw,
  ArrowLeft,
  UserCheck,
  Calendar,
  Sparkles,
  Loader2,
} from 'lucide-react';

interface SettingsViewProps {
  onBack: () => void;
  settings: UserSettings;
  onUpdateSettings: (newSettings: UserSettings) => void;
  lessons: OneDayLesson[];
  cultureCount: number;
  remainingCulture: number;
  progressList: LessonProgress[];
  onExtendLessons: (count?: number) => Promise<void>;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  settings,
  onUpdateSettings,
  lessons,
  cultureCount,
  remainingCulture,
  progressList,
  onExtendLessons,
  onNotify,
}) => {
  const [backups, setBackups] = useState<BackupData[]>([]);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isExtending, setIsExtending] = useState(false);
  const [startDateDraft, setStartDateDraft] = useState(settings.startDate);

  // Restore preview state
  const [pendingRestoreData, setPendingRestoreData] = useState<BackupData | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    setStartDateDraft(settings.startDate);
    setPendingRestoreData(null);
    loadBackups();
  }, [settings.startDate]);

  const loadBackups = async () => {
    try {
      const list = await BackupRepository.getAllBackups();
      setBackups(list);
    } catch (e) {
      console.error(e);
    }
  };

  const handleGenderChange = async (gender: SpeakerGender) => {
    const updated: UserSettings = { ...settings, gender };
    await onUpdateSettings(updated);
    onNotify(
      gender === 'male'
        ? '남성 화자 기준으로 학습 표현과 음성이 변경되었습니다.'
        : '여성 화자 기준으로 학습 표현과 음성이 변경되었습니다.',
      'success'
    );
  };

  const handleSaveStartDate = async () => {
    if (!startDateDraft) return;
    const updated: UserSettings = { ...settings, startDate: startDateDraft };
    await onUpdateSettings(updated);
    onNotify(`학습 시작일이 ${startDateDraft}로 저장되었습니다.`, 'success');
  };

  const handleManualBackup = async () => {
    setIsBackingUp(true);
    try {
      await BackupRepository.createInternalBackup();
      const updatedSettings = await SettingsRepository.getSettings();
      onUpdateSettings(updatedSettings);
      await loadBackups();
      onNotify('내부 스냅샷 백업이 안전하게 생성되었습니다.', 'success');
    } catch {
      onNotify('내부 백업 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleExportJSON = async () => {
    try {
      const payload = await BackupRepository.buildExportPayload();
      const jsonBlob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(jsonBlob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = url;
      downloadAnchor.download = `sawasdee_pico_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);

      const updated: UserSettings = {
        ...settings,
        lastExternalBackupDate: new Date().toISOString(),
      };
      await SettingsRepository.saveSettings(updated);
      onUpdateSettings(updated);
      onNotify('JSON 백업 파일이 다운로드되었습니다.', 'success');
    } catch {
      onNotify('JSON 백업 내보내기 중 오류가 발생했습니다.', 'error');
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileReader = new FileReader();
    fileReader.readAsText(file, 'UTF-8');
    fileReader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result || '{}'));
        if (!BackupRepository.validateBackupData(parsed)) {
          throw new Error('올바른 SAWASDEE PICO 백업 파일이 아닙니다.');
        }
        setPendingRestoreData(parsed);
      } catch (err: any) {
        onNotify(err?.message || '백업 파일을 읽을 수 없습니다.', 'error');
      }
    };
    e.target.value = '';
  };

  const handleConfirmRestore = async (mode: 'merge' | 'replace') => {
    if (!pendingRestoreData) return;
    setIsRestoring(true);
    try {
      await BackupRepository.restoreFromBackupData(pendingRestoreData, mode);
      onNotify('데이터가 복원되었습니다. 화면을 새로고침합니다.', 'success');
      window.setTimeout(() => window.location.reload(), 800);
    } catch (err: any) {
      onNotify(err?.message || '데이터 복원에 실패했습니다.', 'error');
      setIsRestoring(false);
    }
  };

  const handleExtendCurriculum = async () => {
    setIsExtending(true);
    try {
      await onExtendLessons(7);
    } finally {
      setIsExtending(false);
    }
  };

  const completedCount = progressList.filter((p) => p.isCompleted).length;
  const remainingUncompleted = Math.max(0, lessons.length - completedCount);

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
          <span>돌아가기</span>
        </button>
      </div>

      {/* Page Header */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-[#365B45]/10 flex items-center justify-center text-[#365B45] shrink-0">
          <Settings className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#292923]">학습 설정 및 데이터 보호</h2>
          <p className="text-xs text-[#292923]/70 font-bold">
            화자 성별, 시작일, 콘텐츠 관리 및 백업을 설정하세요
          </p>
        </div>
      </div>

      {/* 1. Speaker Gender Setting */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-[#365B45] font-extrabold text-sm">
          <UserCheck className="w-4 h-4 shrink-0" />
          <span>화자 성별 설정</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleGenderChange('female')}
            className={`p-3.5 min-h-[48px] rounded-2xl border-2 text-center transition-all ${
              settings.gender !== 'male'
                ? 'bg-[#365B45] border-[#365B45] text-white shadow-xs'
                : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
            }`}
          >
            <span className="text-sm font-black block">여성</span>
          </button>

          <button
            type="button"
            onClick={() => handleGenderChange('male')}
            className={`p-3.5 min-h-[48px] rounded-2xl border-2 text-center transition-all ${
              settings.gender === 'male'
                ? 'bg-[#365B45] border-[#365B45] text-white shadow-xs'
                : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
            }`}
          >
            <span className="text-sm font-black block">남성</span>
          </button>
        </div>
      </section>

      {/* 2. Study Start Date */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-[#292923] font-extrabold text-sm">
          <Calendar className="w-4 h-4 text-[#E8753D] shrink-0" />
          <span>학습 시작일 관리</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="date"
            value={startDateDraft}
            onChange={(e) => setStartDateDraft(e.target.value)}
            className="w-full sm:flex-1 min-w-0 px-3 py-2.5 min-h-[44px] rounded-xl border border-[#E9DFCD] bg-[#F7F3E9]/60 text-xs font-bold text-[#292923]"
          />
          <button
            type="button"
            onClick={handleSaveStartDate}
            className="px-5 py-2.5 min-h-[44px] bg-[#365B45] hover:bg-[#2d4d3b] text-white text-xs font-extrabold rounded-xl shrink-0"
          >
            저장
          </button>
        </div>
      </section>

      {/* 3. Curriculum & Culture Inventory & 7-Day Refill */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="space-y-1.5">
          <span className="text-sm font-extrabold text-[#292923] block">학습 콘텐츠 보유 현황</span>
          <div className="text-xs font-bold text-[#292923]/80 bg-[#F7F3E9]/70 p-3 rounded-2xl border border-[#E9DFCD] space-y-1">
            <p className="flex items-center justify-between">
              <span>학습 · 오늘의 문장</span>
              <span className="text-[#365B45] font-black">총 {lessons.length}일치 (잔여 {remainingUncompleted}일)</span>
            </p>
            <p className="flex items-center justify-between">
              <span>오늘의 문화</span>
              <span className="text-[#365B45] font-black">총 {cultureCount}일치 (잔여 {remainingCulture}일)</span>
            </p>
          </div>
        </div>
        <p className="text-xs text-[#292923]/75 font-semibold leading-relaxed">
          학습(오늘의 문장 포함) 또는 오늘의 문화가 7일치 이하로 남으면 함께 체크해 새 7일치를 보충합니다.
        </p>
        <button
          type="button"
          disabled={isExtending}
          onClick={handleExtendCurriculum}
          className="w-full py-3 px-4 min-h-[46px] bg-[#F7F3E9] border border-[#E8753D] text-[#E8753D] hover:bg-[#E8753D] hover:text-white text-xs font-extrabold rounded-2xl transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {isExtending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {isExtending ? '콘텐츠 확인 및 생성 중...' : '다음 7일치 콘텐츠 만들기 (문장·문화 포함)'}
        </button>
      </section>

      {/* 4. Backup & Safe Restore */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-[#365B45] font-extrabold text-sm">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>자동 백업 및 JSON 복원</span>
        </div>
        <div className="text-[11px] text-[#292923]/75 space-y-1 font-bold bg-[#F7F3E9]/70 p-3.5 rounded-2xl border border-[#E9DFCD]">
          <p>마지막 내부 자동 백업: {settings.lastBackupDate ? new Date(settings.lastBackupDate).toLocaleString() : '없음'}</p>
          <p>마지막 외부 JSON 백업: {settings.lastExternalBackupDate ? new Date(settings.lastExternalBackupDate).toLocaleString() : '아직 내보내지 않음'}</p>
          <p>보관 중인 내부 백업 스냅샷: {backups.length}개 (최대 3개 유지)</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleManualBackup}
            disabled={isBackingUp}
            className="py-3 px-4 min-h-[46px] bg-[#365B45] hover:bg-[#2d4d3b] text-white text-xs font-extrabold rounded-2xl shadow-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <RefreshCw className="w-4 h-4" />
            {isBackingUp ? '생성 중...' : '내부 백업'}
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="py-3 px-4 min-h-[46px] bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-2xl shadow-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4" />
            JSON 백업
          </button>
        </div>

        <div className="pt-1">
          <label className="w-full py-3 px-4 min-h-[46px] rounded-2xl border border-dashed border-[#365B45]/40 bg-[#F7F3E9]/50 text-[#292923] hover:border-[#E8753D] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-4 h-4 text-[#E8753D]" />
            <span>JSON 백업 파일로 복원하기</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              className="sr-only"
            />
          </label>
        </div>

        {pendingRestoreData && (
          <div className="p-4 bg-[#F7F3E9] rounded-2xl border-2 border-[#E8753D] space-y-3 text-left">
            <p className="text-xs font-black text-[#E8753D]">백업 파일 검증 완료 — 복원 방식을 선택하세요</p>
            <div className="text-[11px] font-bold text-[#292923]/80 space-y-0.5">
              <p>백업 일시: {new Date(pendingRestoreData.exported_at).toLocaleString()}</p>
              <p>학습 진도: {pendingRestoreData.progressRecords.length}개 · 퀴즈: {(pendingRestoreData.quizRecords || []).length}개</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => handleConfirmRestore('merge')}
                className="py-2.5 px-3 min-h-[42px] bg-[#365B45] text-white text-xs font-extrabold rounded-xl"
              >
                기존 기록과 병합 (권장)
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => handleConfirmRestore('replace')}
                className="py-2.5 px-3 min-h-[42px] bg-[#292923] text-white text-xs font-extrabold rounded-xl"
              >
                백업 내용으로 교체
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
