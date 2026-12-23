import { LetterGuideItem } from '../types';

const THAI_LETTER_SPEAK_MAP: Record<string, string> = {
  // Consonants (traditional Thai reading matching lg.name)
  'ก': 'กอ ไก่',
  'ข': 'ขอ ไข่',
  'ค': 'คอ ควาย',
  'ง': 'งอ งู',
  'จ': 'จอ จาน',
  'ฉ': 'ฉอ ฉิ่ง',
  'ช': 'ชอ ช้าง',
  'ด': 'ดอ เด็ก',
  'ต': 'ตอ เต่า',
  'ถ': 'ถอ ถุง',
  'ท': 'ทอ ทหาร',
  'น': 'นอ หนู',
  'บ': 'บอ ใบไม้',
  'ป': 'ปอ ปลา',
  'ผ': 'ผอ ผึ้ง',
  'ฝ': 'ฝอ ฝา',
  'พ': 'พอ พาน',
  'ฟ': 'ฟอ ฟัน',
  'ม': 'มอ ม้า',
  'ย': 'ยอ ยักษ์',
  'ร': 'รอ เรือ',
  'ล': 'ลอ ลิง',
  'ว': 'วอ แหวน',
  'ศ': 'ศอ ศาลา',
  'ส': 'สอ เสือ',
  'ห': 'หอ หีบ',
  'อ': 'ออ อ่าง',
  'ฮ': 'ฮอ นกฮูก',
  'ม่': 'ม่อ',

  // Thai Numerals
  '๐': 'ศูนย์',
  '๑': 'หนึ่ง',
  '๒': 'สอง',
  '๓': 'สาม',
  '๔': 'สี่',
  '๕': 'ห้า',
  '๖': 'หก',
  '๗': 'เจ็ด',
  '๘': 'แปด',
  '๙': 'เก้า',

  // Vowels (name + pure vowel sound on neutral consonant อ)
  'ะ': 'สระ อะ, อะ',
  'ั': 'สระ อะ, อะ',
  'า': 'สระ อา, อา',
  'ิ': 'สระ อิ, อิ',
  'ี': 'สระ อี, อี',
  'ึ': 'สระ อึ, อึ',
  'ื': 'สระ อือ, อือ',
  'ุ': 'สระ อุ, อุ',
  'ู': 'สระ อู, อู',
  'เ': 'สระ เอ, เอ',
  'แ': 'สระ แอ, แอ',
  'โ': 'สระ โอ, โอ',
  'ไ': 'สระ ไอ, ไอ',
  'ใ': 'สระ ใอ, ใอ',
  'ำ': 'สระ อำ, อำ',
  'เ-า': 'สระ เอา, เอา',
  'เ-ีย': 'สระ เอีย, เอีย',
  'เ-ือ': 'สระ เอือ, เอือ',
  'เ-อ': 'สระ เออ, เออ',
  'เ-ิ': 'สระ เออ, เออ',
  'เ-ย': 'สระ เอย, เอย',

  // Tone marks & special marks
  '่': 'ไม้เอก, ก่า',
  '้': 'ไม้โท, ก้า',
  '๊': 'ไม้ตรี, ก๊า',
  '๋': 'ไม้จัตวา, ก๋า',
  '็': 'ไม้ไต่คู้',
  'ๆ': 'ช้า ช้า',
  '์': 'การันต์',
};

export function getLetterSpeakText(item: LetterGuideItem): string {
  const key = item.char.trim();
  if (THAI_LETTER_SPEAK_MAP[key]) {
    return THAI_LETTER_SPEAK_MAP[key];
  }

  // Fallback for combined vowels formatted like "เ-า" or bare Thai letters
  const stripped = key.replace(/-/g, 'อ');
  if (item.category === '모음') {
    return `สระ ${stripped}, ${stripped}`;
  }
  if (item.category === '자음') {
    return `${stripped}อ`;
  }
  return stripped;
}

