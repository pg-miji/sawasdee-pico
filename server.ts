import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

const apiKey = process.env.GEMINI_API_KEY || '';

const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription and TTS require v1beta
const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ApiErrorShape {
  status: number;
  code: string;
  message: string;
}

function classifyGeminiError(err: any): ApiErrorShape {
  const status = Number(err?.status || err?.code || 500);
  const rawMessage = String(err?.message || '');

  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: '현재 AI 호출 한도(429)에 도달했습니다. 잠시 후 다시 시도하거나 유료 API 키 설정을 확인해주세요.',
    };
  }
  if (status === 401 || status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message: 'Gemini API 키 인증에 실패했습니다. Settings > Secrets에서 키 상태를 확인해주세요.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: 'AI_UPSTREAM_ERROR',
    message: rawMessage || 'AI 처리 중 일시적인 오류가 발생했습니다.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const classified = classifyGeminiError(err);
      // Never retry quota exhaustion or auth/bad-argument errors
      if (classified.status === 429 || classified.status === 400 || classified.status === 401 || classified.status === 403) {
        throw err;
      }
      if (attempt < maxRetries - 1) {
        const delayMs = 400 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastError;
}

function requireGeminiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY가 설정되어 있지 않아 AI 기능을 실행할 수 없습니다.',
      code: 'MISSING_API_KEY',
    });
    return false;
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasEmailAlertConfig: Boolean(process.env.RESEND_API_KEY && process.env.ADMIN_ALERT_EMAIL),
  });
});

// 1. Gemini TTS Endpoint (v1beta audioAi)
app.post('/api/tts', async (req, res) => {
  if (!requireGeminiKey(res)) return;

  try {
    const { text, gender = 'female', slow = false } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: '변환할 태국어 텍스트가 필요합니다.' });
    }

    const voice = gender === 'male' ? 'Puck' : 'Kore';
    const style = slow
      ? 'Speak standard Bangkok Thai slowly and clearly for a beginner learner, pronouncing each syllable cleanly.'
      : 'Speak natural standard Bangkok Thai clearly at a comfortable conversational pace.';

    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: text.trim(),
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'th-TH',
              voice,
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: '음성 데이터를 생성하지 못했습니다.' });
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      source: 'ai',
      voice,
    });
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini TTS Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

// 2. Speaking Feedback with Audio STT (gemini-3.5-transcribe) + Evaluation (gemini-3.5-flash-lite)
async function handleSpeakingFeedback(req: express.Request, res: express.Response) {
  if (!requireGeminiKey(res)) return;

  try {
    const {
      targetPhrase,
      targetMeaning,
      context,
      gender = 'female',
      audioBase64,
      audioMimeType = 'audio/webm',
      userText,
      userAudioText,
    } = req.body || {};

    if (!targetPhrase || typeof targetPhrase !== 'string') {
      return res.status(400).json({ error: '목표 태국어 표현이 필요합니다.' });
    }

    let recognizedTranscript = String(userText || userAudioText || '').trim();

    if (audioBase64 && typeof audioBase64 === 'string') {
      const sttInteraction = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: audioMimeType,
            },
            {
              type: 'text',
              text: `Transcribe the spoken Thai or Korean learner attempt accurately. Target Thai phrase is "${targetPhrase}". Return only the recognized speech text without extra commentary.`,
            },
          ],
          store: false,
        })
      );
      recognizedTranscript = sttInteraction.output_text?.trim() || recognizedTranscript;
    }

    if (!recognizedTranscript) {
      return res.status(400).json({ error: '인식된 음성이나 입력 텍스트가 없습니다. 다시 말하거나 입력해주세요.' });
    }

    const genderGuide =
      gender === 'male'
        ? '학습자 성별 설정은 남성입니다. 어미 "ครับ(크랍)"과 1인칭 "ผม(폼)" 사용 여부가 자연스러운지 우선 안내하세요.'
        : '학습자 성별 설정은 여성입니다. 어미 "ค่ะ/คะ(카)"와 1인칭 "ฉัน(찬)" 사용 여부가 자연스러운지 우선 안내하세요.';

    const prompt = `당신은 한국인 초보자를 가르치는 태국어 회화 코치 피코입니다.
목표 태국어 표현: "${targetPhrase}"
한국어 뜻: "${targetMeaning || ''}"
상황 맥락: "${context || '일상 회화'}"
${genderGuide}
학습자 발화/입력 결과(STT 또는 한글/태국어 입력): "${recognizedTranscript}"

중요 원칙:
- 음성 인식(STT) 텍스트만으로는 태국어의 5성조와 음향적 발음 정확도를 완벽히 판정할 수 없습니다.
- 절대 성조나 발음이 완벽하다고 단정하지 말고, 의미 전달 여부, 문장 구성(어순/단어 선택), 성별 존칭 어미 적절성을 중심으로 친절하고 정직하게 피드백하세요.

JSON으로 응답하세요.`;

    const evalInteraction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              feedback: { type: 'string', description: '의미 전달 및 문장 구성 피드백 (한국어)' },
              structureTip: { type: 'string', description: '성별 종결어미 및 어순 실전 팁 (한국어)' },
              toneNote: { type: 'string', description: 'STT 한계 안내: 성조와 소리는 원어민 음성과 비교해보세요' },
              score: { type: 'integer', description: '의미·표현 적합도 점수 (0~100)' },
              encouragement: { type: 'string', description: '짧은 격려 한 줄' },
            },
            required: ['feedback', 'structureTip', 'toneNote', 'score', 'encouragement'],
          },
        },
      })
    );

    const parsed = JSON.parse(evalInteraction.output_text?.trim() || '{}');
    res.json({
      transcript: recognizedTranscript,
      ...parsed,
    });
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini Speaking Feedback Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
}

