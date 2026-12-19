// 本地資料庫（瀏覽器的 IndexedDB）。資料只存在這支手機的這個瀏覽器裡。
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { isProvider, normalizeKey, type Provider } from './ai/providers';
import type { DailyContent, ItemResult, Word } from './schema';
import { afterReview, isDue, startReview, type ReviewState } from './srs';
import type { SessionRecord } from './stats';
import { DEFAULT_SETTINGS, type GenerateSettings } from './validate';

export interface StoredWord {
  key: string; // 小寫的單字
  word: Word;
  learnedDate: string;
  review: ReviewState | null; // 不在複習排程中為 null
  correct: number; // 第一次作答答對的次數
  wrong: number;
}

export type Session = SessionRecord;

export type FlagKind = 'word' | 'grammar';

export interface Flag {
  id?: number;
  date: string;
  kind: FlagKind;
  ref: string;
  snippet: string;
  createdAt: string;
}

interface AppDB extends DBSchema {
  words: { key: string; value: StoredWord; indexes: { learnedDate: string } };
  daily_sessions: { key: string; value: Session };
  flags: { key: number; value: Flag };
  kv: { key: string; value: unknown };
}

const DB_NAME = 'daily-english';
let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<AppDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AppDB>(DB_NAME, 2, {
      upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          const words = db.createObjectStore('words', { keyPath: 'key' });
          words.createIndex('learnedDate', 'learnedDate');
          db.createObjectStore('daily_sessions', { keyPath: 'date' });
          db.createObjectStore('flags', { keyPath: 'id', autoIncrement: true });
          db.createObjectStore('kv');
        } else if (oldVersion < 2) {
          // 第 2 版改了每日內容的格式（拿掉短文）：舊的每日紀錄無法沿用，單字補上答對/答錯次數
          void tx.objectStore('daily_sessions').clear();
          void tx.objectStore('flags').clear();
          void (async () => {
            let cursor = await tx.objectStore('words').openCursor();
            while (cursor) {
              const w = cursor.value as Partial<StoredWord> & StoredWord;
              await cursor.update({ ...w, correct: w.correct ?? 0, wrong: w.wrong ?? 0 });
              cursor = await cursor.continue();
            }
          })();
        }
      },
    });
  }
  return dbPromise;
}

/** 測試用：關閉並刪除資料庫。 */
export async function resetDbForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ---------- 單字 ----------

export async function allWords(): Promise<StoredWord[]> {
  const db = await getDb();
  return db.getAllFromIndex('words', 'learnedDate');
}

/** 出題時要避開的字：已學過的，加上已經產生但還沒學的（例如預先準備好的明天內容）。 */
export async function wordsToAvoid(): Promise<string[]> {
  const db = await getDb();
  const [learned, sessions] = await Promise.all([db.getAll('words'), db.getAll('daily_sessions')]);
  const set = new Set(learned.map((w) => w.word.word));
  for (const s of sessions) for (const w of s.content?.words ?? []) set.add(w.word);
  return [...set];
}

/** 把今天學完的字加進圖鑑，並記錄答對或答錯。 */
export async function saveLearnedWords(words: Word[], today: string, results: ItemResult[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('words', 'readwrite');
  for (const w of words) {
    const key = w.word.toLowerCase().trim();
    const r = results.find((x) => x.kind === 'new' && x.ref.toLowerCase().trim() === key);
    const existing = await tx.store.get(key);
    const base: StoredWord = existing ?? { key, word: w, learnedDate: today, review: null, correct: 0, wrong: 0 };
    await tx.store.put({
      ...base,
      correct: base.correct + (r?.correct ? 1 : 0),
      wrong: base.wrong + (r && !r.correct ? 1 : 0),
      // 答錯：從今天開始排 1、3、7 天複習
      review: r && !r.correct ? startReview(today) : base.review,
    });
  }
  await tx.done;
}

export async function dueWords(today: string): Promise<StoredWord[]> {
  const db = await getDb();
  return (await db.getAll('words')).filter((w) => isDue(w.review, today));
}

/** 複習題作答後：答對往下一階段，答錯從今天重新排。 */
export async function recordReview(word: string, remembered: boolean, today: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('words', 'readwrite');
  const row = await tx.store.get(word.toLowerCase().trim());
  if (row) {
    await tx.store.put({
      ...row,
      correct: row.correct + (remembered ? 1 : 0),
      wrong: row.wrong + (remembered ? 0 : 1),
      review: afterReview(row.review ?? startReview(today), remembered, today),
    });
  }
  await tx.done;
}

// ---------- 每日紀錄 ----------

export async function getSession(date: string): Promise<Session | null> {
  const db = await getDb();
  return (await db.get('daily_sessions', date)) ?? null;
}

export async function allSessions(): Promise<Session[]> {
  const db = await getDb();
  return db.getAll('daily_sessions'); // 依日期（主鍵）排序
}

export async function saveContent(date: string, content: DailyContent): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('daily_sessions', 'readwrite');
  const existing = await tx.store.get(date);
  await tx.store.put(existing ? { ...existing, content } : { date, content, results: null, xp: 0, completed: false });
  await tx.done;
}

/** 關卡完成：存結果並把當天標成已完成。 */
export async function completeSession(date: string, results: ItemResult[], xp: number): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('daily_sessions', 'readwrite');
  const existing = await tx.store.get(date);
  if (!existing) throw new Error(`找不到 ${date} 的學習內容`);
  await tx.store.put({ ...existing, results, xp, completed: true });
  await tx.done;
}

// ---------- 標記有問題 ----------

export async function addFlag(date: string, kind: FlagKind, ref: string, snippet: string): Promise<void> {
  const db = await getDb();
  await db.add('flags', { date, kind, ref, snippet: snippet.slice(0, 200), createdAt: new Date().toISOString() });
}

export async function listFlags(): Promise<Flag[]> {
  const db = await getDb();
  return (await db.getAll('flags')).reverse();
}

// ---------- 設定與金鑰 ----------

export interface AppSettings extends GenerateSettings {
  reminderTime: string; // "HH:MM"
  provider: Provider; // 出題用的 AI 服務
}

export const DEFAULT_APP_SETTINGS: AppSettings = { ...DEFAULT_SETTINGS, reminderTime: '21:00', provider: 'gemini' };

export async function loadSettings(): Promise<AppSettings> {
  const db = await getDb();
  const s = ((await db.get('kv', 'settings')) ?? {}) as Partial<AppSettings>;
  return {
    wordsPerDay: typeof s.wordsPerDay === 'number' ? s.wordsPerDay : DEFAULT_APP_SETTINGS.wordsPerDay,
    c1Ratio: typeof s.c1Ratio === 'number' ? s.c1Ratio : DEFAULT_APP_SETTINGS.c1Ratio,
    reminderTime: typeof s.reminderTime === 'string' ? s.reminderTime : DEFAULT_APP_SETTINGS.reminderTime,
    provider: isProvider(s.provider) ? s.provider : DEFAULT_APP_SETTINGS.provider,
  };
}

export async function saveSettings(s: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('kv', { ...s }, 'settings');
}

/** API 金鑰只存在本機 IndexedDB，不寫進原始碼、不上傳。 */
export async function getApiKey(provider: Provider): Promise<string | null> {
  const db = await getDb();
  const v = await db.get('kv', `apiKey:${provider}`);
  return typeof v === 'string' && v ? v : null;
}

export async function setApiKey(provider: Provider, key: string): Promise<void> {
  const db = await getDb();
  const k = normalizeKey(key);
  if (k) await db.put('kv', k, `apiKey:${provider}`);
  else await db.delete('kv', `apiKey:${provider}`);
}
