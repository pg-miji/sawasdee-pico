export type SpeakerGender = 'female' | 'male';

export interface VocabularyItem {
  word: string;
  phonetic: string;
  koreanPronunciation?: string;
  meaning: string;
  roleInSentence?: string;
}

export interface LetterGuideItem {
  char: string;
  name: string;
  soundKo: string;
  roman: string;
  category: '자음' | '모음' | '성조부호';
  tip: string;
}

export interface SpeakingContent {
  title: string;
  situation: string;
  targetPhrase: string;
  phonetic: string;
  koreanPronunciation?: string;
  meaning: string;
  contextNote?: string;
  malePhrase?: string;
  malePhonetic?: string;
  maleKoreanPronunciation?: string;
  femalePhrase?: string;
  femalePhonetic?: string;
  femaleKoreanPronunciation?: string;
}

export interface ReadingContent {
  title: string;
  contextType?: '표지판' | '메뉴판' | '채팅' | '영수증' | 'SNS' | '생활문';
  text: string;
  phonetic?: string;
  koreanPronunciation?: string;
  translation: string;
  letterGuides?: LetterGuideItem[];
  vocabulary: VocabularyItem[];
}

export interface ListeningContent {
  title: string;
  script: string;
  phonetic?: string;
  koreanPronunciation?: string;
  translation: string;
  question: string;
  options: string[];
  answerIndex: number;
  audioSource?: 'ai' | 'native';
}

export interface OneDayLesson {
  id: string; // e.g., "day-1"
  day: number;
  theme: string;
  speaking: SpeakingContent;
  reading: ReadingContent;
  listening: ListeningContent;
  version?: number;
}

export interface LessonProgress {
  dayId: string;
  dayNumber: number;
  speakingCompleted: boolean;
  readingCompleted: boolean;
  listeningCompleted: boolean;
  isCompleted: boolean;
  studySeconds?: number;
  completedAt?: string; // ISO string when 3rd area completed
  updatedAt: string;
}

export interface ExtraPracticeRecord {
  id: string;
  dayNumber: number;
  type: 'speaking' | 'reading' | 'listening';
  title: string;
  summary: string;
  completedAt: string;
}

export interface QuizRecord {
  id: string;
  dayNumber: number;
  mode?: 'comprehensive' | 'speaking' | 'reading' | 'listening' | 'wrong-review';
  score: number;
  totalQuestions: number;
  incorrectQuestions: {
    question: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
  }[];
  completedAt: string;
}

export interface UserSettings {
  startDate: string; // e.g. "2026-12-19"
  gender: SpeakerGender; // 'female' (ค่ะ/ฉัน) | 'male' (ครับ/ผม)
  lastBackupDate?: string;
  lastExternalBackupDate?: string;
  schemaVersion: number;
}

export interface ContentErrorReport {
  id: string;
  dayNumber: number;
  lessonVersion: number;
  reason: string;
  comment?: string;
  status: 'pending' | 'resolved' | 'replaced';
  aiResolutionNote?: string;
  reportedAt: string;
}

export interface BackupData {
  schema_version: number;
  backup_id: string;
  exported_at: string;
  app_version: string;
  checksum?: string;
  progressRecords: LessonProgress[];
  extraPracticeRecords: ExtraPracticeRecord[];
  quizRecords: QuizRecord[];
  settings: UserSettings;
  customLessons: OneDayLesson[];
  errorReports: ContentErrorReport[];
}

export type CultureCategory =
  | '인사·예절'
  | '음식·카페'
  | '교통·여행'
  | '생활·뉘앙스'
  | '축제·문화'
  | '엔터·트렌드';

export interface CultureCard {
  id: string;
  day: number;
  category: CultureCategory;
  title: string;
  summary: string;
  story: string;
  tip: string;
  thaiPhrase: string;
  koreanPronunciation: string;
  meaning: string;
  malePhrase?: string;
  femalePhrase?: string;
  maleKoreanPronunciation?: string;
  femaleKoreanPronunciation?: string;
}