app.post('/api/gemini/speaking-feedback', handleSpeakingFeedback);
app.post('/api/gemini/feedback', handleSpeakingFeedback);

// 3. Explain Word (Reading Assistant)
app.post('/api/gemini/explain-word', async (req, res) => {
  if (!requireGeminiKey(res)) return;

  try {
    const { word, sentence, gender = 'female' } = req.body || {};
    if (!word || typeof word !== 'string') {
      return res.status(400).json({ error: '설명할 태국어 단어가 필요합니다.' });
    }

    const prompt = `한국인 완전 초보자용 태국어 단어 분석입니다.
단어: "${word}"
포함된 문장: "${sentence || word}"
화자 성별 설정: ${gender === 'male' ? '남성 (ครับ/ผม)' : '여성 (ค่ะ/ฉัน)'}

초보자도 자모와 뜻을 바로 이해할 수 있도록 한국어로 자세히 분석해주세요.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              word: { type: 'string' },
              phonetic: { type: 'string' },
              koreanPronunciation: { type: 'string', description: '한국어 발음 표기 (예: 사왓디)' },
              meaning: { type: 'string' },
              usage: { type: 'string', description: '문장 내 역할과 실생활 사용법' },
              letterBreakdown: { type: 'string', description: '단어를 이루는 주요 태국 자음·모음 간단 분해' },
            },
            required: ['word', 'phonetic', 'koreanPronunciation', 'meaning', 'usage', 'letterBreakdown'],
          },
        },
      })
    );

    res.json(JSON.parse(interaction.output_text?.trim() || '{}'));
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini Word Explain Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

// 4. Generate 7-Day Curriculum Extension with Duplicate Prevention
app.post('/api/gemini/generate-content', async (req, res) => {
  if (!requireGeminiKey(res)) return;

  try {
    const { startDay, count = 7, existingThemes = [] } = req.body || {};
    const safeCount = Math.min(Math.max(Number(count) || 7, 1), 14);
    const start = Math.max(Number(startDay) || 31, 1);

    const existingList = Array.isArray(existingThemes) ? existingThemes.slice(-40).join(', ') : '';

    const prompt = `태국어 학습 앱 'SAWASDEE PICO'의 새로운 일일 학습 콘텐츠 ${safeCount}일치(Day ${start}부터 Day ${start + safeCount - 1}까지)를 JSON으로 생성해주세요.

필수 준수 조건:
1. 완전 초보자가 태국에서 바로 쓰는 실생활 주제여야 하며 회화·읽기·듣기가 매일 같은 주제로 자연스럽게 연결되어야 합니다.
2. 기존 주제/표현과 중복되지 않게 작성하세요: [${existingList}]
3. 태국어 문장 필드(targetPhrase, malePhrase, femalePhrase, reading.text, listening.script, vocabulary[].word)에는 한글이나 설명문을 절대 섞지 말고 100% 실제 태국 문자만 쓰세요.
4. 남성용(ครับ/ผม)과 여성용(ค่ะ/คะ/ฉัน) 표현, 로마자 발음, 한국어 발음(예: 사왓디 카)을 모두 제공하세요.
5. reading.letterGuides에는 해당 날의 단어에 쓰인 태국 자음/모음/성조부호 2~3개를 초보자용으로 친절히 수록하세요.
6. listening.options는 한국어 보기 4개, answerIndex는 0~3 정수, audioSource는 "ai"로 설정하세요.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                day: { type: 'integer' },
                theme: { type: 'string' },
                speaking: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    situation: { type: 'string' },
                    targetPhrase: { type: 'string' },
                    phonetic: { type: 'string' },
                    koreanPronunciation: { type: 'string' },
                    meaning: { type: 'string' },
                    contextNote: { type: 'string' },
                    malePhrase: { type: 'string' },
                    malePhonetic: { type: 'string' },
                    maleKoreanPronunciation: { type: 'string' },
                    femalePhrase: { type: 'string' },
                    femalePhonetic: { type: 'string' },
                    femaleKoreanPronunciation: { type: 'string' },
                  },
                  required: [
                    'title', 'situation', 'targetPhrase', 'phonetic', 'koreanPronunciation',
                    'meaning', 'malePhrase', 'malePhonetic', 'maleKoreanPronunciation',
                    'femalePhrase', 'femalePhonetic', 'femaleKoreanPronunciation',
                  ],
                },
                reading: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    contextType: { type: 'string', enum: ['표지판', '메뉴판', '채팅', '영수증', 'SNS', '생활문'] },
                    text: { type: 'string' },
                    phonetic: { type: 'string' },
                    koreanPronunciation: { type: 'string' },
                    translation: { type: 'string' },
                    letterGuides: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          char: { type: 'string' },
                          name: { type: 'string' },
                          soundKo: { type: 'string' },
                          roman: { type: 'string' },
                          category: { type: 'string', enum: ['자음', '모음', '성조부호'] },
                          tip: { type: 'string' },
                        },
                        required: ['char', 'name', 'soundKo', 'roman', 'category', 'tip'],
                      },
                    },
                    vocabulary: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          word: { type: 'string' },
                          phonetic: { type: 'string' },
                          koreanPronunciation: { type: 'string' },
                          meaning: { type: 'string' },
                        },
                        required: ['word', 'phonetic', 'koreanPronunciation', 'meaning'],
                      },
                    },
                  },
                  required: ['title', 'contextType', 'text', 'koreanPronunciation', 'translation', 'letterGuides', 'vocabulary'],
                },
                listening: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    script: { type: 'string' },
                    phonetic: { type: 'string' },
                    koreanPronunciation: { type: 'string' },
                    translation: { type: 'string' },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    answerIndex: { type: 'integer' },
                  },
                  required: ['title', 'script', 'koreanPronunciation', 'translation', 'question', 'options', 'answerIndex'],
                },
              },
              required: ['day', 'theme', 'speaking', 'reading', 'listening'],
            },
          },
        },
      })
    );

    const rawLessons = JSON.parse(interaction.output_text?.trim() || '[]');
    const sanitized = (Array.isArray(rawLessons) ? rawLessons : []).map((l: any, idx: number) => ({
      ...l,
      id: `day-${start + idx}`,
      day: start + idx,
      version: 1,
      listening: {
        ...l.listening,
        audioSource: 'ai',
      },
    }));

    res.json(sanitized);
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini Content Generation Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

