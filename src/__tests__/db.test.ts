import 'fake-indexeddb/auto';
import { addDays } from '../dates';
import {
  addFlag,
  backupError,
  clearRecords,
  exportBackup,
  importBackup,
  addLesson,
  allSessions,
  allWords,
  completeLesson,
  dueWords,
  getApiKey,
  getDb,
  getLesson,
  listFlags,
  loadSettings,
  recordReview,
  pendingLesson,
  resetDbForTests,
  saveLearnedWords,
  saveSettings,
  setApiKey,
  wordsToAvoid,
} from '../db';
import type { ItemResult } from '../schema';
import { validContent } from '../__fixtures__/content';

beforeEach(() => resetDbForTests());

const today = '2026-12-19';

test('完成關卡：答錯的字排入 1、3、7 天複習，關卡變成已完成', async () => {
  const content = validContent();
  const { id } = await addLesson(content, '2026-12-18');
  const results: ItemResult[] = content.words.map((w, i) => ({ kind: 'new', ref: w.word, type: 'cloze', correct: i >= 2 }));
  await saveLearnedWords(content.words, today, results);
  await completeLesson(id, today, results, 100);

  const s = await getLesson(id);
  expect(s).toMatchObject({ completed: true, xp: 100, date: today }); // 日期記成完成那天
  expect(await pendingLesson()).toBeNull();
  const words = await allWords();
  expect(words).toHaveLength(10);
  expect(words.find((w) => w.key === 'meticulous')).toMatchObject({ correct: 0, wrong: 1 });
  expect(words.find((w) => w.key === 'candid')).toMatchObject({ correct: 1, wrong: 0, review: null });
  expect((await dueWords(addDays(today, 1))).map((w) => w.key).sort()).toEqual(['meticulous', 'ubiquitous']);
});

test('複習排程：第 1、3、7 天各出現一次', async () => {
  const content = validContent();
  await saveLearnedWords(content.words, today, [{ kind: 'new', ref: 'mitigate', type: 'spell', correct: false }]);
  const shownOn: number[] = [];
  for (let day = 0; day <= 10; day++) {
    const d = addDays(today, day);
    for (const w of await dueWords(d)) {
      shownOn.push(day);
      await recordReview(w.key, true, d);
    }
  }
  expect(shownOn).toEqual([1, 3, 7]);
});

test('出題要避開：已學過的字 + 已產生但還沒學的字', async () => {
  const c = validContent();
  await saveLearnedWords(c.words.slice(0, 2), today, []);
  await addLesson({ ...c, words: c.words.slice(5, 7) }, today);
  expect((await wordsToAvoid()).sort()).toEqual(['ambiguous', 'meticulous', 'mitigate', 'ubiquitous']);
});

test('一天可以玩很多關：關卡編號遞增，還沒玩的那關就是下一關', async () => {
  const a = await addLesson(validContent(), today);
  await completeLesson(a.id, today, [], 20);
  const b = await addLesson(validContent(), today);
  expect([a.id, b.id]).toEqual([1, 2]);
  expect((await pendingLesson())?.id).toBe(2);
  expect((await allSessions()).map((s) => s.date)).toEqual([today, today]);
});

test('舊設定只有 C1 比例：換成最接近的難度', async () => {
  const db = await getDb();
  await db.put('kv', { wordsPerDay: 10, c1Ratio: 0.7, reminderTime: '21:00', provider: 'gemini' }, 'settings');
  expect(await loadSettings()).toMatchObject({ difficulty: 4, c1Ratio: 0.7, autoDifficulty: true });
});

test('從第 2 版升級：舊的每日紀錄依日期轉成第 1、2… 關', async () => {
  await resetDbForTests();
  const { openDB } = await import('idb');
  const old = await openDB('daily-english', 2, {
    upgrade(db) {
      db.createObjectStore('words', { keyPath: 'key' }).createIndex('learnedDate', 'learnedDate');
      db.createObjectStore('daily_sessions', { keyPath: 'date' });
      db.createObjectStore('flags', { keyPath: 'id', autoIncrement: true });
      db.createObjectStore('kv');
    },
  });
  await old.put('daily_sessions', { date: '2026-12-18', content: validContent(), results: [], xp: 50, completed: true });
  await old.put('daily_sessions', { date: '2026-12-17', content: validContent(), results: [], xp: 30, completed: true });
  old.close();
  const sessions = await allSessions();
  expect(sessions.map((s) => [s.id, s.date, s.xp])).toEqual([
    [1, '2026-12-17', 30],
    [2, '2026-12-18', 50],
  ]);
  expect([...(await getDb()).objectStoreNames]).not.toContain('daily_sessions');
});

test('標記有問題、設定與金鑰', async () => {
  await addFlag(today, 'word', 'candid', 'x'.repeat(300));
  await addFlag(today, 'grammar', 'G1', 'q');
  const flags = await listFlags();
  expect(flags.map((f) => f.kind)).toEqual(['grammar', 'word']);
  expect(flags[1].snippet).toHaveLength(200);

  expect(await loadSettings()).toEqual({
    wordsPerDay: 10, c1Ratio: 0.5, reminderTime: '21:00', provider: 'gemini', difficulty: 3, autoDifficulty: true,
    sound: true, vibrate: true, autoSpeak: true, roundSize: 10,
  });
  await saveSettings({ wordsPerDay: 8, c1Ratio: 0, reminderTime: '20:30', provider: 'claude', difficulty: 2, autoDifficulty: false, sound: false, vibrate: true, autoSpeak: false, roundSize: 20 });
  // C1 比例跟著難度走
  expect(await loadSettings()).toEqual({
    wordsPerDay: 8, c1Ratio: 0.3, reminderTime: '20:30', provider: 'claude', difficulty: 2, autoDifficulty: false,
    sound: false, vibrate: true, autoSpeak: false, roundSize: 20,
  });

  await setApiKey('gemini', '  AIza-test  ');
  expect(await getApiKey('gemini')).toBe('AIza-test');
  await setApiKey('gemini', '');
  expect(await getApiKey('gemini')).toBeNull();
});

test('備份：匯出再匯入可還原紀錄，不含 API 金鑰；清除紀錄保留設定與金鑰', async () => {
  const c = validContent();
  const l = await addLesson(c, today);
  await completeLesson(l.id, today, [], 40);
  await saveLearnedWords(c.words.slice(0, 2), today, []);
  await addFlag(today, 'word', 'candid', 'x');
  await setApiKey('gemini', 'AIza-secret');
  const backup = await exportBackup();
  expect(JSON.stringify(backup)).not.toContain('AIza-secret');
  expect(backupError(backup)).toBeNull();
  expect(backupError({ app: 'other' })).toContain('不是');

  await clearRecords();
  expect(await allSessions()).toEqual([]);
  expect(await allWords()).toEqual([]);
  expect(await getApiKey('gemini')).toBe('AIza-secret');

  await importBackup(JSON.parse(JSON.stringify(backup)));
  expect((await allSessions()).map((s) => s.xp)).toEqual([40]);
  expect(await allWords()).toHaveLength(2);
  expect(await listFlags()).toHaveLength(1);
});
