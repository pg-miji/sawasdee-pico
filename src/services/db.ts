import {
  OneDayLesson,
  LessonProgress,
  ExtraPracticeRecord,
  QuizRecord,
  UserSettings,
  ContentErrorReport,
  BackupData,
} from '../types';
import { INITIAL_LESSONS } from './curriculum';

const DB_NAME = 'SawasdeePicoDB';
const DB_VERSION = 2;

export const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains('progress')) {
        db.createObjectStore('progress', { keyPath: 'dayId' });
      }
      if (!db.objectStoreNames.contains('extraPractice')) {
        db.createObjectStore('extraPractice', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('quizzes')) {
        db.createObjectStore('quizzes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('content')) {
        db.createObjectStore('content', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('backups')) {
        db.createObjectStore('backups', { keyPath: 'backup_id' });
      }
      if (!db.objectStoreNames.contains('errorReports')) {
        db.createObjectStore('errorReports', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('reports')) {
        db.createObjectStore('reports', { keyPath: 'id' });
      }
    };
  });
};

async function dbTransaction(
  storeName: string,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => IDBRequest | void
): Promise<any> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);

    let result: any;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);

    try {
      const req = callback(store);
      if (req && 'onsuccess' in req) {
        req.onsuccess = () => {
          result = req.result;
        };
      }
    } catch (err) {
      reject(err);
    }
  });
}

function computeChecksum(payload: unknown): string {
  const str = JSON.stringify(payload);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export const LearningRepository = {
  async getProgress(dayId: string): Promise<LessonProgress | null> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('progress', 'readonly');
      const store = tx.objectStore('progress');
      const req = store.get(dayId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },

  async getAllProgress(): Promise<LessonProgress[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('progress', 'readonly');
      const store = tx.objectStore('progress');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async saveProgress(progress: LessonProgress): Promise<void> {
    await dbTransaction('progress', 'readwrite', (store) => store.put(progress));
  },

  async addExtraPractice(record: ExtraPracticeRecord): Promise<void> {
    await dbTransaction('extraPractice', 'readwrite', (store) => store.put(record));
  },

  async getAllExtraPractice(): Promise<ExtraPracticeRecord[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('extraPractice', 'readonly');
      const store = tx.objectStore('extraPractice');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
};

export const QuizRepository = {
  async saveQuizRecord(record: QuizRecord): Promise<void> {
    await dbTransaction('quizzes', 'readwrite', (store) => store.put(record));
  },

  async getAllQuizRecords(): Promise<QuizRecord[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('quizzes', 'readonly');
      const store = tx.objectStore('quizzes');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
};

export const SettingsRepository = {
  async getSettings(): Promise<UserSettings> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('settings', 'readonly');
      const store = tx.objectStore('settings');
      const req = store.get('userSettings');
      req.onsuccess = async () => {
        const val = req.result;
        if (val?.value) {
          const existing = val.value as Partial<UserSettings>;
          const normalized: UserSettings = {
            startDate: existing.startDate || '2026-12-19',
            gender: existing.gender === 'male' ? 'male' : 'female',
            lastBackupDate: existing.lastBackupDate,
            lastExternalBackupDate: existing.lastExternalBackupDate,
            schemaVersion: 2,
          };
          if (!existing.gender || (existing.schemaVersion || 1) < 2) {
            await SettingsRepository.saveSettings(normalized);
          }
          resolve(normalized);
        } else {
          const initial: UserSettings = {
            startDate: '2026-12-19',
            gender: 'female',
            schemaVersion: 2,
          };
          await SettingsRepository.saveSettings(initial);
          resolve(initial);
        }
      };
      req.onerror = () => reject(req.error);
    });
  },

  async saveSettings(settings: UserSettings): Promise<void> {
    await dbTransaction('settings', 'readwrite', (store) =>
      store.put({
        key: 'userSettings',
        value: {
          ...settings,
          gender: settings.gender || 'female',
          schemaVersion: 2,
        },
      })
    );
  },
};

export const ContentRepository = {
  async getAllLessons(): Promise<OneDayLesson[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('content', 'readonly');
      const store = tx.objectStore('content');
      const req = store.getAll();
      req.onsuccess = async () => {
        const existing: OneDayLesson[] = req.result || [];

        if (existing.length === 0) {
          await ContentRepository.saveLessonsBatch(INITIAL_LESSONS);
          resolve([...INITIAL_LESSONS].sort((a, b) => a.day - b.day));
          return;
        }

        // Non-destructive content upgrade: upgrade stale v1 bundled lessons without touching custom/AI-revised lessons (version > 2) or user progress
        const existingById = new Map(existing.map((l) => [l.id, l]));
        const toUpgrade: OneDayLesson[] = [];

        for (const bundled of INITIAL_LESSONS) {
          const found = existingById.get(bundled.id);
          if (!found || (found.version || 1) < (bundled.version || 2)) {
            toUpgrade.push(bundled);
            existingById.set(bundled.id, bundled);
          }
        }

        if (toUpgrade.length > 0) {
          await ContentRepository.saveLessonsBatch(toUpgrade);
        }

        const merged = Array.from(existingById.values()).sort((a, b) => a.day - b.day);
        resolve(merged);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async saveLesson(lesson: OneDayLesson): Promise<void> {
    await dbTransaction('content', 'readwrite', (store) => store.put(lesson));
  },

  async saveLessonsBatch(lessons: OneDayLesson[]): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('content', 'readwrite');
      const store = tx.objectStore('content');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      for (const l of lessons) {
        store.put(l);
      }
    });
  },
};