// 4b. Generate New Daily Thai Culture Cards (7-day batch refill)
app.post('/api/gemini/generate-culture', async (req, res) => {
  if (!requireGeminiKey(res)) return;

  try {
    const { startDay = 31, count = 7, existingTitles = [] } = req.body || {};
    const start = Math.max(1, Number(startDay) || 31);
    const batchCount = Math.min(14, Math.max(1, Number(count) || 7));

    const prompt = `한국인 태국어 입문자가 매일 하나씩 가볍게 읽을 수 있는 재미있는 태국 이야기를 ${batchCount}개 만들어주세요.
Day 번호는 ${start}부터 ${start + batchCount - 1}까지 순서대로 지정하세요.
주제는 다음 카테고리를 골고루 섞어서 선정하세요:
- 태국 엔터·팝컬처 (GMMTV, Tay, Sea, Emi, San 등 태국 드라마·배우·팬문화·팬미팅·예능에서 자주 듣는 표현과 매력 포인트)
- 태국 내 인기 트렌드·핫한 카페·쇼핑 아이템·신상 감성 스팟
- 실전 태국 여행 정보 (교통, 지역별 꿀팁, 숨은 동네, 맛집 주문법)
- 전통 문화·에티켓·음식·현지 뉘앙스

이미 존재하는 다음 제목들과 겹치지 않는 새로운 주제를 선정하세요:
${Array.isArray(existingTitles) ? existingTitles.slice(-40).join(', ') : ''}

중요 규칙:
- 확인되지 않은 가짜 뉴스, 루머, 허위 날짜·사건, 특정 배우의 사생활은 절대 지어내지 마세요. 실제로 널리 알려진 특징, 팬들이 자주 쓰는 태국어 리액션, 실제 여행·트렌드 팁만 담백하게 작성하세요.
- 각 카드의 thaiPhrase, malePhrase, femalePhrase에는 순수 태국어만 적고 한글이나 로마자를 섞지 마세요.
- malePhrase/femalePhrase는 실제 현지 어미(ครับ / ค่ะ·คะ)를 정확히 구분해 작성하세요.
- summary는 1줄, story는 2~3문장, tip은 바로 써먹을 수 있는 실용 팁 1문장으로 친근하고 담백한 한국어로 작성하세요.
JSON 배열로 응답하세요.`;

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                day: { type: 'integer' },
                category: {
                  type: 'string',
                  enum: ['인사·예절', '음식·카페', '교통·여행', '생활·뉘앙스', '축제·문화', '엔터·트렌드'],
                },
                title: { type: 'string' },
                summary: { type: 'string' },
                story: { type: 'string' },
                tip: { type: 'string' },
                thaiPhrase: { type: 'string' },
                koreanPronunciation: { type: 'string' },
                meaning: { type: 'string' },
                malePhrase: { type: 'string' },
                femalePhrase: { type: 'string' },
                maleKoreanPronunciation: { type: 'string' },
                femaleKoreanPronunciation: { type: 'string' },
              },
              required: [
                'day',
                'category',
                'title',
                'summary',
                'story',
                'tip',
                'thaiPhrase',
                'koreanPronunciation',
                'meaning',
                'malePhrase',
                'femalePhrase',
                'maleKoreanPronunciation',
                'femaleKoreanPronunciation',
              ],
            },
          },
        },
      })
    );

    const rawCards = JSON.parse(interaction.output_text?.trim() || '[]');
    const sanitized = (Array.isArray(rawCards) ? rawCards : []).map((c: any, idx: number) => ({
      ...c,
      id: `culture-${start + idx}`,
      day: start + idx,
    }));

    res.json(sanitized);
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini Culture Generation Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

