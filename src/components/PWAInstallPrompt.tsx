import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

export const PWAInstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (isStandalone) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!deferredPrompt && !isIOS) return null;

  return (
    <>
      <div className="fixed bottom-20 left-4 right-4 z-30 md:left-auto md:right-4 md:w-80 bg-[#365B45] text-white p-4 rounded-2xl shadow-xl flex items-center justify-between gap-3 border border-white/20">
        <div>
          <h4 className="text-xs font-extrabold">SAWASDEE PICO 앱 설치</h4>
          <p className="text-[11px] text-white/90 font-bold">홈 화면에 추가하고 언제든 빠르게 학습하세요!</p>
        </div>
        <button
          onClick={handleInstall}
          className="px-3.5 py-2 bg-[#E8753D] hover:bg-[#d4662f] text-white text-xs font-extrabold rounded-xl shadow-sm shrink-0 flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> 설치
        </button>
      </div>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E9DFCD] pb-3">
              <h3 className="text-base font-extrabold text-[#292923]">iPhone에 앱 설치하기</h3>
              <button onClick={() => setShowIOSGuide(false)}>
                <X className="w-5 h-5 text-[#292923]" />
              </button>
            </div>
            <p className="text-xs text-[#292923]/90 leading-relaxed font-bold">
              1. 사파리(Safari) 하단의 <strong>공유</strong> 버튼(📤)을 누르세요.<br />
              2. 메뉴에서 <strong>'홈 화면에 추가'</strong>를 선택하세요.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-3 bg-[#365B45] text-white text-xs font-extrabold rounded-2xl"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </>
  );
};