export const ErrorReportRepository = {
  async saveReport(report: ContentErrorReport): Promise<void> {
    await dbTransaction('errorReports', 'readwrite', (store) => store.put(report));
  },

  async getAllReports(): Promise<ContentErrorReport[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('errorReports', 'readonly');
      const store = tx.objectStore('errorReports');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
};

export interface MonthlyReportSnapshot {
  id: string; // e.g. "2026-12"
  year: number;
  month: number;
  completedDays: number;
  studyMinutes: number;
  quizAverage: number;
  extraPracticeCount: number;
  generatedAt: string;
}

export const ReportRepository = {
  async saveSnapshot(snapshot: MonthlyReportSnapshot): Promise<void> {
    await dbTransaction('reports', 'readwrite', (store) => store.put(snapshot));
  },

  async getAllSnapshots(): Promise<MonthlyReportSnapshot[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('reports', 'readonly');
      const store = tx.objectStore('reports');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
};

export const BackupRepository = {
  async buildExportPayload(): Promise<BackupData> {
    const progressRecords = await LearningRepository.getAllProgress();
    const extraPracticeRecords = await LearningRepository.getAllExtraPractice();
    const quizRecords = await QuizRepository.getAllQuizRecords();
    const settings = await SettingsRepository.getSettings();
    const customLessons = await ContentRepository.getAllLessons();
    const errorReports = await ErrorReportRepository.getAllReports();

    const core = {
      schema_version: 2,
      backup_id: `backup_${new Date().toISOString().replace(/[:.]/g, '-')}`,
      exported_at: new Date().toISOString(),
      app_version: '2.0.0',
      progressRecords,
      extraPracticeRecords,
      quizRecords,
      settings,
      customLessons,
      errorReports,
    };

    return {
      ...core,
      checksum: computeChecksum({
        progressRecords: core.progressRecords,
        extraPracticeRecords: core.extraPracticeRecords,
        quizRecords: core.quizRecords,
        settings: core.settings,
      }),
    };
  },

  async createInternalBackup(): Promise<string> {
    const backupData = await BackupRepository.buildExportPayload();
    await dbTransaction('backups', 'readwrite', (store) => store.put(backupData));

    const allBackups = await BackupRepository.getAllBackups();
    if (allBackups.length > 3) {
      allBackups.sort((a, b) => new Date(a.exported_at).getTime() - new Date(b.exported_at).getTime());
      const toDelete = allBackups.slice(0, allBackups.length - 3);
      const db = await openDB();
      const delTx = db.transaction('backups', 'readwrite');
      const delStore = delTx.objectStore('backups');
      for (const b of toDelete) {
        delStore.delete(b.backup_id);
      }
    }

    const latestSettings = await SettingsRepository.getSettings();
    latestSettings.lastBackupDate = new Date().toISOString();
    await SettingsRepository.saveSettings(latestSettings);

    return backupData.backup_id;
  },

  async checkAndRunAutoBackup(): Promise<void> {
    try {
      const settings = await SettingsRepository.getSettings();
      const lastBackup = settings.lastBackupDate;
      const now = Date.now();

      let shouldBackup = false;
      if (!lastBackup) {
        shouldBackup = true;
      } else {
        const lastTime = new Date(lastBackup).getTime();
        const diffDays = (now - lastTime) / (1000 * 60 * 60 * 24);
        if (diffDays >= 7) {
          shouldBackup = true;
        }
      }

      if (shouldBackup) {
        await BackupRepository.createInternalBackup();
      }
    } catch (e) {
      console.error('Auto backup check failed:', e);
    }
  },

  async getAllBackups(): Promise<BackupData[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('backups', 'readonly');
      const store = tx.objectStore('backups');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  validateBackupData(data: any): data is BackupData {
    return Boolean(
      data &&
      typeof data.schema_version === 'number' &&
      Array.isArray(data.progressRecords) &&
      Array.isArray(data.quizRecords || []) &&
      data.settings &&
      typeof data.settings.startDate === 'string'
    );
  },

  async restoreFromBackupData(
    data: BackupData,
    mode: 'merge' | 'replace' = 'merge'
  ): Promise<boolean> {
    if (!BackupRepository.validateBackupData(data)) {
      throw new Error('유효하지 않은 백업 파일 형식입니다.');
    }

    // Create a safety snapshot before restoring
    await BackupRepository.createInternalBackup();

    const migratedSettings: UserSettings = {
      startDate: data.settings.startDate || '2026-12-19',
      gender: data.settings.gender === 'male' ? 'male' : 'female',
      lastBackupDate: data.settings.lastBackupDate,
      lastExternalBackupDate: data.settings.lastExternalBackupDate,
      schemaVersion: 2,
    };

    const db = await openDB();

    if (mode === 'replace') {
      const tx = db.transaction(
        ['progress', 'extraPractice', 'quizzes', 'settings', 'content', 'errorReports'],
        'readwrite'
      );
      return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);

        const progressStore = tx.objectStore('progress');
        progressStore.clear();
        data.progressRecords.forEach((p) => progressStore.put(p));

        const epStore = tx.objectStore('extraPractice');
        epStore.clear();
        (data.extraPracticeRecords || []).forEach((e) => epStore.put(e));

        const quizStore = tx.objectStore('quizzes');
        quizStore.clear();
        (data.quizRecords || []).forEach((q) => quizStore.put(q));

        const settingsStore = tx.objectStore('settings');
        settingsStore.put({ key: 'userSettings', value: migratedSettings });

        const contentStore = tx.objectStore('content');
        contentStore.clear();
        const lessonsToSave = (data.customLessons && data.customLessons.length > 0)
          ? data.customLessons
          : INITIAL_LESSONS;
        lessonsToSave.forEach((l) => contentStore.put(l));

        const erStore = tx.objectStore('errorReports');
        erStore.clear();
        (data.errorReports || []).forEach((er) => erStore.put(er));
      });
    }

    // Merge mode: preserve existing data and merge incoming records without duplicates
    const existingProgress = await LearningRepository.getAllProgress();
    const existingExtra = await LearningRepository.getAllExtraPractice();
    const existingQuizzes = await QuizRepository.getAllQuizRecords();
    const existingReports = await ErrorReportRepository.getAllReports();
    const existingLessons = await ContentRepository.getAllLessons();

    const tx = db.transaction(
      ['progress', 'extraPractice', 'quizzes', 'settings', 'content', 'errorReports'],
      'readwrite'
    );

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);

      const pMap = new Map(existingProgress.map((p) => [p.dayId, p]));
      for (const incoming of data.progressRecords) {
        const cur = pMap.get(incoming.dayId);
        if (!cur) {
          pMap.set(incoming.dayId, incoming);
        } else {
          pMap.set(incoming.dayId, {
            ...cur,
            speakingCompleted: cur.speakingCompleted || incoming.speakingCompleted,
            readingCompleted: cur.readingCompleted || incoming.readingCompleted,
            listeningCompleted: cur.listeningCompleted || incoming.listeningCompleted,
            isCompleted: cur.isCompleted || incoming.isCompleted,
            studySeconds: Math.max(cur.studySeconds || 0, incoming.studySeconds || 0),
            completedAt: cur.completedAt || incoming.completedAt,
            updatedAt: new Date(cur.updatedAt) > new Date(incoming.updatedAt) ? cur.updatedAt : incoming.updatedAt,
          });
        }
      }
      const pStore = tx.objectStore('progress');
      pMap.forEach((p) => pStore.put(p));

      const epMap = new Map(existingExtra.map((e) => [e.id, e]));
      (data.extraPracticeRecords || []).forEach((e) => epMap.set(e.id, e));
      const epStore = tx.objectStore('extraPractice');
      epMap.forEach((e) => epStore.put(e));

      const qMap = new Map(existingQuizzes.map((q) => [q.id, q]));
      (data.quizRecords || []).forEach((q) => qMap.set(q.id, q));
      const qStore = tx.objectStore('quizzes');
      qMap.forEach((q) => qStore.put(q));

      const rMap = new Map(existingReports.map((r) => [r.id, r]));
      (data.errorReports || []).forEach((r) => rMap.set(r.id, r));
      const rStore = tx.objectStore('errorReports');
      rMap.forEach((r) => rStore.put(r));

      const lMap = new Map(existingLessons.map((l) => [l.id, l]));
      (data.customLessons || []).forEach((l) => {
        const cur = lMap.get(l.id);
        if (!cur || (l.version || 1) > (cur.version || 1)) {
          lMap.set(l.id, l);
        }
      });
      const cStore = tx.objectStore('content');
      lMap.forEach((l) => cStore.put(l));

      tx.objectStore('settings').put({ key: 'userSettings', value: migratedSettings });
    });
  },
};
