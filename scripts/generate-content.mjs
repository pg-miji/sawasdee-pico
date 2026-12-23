import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.GEMINI_API_KEY;
const START_DATE = process.env.STUDY_START_DATE || '2026-12-19';
const BASE_COUNT = 30;
const LOW_THRESHOLD = 7;
const BATCH_SIZE = 7;
const FORCE_RUN = process.env.FORCE_GENERATE === 'true';

const LESSONS_PATH = path.resolve('public/generated/lessons.json');
const CULTURE_PATH = path.resolve('public/generated/culture.json');

function readJsonArray(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getDaysSinceStartKST(startDateStr) {
  const [y, m, d] = startDateStr.split('-').map(Number);
  const startMs = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  // Shift current UTC time to KST (UTC+9) date midnight
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayKstMs = Date.UTC(nowKst.getUTCFullYear(), nowKst.getUTCMonth(), nowKst.getUTCDate());
  return Math.max(1, Math.floor((todayKstMs - startMs) / 86400000) + 1);
}

async function callGeminiJson(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();

  return JSON.parse(text);
}

function extractExistingTitlesFromFile(filePath, regex) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    return Array.from(raw.matchAll(regex)).map((m) => m[1]).slice(-40);
  } catch {
    return [];
  }
}

async function main() {
  if (!API_KEY) {
    console.log('GEMINI_API_KEY가 설정되지 않아 생성을 건너뜁니다.');
    return;
  }

  const existingLessons = readJsonArray(LESSONS_PATH);
  const existingCulture = readJsonArray(CULTURE_PATH);

  const daysSinceStart = getDaysSinceStartKST(START_DATE);
  const totalLessons = BASE_COUNT + existingLessons.length;
  const totalCulture = BASE_COUNT + existingCulture.length;

  const remainingLessons = totalLessons - daysSinceStart;
  const remainingCulture = totalCulture - daysSinceStart;

  console.log(`[현황] 시작일: ${START_DATE} | 경과: Day ${daysSinceStart}`);
  console.log(`[현황] 오늘의 학습·오늘의 문장: 총 ${totalLessons}일 (잔여 ${remainingLessons}일)`);
  console.log(`[현황] 오늘의 문화: 총 ${totalCulture}일 (잔여 ${remainingCulture}일)`);

  const needLessons = FORCE_RUN || remainingLessons <= LOW_THRESHOLD;
  const needCulture = FORCE_RUN || remainingCulture <= LOW_THRESHOLD;

  if (!needLessons && !needCulture) {
    console.log('콘텐츠가 충분합니다(모두 7일 초과). 생성하지 않고 종료합니다.');
    return;
  }

  fs.mkdirSync(path.dirname(LESSONS_PATH), { recursive: true });

  if (needLessons) {
    const startDay = totalLessons + 1;
    const baseThemes = extractExistingTitlesFromFile('src/services/curriculum.ts', /theme:\s*'([^']+)'/g);
    const existingThemes = [...baseThemes, ...existingLessons.map((l) => l.theme)].slice(-40);

    console.log(`오늘의 학습·오늘의 문장 부족 감지 -> Day ${startDay}~${startDay + BATCH_SIZE - 1} 생성 시작...`);

    const lessonPrompt = `한국인 태국어 완전 입문자를 위한 실생활 태국어 학습 커리큘럼 ${BATCH_SIZE}일치를 JSON 배열로 생성하세요.
Day 번호는 ${startDay}부터 ${startDay + BATCH_SIZE - 1}까지 순서대로 지정하세요.
다음 기존 주제와 겹치지 않는 새로운 주제를 선정하세요: ${existingThemes.join(', ')}

각 배열 요소는 반드시 아래 구조를 따르세요:
{
  "day": 정수,
  "theme": "한국어 주제명",
  "speaking": {
    "title": "상황 소제목",
    "situation": "실생활 상황 설명",
    "targetPhrase": "순수 태국어 문장",
    "phonetic": "영문 발음 표기",
    "koreanPronunciation": "한글 발음 표기",
    "meaning": "한국어 뜻",
    "contextNote": "짧은 활용 팁",
    "malePhrase": "남성 화자 순수 태국어 (ครับ/ผม)",
    "malePhonetic": "남성 영문 발음",
    "maleKoreanPronunciation": "남성 한글 발음",
    "femalePhrase": "여성 화자 순수 태국어 (ค่ะ/คะ/ฉัน)",
    "femalePhonetic": "여성 영문 발음",
    "femaleKoreanPronunciation": "여성 한글 발음"
  },
  "reading": {
    "title": "읽기 제목",
    "contextType": "표지판|메뉴판|채팅|영수증|SNS|생활문 중 하나",
    "text": "순수 태국어 문장",
    "koreanPronunciation": "한글 발음",
    "translation": "한국어 뜻",
    "letterGuides": [
      { "char": "태국어 1자", "name": "자모 이름", "soundKo": "한글 소리", "roman": "로마자", "category": "자음|모음|성조부호 중 하나", "tip": "짧은 팁" }
    ],
    "vocabulary": [
      { "word": "순수 태국어 단어", "phonetic": "로마자", "koreanPronunciation": "한글 발음", "meaning": "한국어 뜻" }
    ]
  },
  "listening": {
    "title": "듣기 제목",
    "script": "순수 태국어 문장",
    "koreanPronunciation": "한글 발음",
    "translation": "한국어 뜻",
    "question": "한국어 청해 질문",
    "options": ["보기1", "보기2", "보기3", "보기4"],
    "answerIndex": 0
  }
}
규칙: letterGuides는 3개, vocabulary는 3개, options는 정확히 4개, answerIndex는 0~3 정수. 모든 태국어 필드에는 절대 한글/로마자를 섞지 마세요.`;

    const rawLessons = await callGeminiJson(lessonPrompt);
    if (!Array.isArray(rawLessons) || rawLessons.length === 0) {
      throw new Error('생성된 학습 레슨 배열이 비어 있습니다.');
    }

    const sanitizedLessons = rawLessons
      .filter((l) => l && l.theme && l.speaking?.targetPhrase && l.reading?.text && Array.isArray(l.listening?.options) && l.listening.options.length === 4)
      .map((l, idx) => ({
        ...l,
        id: `day-${startDay + idx}`,
        day: startDay + idx,
        version: 1,
        listening: {
          ...l.listening,
          audioSource: 'ai',
        },
      }));

    if (sanitizedLessons.length > 0) {
      fs.writeFileSync(
        LESSONS_PATH,
        JSON.stringify([...existingLessons, ...sanitizedLessons], null, 2) + '\n',
        'utf8'
      );
      console.log(`학습·오늘의 문장 ${sanitizedLessons.length}일치 저장 완료.`);
    }
  }

  if (needCulture) {
    const startDay = totalCulture + 1;
    const baseTitles = extractExistingTitlesFromFile('src/services/culture.ts', /title:\s*'([^']+)'/g);
    const existingTitles = [...baseTitles, ...existingCulture.map((c) => c.title)].slice(-40);

    console.log(`오늘의 문화 부족 감지 -> Day ${startDay}~${startDay + BATCH_SIZE - 1} 생성 시작...`);

    const culturePrompt = `한국인 태국어 입문자가 매일 하나씩 가볍게 읽을 수 있는 재미있는 태국 이야기를 ${BATCH_SIZE}개 만들어 JSON 배열로 응답하세요.
Day 번호는 ${startDay}부터 ${startDay + BATCH_SIZE - 1}까지 순서대로 지정하세요.
주제는 다음 카테고리를 골고루 섞어서 선정하세요:
- 태국 엔터·팝컬처 (GMMTV, Tay, Sea, Emi, San 등 태국 드라마·배우·팬문화·팬미팅·예능에서 자주 듣는 표현과 매력 포인트)
- 태국 내 인기 트렌드·핫한 카페·쇼핑 아이템·신상 감성 스팟
- 실전 태국 여행 정보 (교통, 지역별 꿀팁, 숨은 동네, 맛집 주문법)
- 전통 문화·에티켓·음식·현지 뉘앙스

다음 기존 제목들과 겹치지 않는 새로운 주제를 선정하세요: ${existingTitles.join(', ')}

각 배열 요소는 반드시 아래 구조를 따르세요:
{
  "day": 정수,
  "category": "인사·예절|음식·카페|교통·여행|생활·뉘앙스|축제·문화|엔터·트렌드 중 하나",
  "title": "제목",
  "summary": "1줄 요약",
  "story": "2~3문장 재미있는 이야기",
  "tip": "바로 써먹는 실용 팁 1문장",
  "thaiPhrase": "순수 태국어 표현",
  "koreanPronunciation": "한글 발음",
  "meaning": "한국어 뜻",
  "malePhrase": "남성 화자 순수 태국어 (ครับ)",
  "femalePhrase": "여성 화자 순수 태국어 (ค่ะ/คะ)",
  "maleKoreanPronunciation": "남성 한글 발음",
  "femaleKoreanPronunciation": "여성 한글 발음"
}
규칙:
- 확인되지 않은 가짜 뉴스, 루머, 허위 날짜·사건, 특정 배우의 사생활은 절대 지어내지 마세요. 실제로 널리 알려진 특징, 팬들이 자주 쓰는 태국어 리액션, 실제 여행·트렌드 팁만 담백하게 작성하세요.
- 태국어 필드에는 절대 한글/로마자를 섞지 마세요.`;

    const rawCulture = await callGeminiJson(culturePrompt);
    if (!Array.isArray(rawCulture) || rawCulture.length === 0) {
      throw new Error('생성된 문화 카드 배열이 비어 있습니다.');
    }

    const sanitizedCulture = rawCulture
      .filter((c) => c && c.title && c.summary && c.story && c.thaiPhrase)
      .map((c, idx) => ({
        ...c,
        id: `culture-${startDay + idx}`,
        day: startDay + idx,
      }));

    if (sanitizedCulture.length > 0) {
      fs.writeFileSync(
        CULTURE_PATH,
        JSON.stringify([...existingCulture, ...sanitizedCulture], null, 2) + '\n',
        'utf8'
      );
      console.log(`오늘의 문화 ${sanitizedCulture.length}개 저장 완료.`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
