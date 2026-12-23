import React from 'react';
import { Home, Compass, Calendar, Award, BarChart2 } from 'lucide-react';

interface BottomNavProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, setCurrentTab }) => {
  const tabs = [
    { id: 'home', label: '학습 홈', icon: Home },
    { id: 'culture', label: '문화', icon: Compass },
    { id: 'calendar', label: '캘린더', icon: Calendar },
    { id: 'quiz', label: '퀴즈', icon: Award },
    { id: 'report', label: '리포트', icon: BarChart2 },
  ];

  return (
    <nav
      aria-label="모바일 하단 내비게이션"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F7F3E9]/95 backdrop-blur-md border-t border-[#E9DFCD] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 shadow-lg"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = currentTab === tab.id || (currentTab === 'learningHub' && tab.id === 'home');
        return (
          <button
            type="button"
            key={tab.id}
            onClick={() => setCurrentTab(tab.id)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1.5 px-0.5 rounded-2xl transition-all ${
              isActive
                ? 'bg-[#365B45] text-white font-bold shadow-xs'
                : 'text-[#292923]/75 hover:text-[#292923]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="text-[10px] leading-tight whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
