import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '알 수 없는 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('SAWASDEE PICO Runtime Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F3E9] text-[#292923] flex items-center justify-center p-6 font-sans">
          <div className="max-w-sm w-full bg-white rounded-3xl p-6 border border-[#E9DFCD] shadow-md text-center space-y-4">
            <h1 className="text-lg font-black text-[#365B45]">
              화면을 불러오는 중 문제가 발생했어요
            </h1>
            <p className="text-xs font-bold text-[#292923]/75 break-keep leading-relaxed">
              일시적인 오류일 수 있습니다. 새로고침해서 다시 시도해주세요.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-[#E8753D] hover:bg-[#d4662f] text-white text-sm font-extrabold rounded-2xl shadow-xs"
            >
              새로고침
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