const THAI_CHAR_LABEL_MAP: Record<string, { label: string; soundKo: string }> = {
  'ก': { label: '자음 꺼 까이', soundKo: 'ㄲ/ㄱ' },
  'ข': { label: '자음 커 카이', soundKo: 'ㅋ' },
  'ค': { label: '자음 커 콰이', soundKo: 'ㅋ' },
  'ง': { label: '자음 응어 응우', soundKo: 'ㅇ(받침 ng)' },
  'จ': { label: '자음 쩌 짠', soundKo: 'ㅉ/ㅈ' },
  'ฉ': { label: '자음 처 칭', soundKo: 'ㅊ' },
  'ช': { label: '자음 처 창', soundKo: 'ㅊ' },
  'ซ': { label: '자음 써 쏘', soundKo: 'ㅆ/ㅅ' },
  'ด': { label: '자음 떠 덱', soundKo: 'ㄷ' },
  'ต': { label: '자음 떠 따오', soundKo: 'ㄸ/ㄷ' },
  'ถ': { label: '자음 터 퉁', soundKo: 'ㅌ' },
  'ท': { label: '자음 터 타한', soundKo: 'ㅌ' },
  'ธ': { label: '자음 터 통', soundKo: 'ㅌ' },
  'น': { label: '자음 너 누', soundKo: 'ㄴ' },
  'บ': { label: '자음 버 바이마이', soundKo: 'ㅂ' },
  'ป': { label: '자음 뻐 쁠라', soundKo: 'ㅃ' },
  'ผ': { label: '자음 퍼 풍', soundKo: 'ㅍ' },
  'ฝ': { label: '자음 퍼 파', soundKo: 'ㅍ/f' },
  'พ': { label: '자음 퍼 판', soundKo: 'ㅍ' },
  'ฟ': { label: '자음 퍼 판(f)', soundKo: 'f/ㅍ' },
  'ภ': { label: '자음 퍼 삼파오', soundKo: 'ㅍ' },
  'ม': { label: '자음 머 마', soundKo: 'ㅁ' },
  'ย': { label: '자음 여 약', soundKo: 'y' },
  'ร': { label: '자음 러 르아', soundKo: 'r/ㄹ' },
  'ล': { label: '자음 러 링', soundKo: 'l/ㄹ' },
  'ว': { label: '자음 워 왠', soundKo: 'w' },
  'ศ': { label: '자음 써 쌀라', soundKo: 'ㅅ' },
  'ษ': { label: '자음 써 르씨', soundKo: 'ㅅ' },
  'ส': { label: '자음 써 스아', soundKo: 'ㅅ' },
  'ห': { label: '자음 허 힙', soundKo: 'ㅎ' },
  'อ': { label: '자음 어 앙', soundKo: 'ㅇ(무음/모음받침)' },
  'ฮ': { label: '자음 허 녹훅', soundKo: 'ㅎ' },
  'ะ': { label: '단모음 아', soundKo: '아' },
  'ั': { label: '단모음 아(상단)', soundKo: '아' },
  'า': { label: '장모음 아-', soundKo: '아-' },
  'ิ': { label: '단모음 이', soundKo: '이' },
  'ี': { label: '장모음 이-', soundKo: '이-' },
  'ึ': { label: '단모음 으', soundKo: '으' },
  'ื': { label: '장모음 으-', soundKo: '으-' },
  'ุ': { label: '단모음 우', soundKo: '우' },
  'ู': { label: '장모음 우-', soundKo: '우-' },
  'เ': { label: '모음 에', soundKo: '에' },
  'แ': { label: '모음 애', soundKo: '애' },
  'โ': { label: '모음 오', soundKo: '오' },
  'ไ': { label: '모음 아이', soundKo: '아이' },
  'ใ': { label: '모음 아이', soundKo: '아이' },
  'ำ': { label: '모음 암', soundKo: '암' },
  '่': { label: '성조 마이엑', soundKo: '1성 부호' },
  '้': { label: '성조 마이토', soundKo: '2성 부호' },
  '๊': { label: '성조 마이트리', soundKo: '3성 부호' },
  '๋': { label: '성조 마이짯따와', soundKo: '4성 부호' },
  '็': { label: '단축부호 마이따이쿠', soundKo: '짧게 읽기' },
  '์': { label: '묵음부호 까란', soundKo: '발음 안 함' },
  'ๆ': { label: '반복부호 마이얌옥', soundKo: '앞 단어 반복' },
};

export interface CharBreakdownPart {
  char: string;
  label: string;
  soundKo: string;
}

export function analyzeThaiWordCharacters(
  word: string,
  letterGuides: LetterGuideItem[] = []
): CharBreakdownPart[] {
  const guideMap = new Map(letterGuides.map((g) => [g.char, g]));
  const chars = Array.from(word.trim()).filter((ch) => /\S/.test(ch));
  const parts: CharBreakdownPart[] = [];

  for (const ch of chars) {
    const guide = guideMap.get(ch);
    if (guide) {
      parts.push({ char: ch, label: `${guide.category} · ${guide.name}`, soundKo: guide.soundKo });
      continue;
    }
    const mapped = THAI_CHAR_LABEL_MAP[ch];
    if (mapped) {
      parts.push({ char: ch, label: mapped.label, soundKo: mapped.soundKo });
    }
  }
  return parts;
}

