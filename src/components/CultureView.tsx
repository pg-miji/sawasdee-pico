import React, { useEffect, useState } from 'react';
import { CultureCard, SpeakerGender, UserSettings } from '../types';
import {
  Compass,
  Volume2,
  Snail,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Sparkles,
  Lightbulb,
} from 'lucide-react';
import { playThaiAudio, stopActiveAudio } from '../services/tts';

interface CultureViewProps {
  cards: CultureCard[];
  settings: UserSettings;
  gender: SpeakerGender;
  onExtendCards: (count?: number) => Promise<void>;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

const BOOKMARKS_KEY = 'sawasdee_culture_bookmarks';

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function getTodayCultureDay(startDateStr: string): number {
  const start = parseLocalDate(startDateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diffDays);
}

export const CultureView: React.FC<CultureViewProps> = ({
  cards,
  settings,
  gender,
  onExtendCards,
  onNotify,
}) => {
  const rawTodayDay = getTodayCultureDay(settings.startDate);
  const hasReachedEnd = cards.length > 0 && rawTodayDay > cards.length;
  const defaultIndex = cards.length > 0 ? Math.min(rawTodayDay - 1, cards.length - 1) : 0;

  const [selectedIndex, setSelectedIndex] = useState<number>(defaultIndex);
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false);
  const [playingKey, setPlayingKey] = useState<'normal' | 'slow' | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    return () => stopActiveAudio();
  }, []);

  useEffect(() => {
    setSelectedIndex((prev) => Math.min(prev, Math.max(0, cards.length - 1)));
  }, [cards.length]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      onNotify(
        prev.includes(id) ? '저장 목록에서 뺐어요.' : '저장한 문화 이야기에 추가했어요.',
        'info'
      );
      return next;
    });
  };

  const activeCard = cards[selectedIndex];
  const isTodayCard = activeCard ? activeCard.day === Math.min(rawTodayDay, cards.length) : false;

  const displayPhrase = activeCard
    ? gender === 'male'
      ? activeCard.malePhrase || activeCard.thaiPhrase
      : activeCard.femalePhrase || activeCard.thaiPhrase
    : '';

  const displayPronunciation = activeCard
    ? gender === 'male'
      ? activeCard.maleKoreanPronunciation || activeCard.koreanPronunciation
      : activeCard.femaleKoreanPronunciation || activeCard.koreanPronunciation
    : '';

  const handleSpeak = async (slow: boolean) => {
    if (!displayPhrase) return;
    setPlayingKey(slow ? 'slow' : 'normal');
    const result = await playThaiAudio(displayPhrase, gender, { slow });
    setPlayingKey(null);
    if (!result.ok && result.message) {
      onNotify(result.message, 'error');
    }
  };

  const handleGenerateMore = async () => {
    setIsGenerating(true);
    try {
      await onExtendCards(7);
    } finally {
      setIsGenerating(false);
    }
  };

  const bookmarkedCards = cards.filter((c) => bookmarkedIds.includes(c.id));

  return (
    <div className="space-y-4 pb-28 max-w-full overflow-x-hidden">
      {/* Header Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8753D]/10 flex items-center justify-center text-[#E8753D] shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#292923]">오늘의 태국 한 조각</h2>
            <p className="text-xs text-[#292923]/70 font-bold">
              매일 자정 새 이야기 · 현재 {cards.length}일치 보유
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowBookmarksOnly((v) => !v)}
          className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-extrabold border shrink-0 flex items-center gap-1 ${
            showBookmarksOnly
              ? 'bg-[#365B45] border-[#365B45] text-white'
              : 'bg-[#F7F3E9] border-[#E9DFCD] text-[#292923]'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>{bookmarkedCards.length}</span>
        </button>
      </div>

      {/* Saved Bookmarks View */}
      {showBookmarksOnly ? (
        <div className="space-y-3">
          {bookmarkedCards.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-[#E9DFCD] text-center space-y-2">
              <p className="text-sm font-extrabold text-[#292923]">아직 저장한 이야기가 없어요</p>
              <p className="text-xs font-medium text-[#292923]/65">
                마음에 드는 문화 카드의 북마크를 눌러 모아보세요.
              </p>
            </div>
          ) : (
            bookmarkedCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  const idx = cards.findIndex((c) => c.id === card.id);
                  if (idx !== -1) {
                    setSelectedIndex(idx);
                    setShowBookmarksOnly(false);
                  }
                }}
                className="w-full bg-white rounded-2xl p-4 border border-[#E9DFCD] hover:border-[#E8753D] text-left space-y-1 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-[#E8753D]">
                    Day {card.day} · {card.category}
                  </span>
                  <Bookmark className="w-3.5 h-3.5 fill-[#E8753D] text-[#E8753D]" />
                </div>
                <p className="text-sm font-black text-[#292923]">{card.title}</p>
                <p className="text-xs text-[#292923]/70 font-medium line-clamp-1">{card.summary}</p>
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          {hasReachedEnd && (
            <div className="bg-[#E9DFCD]/70 border border-[#E9DFCD] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-black text-[#365B45]">
                  준비된 {cards.length}일치 이야기를 모두 열람했어요!
                </p>
                <p className="text-[11px] font-semibold text-[#292923]/75">
                  서버 환경(AI Studio)에서는 아래 버튼으로 새 7일치 이야기를 계속 추가할 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerateMore}
                className="px-4 py-2.5 min-h-[42px] bg-[#E8753D] text-white text-xs font-extrabold rounded-xl shrink-0 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>새 7일치 추가</span>
              </button>
            </div>
          )}

          {/* Day Navigation Row */}
          {activeCard && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-2 min-h-[42px] rounded-xl bg-white border border-[#E9DFCD] text-xs font-extrabold text-[#292923] flex items-center gap-1 disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" /> 이전
              </button>
              <button
                type="button"
                onClick={() => setSelectedIndex(defaultIndex)}
                className="px-3.5 py-2 min-h-[42px] rounded-xl bg-[#F7F3E9] border border-[#E9DFCD] text-xs font-black text-[#365B45]"
              >
                Day {activeCard.day}{isTodayCard ? ' · 오늘' : ''}
              </button>
              <button
                type="button"
                disabled={selectedIndex >= cards.length - 1}
                onClick={() => setSelectedIndex((i) => Math.min(cards.length - 1, i + 1))}
                className="px-3 py-2 min-h-[42px] rounded-xl bg-white border border-[#E9DFCD] text-xs font-extrabold text-[#292923] flex items-center gap-1 disabled:opacity-35"
              >
                다음 <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Main Culture Card */}
          {activeCard && (
            <article className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E9DFCD] shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <span className="text-xs font-extrabold text-[#E8753D] block">
                    {activeCard.category}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-[#292923] leading-snug break-keep">
                    {activeCard.title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label={bookmarkedIds.includes(activeCard.id) ? '저장 해제' : '저장하기'}
                  onClick={() => toggleBookmark(activeCard.id)}
                  className="p-2.5 rounded-xl bg-[#F7F3E9] text-[#292923] hover:bg-[#E9DFCD] shrink-0"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      bookmarkedIds.includes(activeCard.id)
                        ? 'fill-[#E8753D] text-[#E8753D]'
                        : ''
                    }`}
                  />
                </button>
              </div>

              <p className="text-sm font-extrabold text-[#365B45] leading-relaxed break-keep">
                {activeCard.summary}
              </p>

              <p className="text-sm font-medium text-[#292923]/85 leading-relaxed break-keep">
                {activeCard.story}
              </p>

              <div className="bg-[#F7F3E9] rounded-2xl p-4 border border-[#E9DFCD] flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-[#E8753D] shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-[#292923]/85 leading-relaxed break-keep">
                  {activeCard.tip}
                </p>
              </div>

              {/* Related Thai Phrase Box */}
              <div className="bg-[#365B45]/5 rounded-2xl p-4 sm:p-5 border border-[#365B45]/20 text-center space-y-2.5">
                <span className="text-[11px] font-extrabold text-[#365B45] block">
                  이 상황에 딱 맞는 한 마디
                </span>
                <p
                  style={{ fontFamily: "'Noto Sans Thai', sans-serif" }}
                  className="text-2xl font-bold text-[#365B45] break-words"
                >
                  {displayPhrase}
                </p>
                <p className="text-sm font-black text-[#292923]">[{displayPronunciation}]</p>
                <p className="text-xs font-extrabold text-[#E8753D]">{activeCard.meaning}</p>
                <div className="flex flex-wrap justify-center gap-2 pt-1.5">
                  <button
                    type="button"
                    disabled={playingKey !== null}
                    onClick={() => handleSpeak(false)}
                    className="px-4 py-2 min-h-[42px] bg-[#365B45] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {playingKey === 'normal' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    듣기
                  </button>
                  <button
                    type="button"
                    disabled={playingKey !== null}
                    onClick={() => handleSpeak(true)}
                    className="px-4 py-2 min-h-[42px] bg-white border border-[#E9DFCD] text-[#292923] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {playingKey === 'slow' ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#E8753D]" />
                    ) : (
                      <Snail className="w-4 h-4 text-[#E8753D]" />
                    )}
                    천천히
                  </button>
                </div>
              </div>
            </article>
          )}

          {/* Extend More Culture Stories Action */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E9DFCD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-[#292923]">
                새로운 태국 문화 이야기 더 채우기
              </p>
              <p className="text-[11px] font-semibold text-[#292923]/65">
                AI 서버 연결 시 다음 7일치 새로운 이야기가 자동으로 이어서 생성됩니다.
              </p>
            </div>
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateMore}
              className="px-4 py-2.5 min-h-[44px] bg-[#F7F3E9] border border-[#E8753D] text-[#E8753D] hover:bg-[#E8753D] hover:text-white text-xs font-extrabold rounded-2xl transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isGenerating ? '생성 중...' : '7일치 더 만들기'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
