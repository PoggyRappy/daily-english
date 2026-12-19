import 'fake-indexeddb/auto';
import { addDays } from '../dates';
import {
  addFlag,
  allSessions,
  allWords,
  completeSession,
  dueWords,
  getApiKey,
  getSession,
  listFlags,
  loadSettings,
  recordReview,
  resetDbForTests,
  saveContent,
  saveLearnedWords,
  saveSettings,
  setApiKey,
  wordsToAvoid,
} from '../db';
import type { ItemResult } from '../schema';
import { validContent } from '../__fixtures__/content';

beforeEach(() => resetDbForTests());

const today = '2026-12-19';

test('完成關卡：答錯的字排入 1、3、7 天複習，當天變成已完成', async () => {
  const content = validContent();
  await saveContent(today, content);
  const results: ItemResult[] = content.words.map((w, i) => ({ kind: 'new', ref: w.word, type: 'cloze', correct: i >= 2 }));
  await saveLearnedWords(content.words, today, results);
  await completeSession(today, results, 100);

  const s = await getSession(today);
  expect(s?.completed).toBe(true);
  expect(s?.xp).toBe(100);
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
  await saveContent(addDays(today, 1), { ...c, words: c.words.slice(5, 7) });
  expect((await wordsToAvoid()).sort()).toEqual(['ambiguous', 'meticulous', 'mitigate', 'ubiquitous']);
});

test('每日紀錄依日期排序', async () => {
  await saveContent('2026-12-20', validContent());
  await saveContent('2026-12-18', validContent());
  expect((await allSessions()).map((s) => s.date)).toEqual(['2026-12-18', '2026-12-20']);
});

test('標記有問題、設定與金鑰', async () => {
  await addFlag(today, 'word', 'candid', 'x'.repeat(300));
  await addFlag(today, 'grammar', 'G1', 'q');
  const flags = await listFlags();
  expect(flags.map((f) => f.kind)).toEqual(['grammar', 'word']);
  expect(flags[1].snippet).toHaveLength(200);

  expect(await loadSettings()).toEqual({ wordsPerDay: 10, c1Ratio: 0.5, reminderTime: '21:00', provider: 'gemini' });
  await saveSettings({ wordsPerDay: 8, c1Ratio: 0.3, reminderTime: '20:30', provider: 'claude' });
  expect(await loadSettings()).toEqual({ wordsPerDay: 8, c1Ratio: 0.3, reminderTime: '20:30', provider: 'claude' });

  await setApiKey('gemini', '  AIza-test  ');
  expect(await getApiKey('gemini')).toBe('AIza-test');
  await setApiKey('gemini', '');
  expect(await getApiKey('gemini')).toBeNull();
});
