// 本地資料庫（瀏覽器的 IndexedDB）。資料只存在這支手機的這個瀏覽器裡。
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { isProvider, normalizeKey, type Provider } from './ai/providers';
import type { DailyContent, ItemResult, Word } from './schema';
import { afterReview, isDue, startReview, type ReviewState } from './srs';
import type { SessionRecord } from './stats';
import { C1_BY_DIFFICULTY } from './game';
import { DEFAULT_LOOK, type MascotLook } from './look';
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
  daily_sessions: { key: string; value: Session }; // 第 2 版的舊資料，第 3 版起不再使用
  lessons: { key: number; value: Session };
  flags: { key: number; value: Flag };
  kv: { key: string; value: unknown };
}

const DB_NAME = 'daily-english';
let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<AppDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AppDB>(DB_NAME, 3, {
      upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          const words = db.createObjectStore('words', { keyPath: 'key' });
          words.createIndex('learnedDate', 'learnedDate');
          db.createObjectStore('daily_sessions', { keyPath: 'date' });
          db.createObjectStore('flags', { keyPath: 'id', autoIncrement: true });
          db.createObjectStore('kv');
        }
        if (oldVersion >= 1 && oldVersion < 2) {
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
        if (oldVersion < 3) {
          // 第 3 版：一天可以玩很多關，改成以「第幾關」為主鍵；舊的每日紀錄依日期轉成第 1、2、3… 關
          db.createObjectStore('lessons', { keyPath: 'id' });
          if (oldVersion >= 1) {
            void (async () => {
              const old = (await tx.objectStore('daily_sessions').getAll()) as Omit<Session, 'id'>[];
              const lessons = tx.objectStore('lessons');
              let id = 1;
              for (const s of old) if (s.content) await lessons.put({ ...s, id: id++ });
              db.deleteObjectStore('daily_sessions');
            })();
          }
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
  const [learned, sessions] = await Promise.all([db.getAll('words'), db.getAll('lessons')]);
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

// ---------- 關卡 ----------

/** 全部關卡，依關卡編號排序。 */
export async function allSessions(): Promise<Session[]> {
  const db = await getDb();
  return db.getAll('lessons');
}

export async function getLesson(id: number): Promise<Session | null> {
  const db = await getDb();
  return (await db.get('lessons', id)) ?? null;
}

/** 已經產生、還沒完成的下一關（有好幾套時取最早的）。 */
export async function pendingLesson(): Promise<Session | null> {
  return (await allSessions()).find((s) => !s.completed && s.content) ?? null;
}

/** 存一關新的題目，回傳它的紀錄。 */
export async function addLesson(content: DailyContent, today: string, difficulty?: number): Promise<Session> {
  const db = await getDb();
  const tx = db.transaction('lessons', 'readwrite');
  const last = await tx.store.openCursor(null, 'prev');
  const lesson: Session = { id: (last?.value.id ?? 0) + 1, date: today, content, results: null, xp: 0, completed: false, difficulty };
  await tx.store.put(lesson);
  await tx.done;
  return lesson;
}

/** 更新一套題目（例如出過的題目從 queue 拿掉）。 */
export async function putLesson(lesson: Session): Promise<void> {
  const db = await getDb();
  await db.put('lessons', lesson);
}

export async function deleteLesson(id: number): Promise<void> {
  const db = await getDb();
  await db.delete('lessons', id);
}

/** 存一輪做完的紀錄（編號接在最後面），回傳它的編號。 */
export async function addCompletedRound(
  content: DailyContent,
  today: string,
  results: ItemResult[],
  xp: number,
  difficulty?: number,
): Promise<number> {
  const db = await getDb();
  const tx = db.transaction('lessons', 'readwrite');
  const last = await tx.store.openCursor(null, 'prev');
  const id = (last?.value.id ?? 0) + 1;
  await tx.store.put({ id, date: today, content, results, xp, completed: true, difficulty });
  await tx.done;
  return id;
}

/** 關卡完成：存結果、經驗值，日期記成完成的那天。 */
export async function completeLesson(id: number, today: string, results: ItemResult[], xp: number): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('lessons', 'readwrite');
  const existing = await tx.store.get(id);
  if (!existing) throw new Error(`找不到第 ${id} 關`);
  await tx.store.put({ ...existing, date: today, results, xp, completed: true });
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
  difficulty: number; // 1–5；c1Ratio 跟著它走
  autoDifficulty: boolean; // 依答對率自動調整難度
  sound: boolean; // 答題音效
  vibrate: boolean; // 答題震動
  autoSpeak: boolean; // 答完題自動念單字和例句
  roundSize: number; // 每輪出幾題（5、10、20、30）；一套題目沒出完的留到下一輪
}

/** 每輪題數的選項。 */
export const ROUND_SIZES = [5, 10, 20, 30];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  ...DEFAULT_SETTINGS,
  reminderTime: '21:00',
  provider: 'gemini',
  difficulty: 3,
  autoDifficulty: true,
  sound: true,
  vibrate: true,
  autoSpeak: true,
  roundSize: 10,
};

/** 舊設定只有 C1 比例：換成最接近的難度。 */
function difficultyFromRatio(r: number): number {
  let best = 0;
  C1_BY_DIFFICULTY.forEach((v, i) => {
    if (Math.abs(v - r) < Math.abs(C1_BY_DIFFICULTY[best] - r)) best = i;
  });
  return best + 1;
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await getDb();
  const s = ((await db.get('kv', 'settings')) ?? {}) as Partial<AppSettings>;
  const difficulty =
    typeof s.difficulty === 'number' && s.difficulty >= 1 && s.difficulty <= 5
      ? Math.round(s.difficulty)
      : typeof s.c1Ratio === 'number'
        ? difficultyFromRatio(s.c1Ratio)
        : DEFAULT_APP_SETTINGS.difficulty;
  return {
    wordsPerDay: typeof s.wordsPerDay === 'number' ? s.wordsPerDay : DEFAULT_APP_SETTINGS.wordsPerDay,
    c1Ratio: C1_BY_DIFFICULTY[difficulty - 1],
    difficulty,
    autoDifficulty: typeof s.autoDifficulty === 'boolean' ? s.autoDifficulty : DEFAULT_APP_SETTINGS.autoDifficulty,
    sound: typeof s.sound === 'boolean' ? s.sound : DEFAULT_APP_SETTINGS.sound,
    vibrate: typeof s.vibrate === 'boolean' ? s.vibrate : DEFAULT_APP_SETTINGS.vibrate,
    autoSpeak: typeof s.autoSpeak === 'boolean' ? s.autoSpeak : DEFAULT_APP_SETTINGS.autoSpeak,
    roundSize: ROUND_SIZES.includes(s.roundSize as number) ? (s.roundSize as number) : DEFAULT_APP_SETTINGS.roundSize,
    reminderTime: typeof s.reminderTime === 'string' ? s.reminderTime : DEFAULT_APP_SETTINGS.reminderTime,
    provider: isProvider(s.provider) ? s.provider : DEFAULT_APP_SETTINGS.provider,
  };
}

export async function saveSettings(s: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('kv', { ...s, c1Ratio: C1_BY_DIFFICULTY[s.difficulty - 1] }, 'settings');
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

// ---------- 備份 ----------

/** 備份檔的格式。不含 API 金鑰。 */
// ---------- 小芽外觀、連續保護 ----------

export async function loadLook(): Promise<MascotLook> {
  const db = await getDb();
  const v = (await db.get('kv', 'look')) as Partial<MascotLook> | undefined;
  return { ...DEFAULT_LOOK, ...(v ?? {}) };
}

export async function saveLook(look: MascotLook): Promise<void> {
  const db = await getDb();
  await db.put('kv', { ...look }, 'look');
}

export async function loadFreezes(): Promise<string[]> {
  const db = await getDb();
  const v = await db.get('kv', 'freezes');
  return Array.isArray(v) ? (v as string[]) : [];
}

export async function addFreeze(date: string): Promise<void> {
  const db = await getDb();
  const list = await loadFreezes();
  if (!list.includes(date)) await db.put('kv', [...list, date].sort(), 'freezes');
}

export interface Backup {
  app: 'DE';
  version: 3;
  exportedAt: string;
  settings: AppSettings;
  words: StoredWord[];
  lessons: Session[];
  flags: Flag[];
  look?: MascotLook;
  freezes?: string[];
}

export async function exportBackup(): Promise<Backup> {
  const db = await getDb();
  const [settings, words, lessons, flags, look, freezes] = await Promise.all([
    loadSettings(),
    db.getAll('words'),
    db.getAll('lessons'),
    db.getAll('flags'),
    loadLook(),
    loadFreezes(),
  ]);
  return { app: 'DE', version: 3, exportedAt: new Date().toISOString(), settings, words, lessons, flags, look, freezes };
}

/** 檢查備份檔的內容，有問題回傳原因。 */
export function backupError(data: unknown): string | null {
  const b = data as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== 'DE') return '這不是 DE 的備份檔。';
  if (b.version !== 3) return '備份檔的版本不支援。';
  if (!Array.isArray(b.words) || !Array.isArray(b.lessons) || !Array.isArray(b.flags)) return '備份檔內容不完整。';
  if (b.words.some((w) => typeof w?.key !== 'string' || !w.word)) return '備份檔裡的單字資料有誤。';
  if (b.lessons.some((l) => typeof l?.id !== 'number' || typeof l.date !== 'string')) return '備份檔裡的練習紀錄有誤。';
  return null;
}

/** 用備份取代目前的學習紀錄和設定（API 金鑰保留不動）。 */
export async function importBackup(data: Backup): Promise<void> {
  const err = backupError(data);
  if (err) throw new Error(err);
  const db = await getDb();
  const tx = db.transaction(['words', 'lessons', 'flags', 'kv'], 'readwrite');
  await Promise.all([tx.objectStore('words').clear(), tx.objectStore('lessons').clear(), tx.objectStore('flags').clear()]);
  for (const w of data.words) await tx.objectStore('words').put(w);
  for (const l of data.lessons) await tx.objectStore('lessons').put(l);
  for (const f of data.flags) await tx.objectStore('flags').put(f);
  if (data.settings) await tx.objectStore('kv').put({ ...data.settings }, 'settings');
  if (data.look) await tx.objectStore('kv').put({ ...data.look }, 'look');
  await tx.objectStore('kv').put(Array.isArray(data.freezes) ? [...data.freezes] : [], 'freezes');
  await tx.done;
}

/** 清除所有學習紀錄（單字、練習、回報）；設定和 API 金鑰保留。 */
export async function clearRecords(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['words', 'lessons', 'flags', 'kv'], 'readwrite');
  await Promise.all([tx.objectStore('words').clear(), tx.objectStore('lessons').clear(), tx.objectStore('flags').clear()]);
  await tx.objectStore('kv').delete('freezes');
  await tx.done;
}