// 5. Error Report AI Review + Quality Check
app.post('/api/gemini/review-report', async (req, res) => {
  if (!requireGeminiKey(res)) return;

  try {
    const { lesson, reason, comment, gender = 'female' } = req.body || {};
    if (!lesson || !reason) {
      return res.status(400).json({ error: '검수할 레슨 데이터와 신고 사유가 필요합니다.' });
    }

    const reviewPrompt = `태국어 학습 콘텐츠 오류 신고가 접수되었습니다. 해당 Day 레슨의 회화·읽기·듣기 전체를 검수하고 필요한 부분을 정확하게 수정하세요.

신고 사유: ${reason}
사용자 추가 의견: ${comment || '없음'}
사용자 성별 설정: ${gender === 'male' ? '남성' : '여성'}
현재 레슨 JSON:
${JSON.stringify(lesson)}

규칙:
- 태국어 텍스트에는 절대 한글이나 설명을 섞지 마세요.
- 남성(ครับ/ผม)과 여성(ค่ะ/คะ/ฉัน) 표현을 모두 자연스럽게 맞추세요.
- reading.letterGuides와 vocabulary, listening.options(4개), answerIndex(0~3)가 정확한지 확인하세요.`;

    const draftInteraction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: reviewPrompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              changesSummary: { type: 'string', description: '어디가 어떻게 수정되었는지 한국어 요약' },
              revisedLesson: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  day: { type: 'integer' },
                  theme: { type: 'string' },
                  speaking: { type: 'object', properties: { title: { type: 'string' }, situation: { type: 'string' }, targetPhrase: { type: 'string' }, phonetic: { type: 'string' }, koreanPronunciation: { type: 'string' }, meaning: { type: 'string' }, malePhrase: { type: 'string' }, malePhonetic: { type: 'string' }, maleKoreanPronunciation: { type: 'string' }, femalePhrase: { type: 'string' }, femalePhonetic: { type: 'string' }, femaleKoreanPronunciation: { type: 'string' } }, required: ['title', 'situation', 'targetPhrase', 'phonetic', 'meaning'] },
                  reading: { type: 'object', properties: { title: { type: 'string' }, text: { type: 'string' }, koreanPronunciation: { type: 'string' }, translation: { type: 'string' }, vocabulary: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, phonetic: { type: 'string' }, koreanPronunciation: { type: 'string' }, meaning: { type: 'string' } }, required: ['word', 'phonetic', 'meaning'] } } }, required: ['title', 'text', 'translation', 'vocabulary'] },
                  listening: { type: 'object', properties: { title: { type: 'string' }, script: { type: 'string' }, koreanPronunciation: { type: 'string' }, translation: { type: 'string' }, question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answerIndex: { type: 'integer' } }, required: ['title', 'script', 'translation', 'question', 'options', 'answerIndex'] },
                },
                required: ['theme', 'speaking', 'reading', 'listening'],
              },
            },
            required: ['changesSummary', 'revisedLesson'],
          },
        },
      })
    );

    const draft = JSON.parse(draftInteraction.output_text?.trim() || '{}');
    if (!draft?.revisedLesson) {
      return res.json({
        approved: false,
        message: 'AI 검수 결과를 생성하지 못해 기존 검증된 콘텐츠를 유지했습니다.',
      });
    }

    // Quality verification pass before applying to DB
    const verifyInteraction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `다음 수정본 태국어 학습 레슨이 문법·발음·한국어 해석이 정확하고 태국어 칸에 한글이 섞이지 않았는지 최종 검증하세요.\n수정 요약: ${draft.changesSummary}\n수정본: ${JSON.stringify(draft.revisedLesson)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              passed: { type: 'boolean' },
              reason: { type: 'string' },
            },
            required: ['passed', 'reason'],
          },
        },
      })
    );

    const check = JSON.parse(verifyInteraction.output_text?.trim() || '{"passed":false,"reason":"검증 실패"}');
    if (!check.passed) {
      return res.json({
        approved: false,
        message: `최종 품질 검증을 통과하지 못해 기존 콘텐츠를 보호했습니다: ${check.reason}`,
      });
    }

    const finalLesson = {
      ...lesson,
      ...draft.revisedLesson,
      id: lesson.id,
      day: lesson.day,
      version: (lesson.version || 1) + 1,
      reading: {
        ...lesson.reading,
        ...draft.revisedLesson.reading,
        letterGuides: draft.revisedLesson.reading?.letterGuides || lesson.reading?.letterGuides || [],
      },
      listening: {
        ...lesson.listening,
        ...draft.revisedLesson.listening,
        audioSource: 'ai',
      },
    };

    res.json({
      approved: true,
      revisedLesson: finalLesson,
      changesSummary: draft.changesSummary,
    });
  } catch (error: any) {
    const classified = classifyGeminiError(error);
    console.error('Gemini Review Report Error:', error);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = process.env.PORT || 3000;
  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`SAWASDEE PICO Server running on port ${PORT}`);
  });
}

startServer();
