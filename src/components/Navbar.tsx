import React from 'react';
import { Settings } from 'lucide-react';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenSettings: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentTab, setCurrentTab, onOpenSettings }) => {
  return (
    <header className="sticky top-0 z-40 bg-[#F7F3E9]/95 backdrop-blur-md border-b border-[#E9DFCD] px-4 py-3">
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
        {/* Text-only Wordmark */}
        <button
          type="button"
          onClick={() => setCurrentTab('home')}
          className="text-left group whitespace-nowrap shrink-0 min-h-[44px] flex flex-col justify-center"
        >
          <span className="font-black text-base sm:text-lg tracking-tight text-[#292923] block leading-tight">
            SAWASDEE PICO
          </span>
          <span className="text-[11px] text-[#E8753D] font-bold block tracking-wide">
            Learn Thai, Live Thai
          </span>
        </button>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#292923]/70">
          <button
            type="button"
            onClick={() => setCurrentTab('home')}
            className={`hover:text-[#365B45] transition-colors whitespace-nowrap py-1 ${
              currentTab === 'home' ? 'text-[#365B45] font-bold border-b-2 border-[#365B45]' : ''
            }`}
          >
            학습 홈
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('culture')}
            className={`hover:text-[#365B45] transition-colors whitespace-nowrap py-1 ${
              currentTab === 'culture' ? 'text-[#365B45] font-bold border-b-2 border-[#365B45]' : ''
            }`}
          >
            문화
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('calendar')}
            className={`hover:text-[#365B45] transition-colors whitespace-nowrap py-1 ${
              currentTab === 'calendar' ? 'text-[#365B45] font-bold border-b-2 border-[#365B45]' : ''
            }`}
          >
            캘린더
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('quiz')}
            className={`hover:text-[#365B45] transition-colors whitespace-nowrap py-1 ${
              currentTab === 'quiz' ? 'text-[#365B45] font-bold border-b-2 border-[#365B45]' : ''
            }`}
          >
            퀴즈
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('report')}
            className={`hover:text-[#365B45] transition-colors whitespace-nowrap py-1 ${
              currentTab === 'report' ? 'text-[#365B45] font-bold border-b-2 border-[#365B45]' : ''
            }`}
          >
            리포트
          </button>
        </nav>

        {/* Settings Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="설정"
            className={`px-3 py-2 min-h-[44px] rounded-xl transition-colors font-bold flex items-center gap-1.5 text-xs shadow-xs whitespace-nowrap ${
              currentTab === 'settings'
                ? 'bg-[#365B45] text-white'
                : 'bg-[#E9DFCD] text-[#292923] hover:bg-[#dcd1bd]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>설정</span>
          </button>
        </div>
      </div>
    </header>
  );
};
