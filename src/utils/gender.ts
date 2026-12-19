import { SpeakerGender, SpeakingContent } from '../types';

export interface GenderAdaptedSpeaking {
  phrase: string;
  phonetic: string;
  koreanPronunciation: string;
  particleLabel: string;
  pronounLabel: string;
}

export function adaptThaiGenderText(text: string, gender: SpeakerGender): string {
  if (!text) return '';

  // Handle dual-gender slash strings like "สวัสดีครับ / สวัสดีค่ะ"
  if (text.includes(' / ')) {
    const parts = text.split(' / ').map((p) => p.trim());
    if (parts.length === 2) {
      const malePart = parts.find((p) => p.includes('ครับ') || p.includes('ผม'));
      const femalePart = parts.find((p) => p.includes('ค่ะ') || p.includes('คะ') || p.includes('ฉัน'));
      if (gender === 'male' && malePart) return malePart;
      if (gender === 'female' && femalePart) return femalePart;
    }
  }

  let adapted = text;
  if (gender === 'female') {
    adapted = adapted
      .replace(/ครับ/g, 'ค่ะ')
      .replace(/ผม/g, 'ฉัน');
  } else {
    adapted = adapted
      .replace(/ค่ะ/g, 'ครับ')
      .replace(/คะ/g, 'ครับ')
      .replace(/ฉัน/g, 'ผม');
  }
  return adapted;
}

export function adaptPhoneticGenderText(text: string, gender: SpeakerGender): string {
  if (!text) return '';
  if (text.includes(' / ')) {
    const parts = text.split(' / ').map((p) => p.trim());
    if (parts.length === 2) {
      const malePart = parts.find((p) => /\b(khrap|phom)\b/i.test(p));
      const femalePart = parts.find((p) => /\b(kha|chan)\b/i.test(p));
      if (gender === 'male' && malePart) return malePart;
      if (gender === 'female' && femalePart) return femalePart;
    }
  }

  if (gender === 'female') {
    return text.replace(/\bkhrap\b/gi, 'kha').replace(/\bphom\b/gi, 'chan');
  }
  return text.replace(/\bkha\b/gi, 'khrap').replace(/\bchan\b/gi, 'phom');
}

export function adaptKoreanPronunciationGenderText(text: string, gender: SpeakerGender): string {
  if (!text) return '';
  if (text.includes(' / ')) {
    const parts = text.split(' / ').map((p) => p.trim());
    if (parts.length === 2) {
      const malePart = parts.find((p) => p.includes('크랍') || p.includes('폼'));
      const femalePart = parts.find((p) => p.includes('카') || p.includes('찬'));
      if (gender === 'male' && malePart) return malePart;
      if (gender === 'female' && femalePart) return femalePart;
    }
  }

  if (gender === 'female') {
    return text.replace(/크랍/g, '카').replace(/폼/g, '찬');
  }
  return text.replace(/카/g, '크랍').replace(/찬/g, '폼');
}

export function getSpeakingForGender(
  speaking: SpeakingContent,
  gender: SpeakerGender
): GenderAdaptedSpeaking {
  if (gender === 'male') {
    return {
      phrase: speaking.malePhrase || adaptThaiGenderText(speaking.targetPhrase, 'male'),
      phonetic: speaking.malePhonetic || adaptPhoneticGenderText(speaking.phonetic, 'male'),
      koreanPronunciation:
        speaking.maleKoreanPronunciation ||
        adaptKoreanPronunciationGenderText(speaking.koreanPronunciation || speaking.phonetic, 'male'),
      particleLabel: '남성 화자 종결어미 (ครับ 크랍)',
      pronounLabel: '나 = ผม (폼)',
    };
  }

  return {
    phrase: speaking.femalePhrase || adaptThaiGenderText(speaking.targetPhrase, 'female'),
    phonetic: speaking.femalePhonetic || adaptPhoneticGenderText(speaking.phonetic, 'female'),
    koreanPronunciation:
      speaking.femaleKoreanPronunciation ||
      adaptKoreanPronunciationGenderText(speaking.koreanPronunciation || speaking.phonetic, 'female'),
    particleLabel: '여성 화자 종결어미 (ค่ะ/คะ 카)',
    pronounLabel: '나 = ฉัน (찬)',
  };
}
