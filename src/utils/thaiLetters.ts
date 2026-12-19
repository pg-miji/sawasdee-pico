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
