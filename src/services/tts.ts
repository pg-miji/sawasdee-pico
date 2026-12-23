import { SpeakerGender } from '../types';

export interface TtsPlaybackResult {
  ok: boolean;
  source: 'ai' | 'browser' | 'error';
  message?: string;
}

const audioMemoryCache = new Map<string, string>();
let currentAudioElement: HTMLAudioElement | null = null;

export function stopActiveAudio(): void {
  if (currentAudioElement) {
    currentAudioElement.pause();
    currentAudioElement.currentTime = 0;
    currentAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playDataUrl(dataUrl: string, playbackRate = 1.0): Promise<void> {
  return new Promise((resolve, reject) => {
    stopActiveAudio();
    const audio = new Audio(dataUrl);
    audio.playbackRate = playbackRate;
    if ('preservesPitch' in audio) {
      audio.preservesPitch = true;
    } else if ('webkitPreservesPitch' in audio) {
      (audio as unknown as { webkitPreservesPitch: boolean }).webkitPreservesPitch = true;
    }
    currentAudioElement = audio;
    audio.onended = () => {
      if (currentAudioElement === audio) currentAudioElement = null;
      resolve();
    };
    audio.onerror = () => {
      if (currentAudioElement === audio) currentAudioElement = null;
      reject(new Error('오디오 재생 중 오류가 발생했습니다.'));
    };
    audio.play().catch(reject);
  });
}

function getThaiBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('th')) ||
    null
  );
}

function playBrowserSpeech(text: string, slow: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }

    const trySpeak = () => {
      const thaiVoice = getThaiBrowserVoice();
      if (!thaiVoice) {
        resolve(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = thaiVoice;
      utterance.lang = 'th-TH';
      utterance.rate = slow ? 0.55 : 1.0;
      utterance.onend = () => resolve(true);
      utterance.onerror = () => resolve(false);
      window.speechSynthesis.speak(utterance);
    };

    const existingVoices = window.speechSynthesis.getVoices();
    if (existingVoices.length > 0) {
      trySpeak();
    } else {
      let handled = false;
      const timer = setTimeout(() => {
        if (!handled) {
          handled = true;
          trySpeak();
        }
      }, 350);
      window.speechSynthesis.onvoiceschanged = () => {
        if (!handled) {
          handled = true;
          clearTimeout(timer);
          trySpeak();
        }
      };
    }
  });
}

export async function playThaiAudio(
  text: string,
  gender: SpeakerGender,
  options: { slow?: boolean } = {}
): Promise<TtsPlaybackResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    return { ok: false, source: 'error', message: '재생할 태국어 텍스트가 없습니다.' };
  }

  const slow = Boolean(options.slow);
  const cacheKey = `${gender}:${slow ? 'slow' : 'normal'}:${cleanText}`;
  const cachedDataUrl = audioMemoryCache.get(cacheKey);

  if (cachedDataUrl) {
    try {
      await playDataUrl(cachedDataUrl, slow ? 0.65 : 1.0);
      return { ok: true, source: 'ai' };
    } catch {
      audioMemoryCache.delete(cacheKey);
    }
  }

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, gender, slow }),
    });

    if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
      const data = await res.json();
      if (data.audioBase64) {
        const mimeType = data.mimeType || 'audio/wav';
        const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
        audioMemoryCache.set(cacheKey, dataUrl);
        await playDataUrl(dataUrl, slow ? 0.65 : 1.0);
        return { ok: true, source: 'ai' };
      }
    }
  } catch {
    // Network or offline: attempt local Thai browser voice if installed
  }

  const browserWorked = await playBrowserSpeech(cleanText, slow);
  if (browserWorked) {
    return {
      ok: true,
      source: 'browser',
      message: '기기 내장 태국어 음성으로 재생했습니다.',
    };
  }

  return {
    ok: false,
    source: 'error',
    message: 'AI 음성을 불러오지 못했고 기기에 태국어 음성이 설치되어 있지 않습니다.',
  };
}
