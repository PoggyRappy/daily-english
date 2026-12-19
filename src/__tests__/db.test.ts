import 'fake-indexeddb/auto';
import { addDays } from '../dates';
import { gradeAnswers } from '../daily';
import {
  addFlag,
  allSessions,
  completeSession,
  dueWords,
  getApiKey,
  getSession,
  learnedWordList,
  listFlags,
  loadSettings,
  recordReview,
  resetDbForTests,
  saveContent,
  saveNewWords,
  saveSettings,
  scheduleReview,
  setApiKey,
} from '../db';
import { validContent } from '../__fixtures__/content';

beforeEach(() => resetDbForTests());

const today = '2026-12-19';

test('故意答錯 2 題：review_words 寫進資料庫、當天變成已完成（步驟 4）', async () => {
  const content = validContent();
  content.questions[0].options = ['A. meticulous', 'B. candid', 'C. noisy', 'D. lazy'];
  await saveContent(today, content);
  await saveNewWords(content.words, today);
  expect(await learnedWordList()).toHaveLength(10);

  const answers = { Q1: 'C', Q2: 'C', Q3: 'A', Q4: 'B', Q5: 'B' } as const;
  const { grade, score } = gradeAnswers(content, answers);
  for (const w of grade.review_words) await scheduleReview(w, today);
  await completeSession(today, answers, grade, score);

  const s = await getSession(today);
  expect(s?.completed).toBe(true);
  expect(s?.score).toBe(3);
  expect((await dueWords(addDays(today, 1))).map((w) => w.key).sort()).toEqual(['candid', 'meticulous']);
  expect(await dueWords(today)).toEqual([]);
});

test('複習排程存進資料庫後，第 1、3、7 天各出現一次（步驟 5）', async () => {
  await saveNewWords(validContent().words, today);
  await scheduleReview('Mitigate', today);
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

test('重複儲存同一個字不會覆蓋原本的學習日期', async () => {
  const words = validContent().words;
  await saveNewWords(words, today);
  await saveNewWords([{ ...words[0], word: 'METICULOUS' }], addDays(today, 1));
  expect(await learnedWordList()).toHaveLength(10);
});

test('每日紀錄依日期排序', async () => {
  await saveContent('2026-12-20', validContent());
  await saveContent('2026-12-18', validContent());
  expect((await allSessions()).map((s) => s.date)).toEqual(['2026-12-18', '2026-12-20']);
});

test('標記有問題、設定與金鑰', async () => {
  await addFlag(today, 'word', 'candid', 'x'.repeat(300));
  await addFlag(today, 'article', 'article', 'title');
  const flags = await listFlags();
  expect(flags.map((f) => f.kind)).toEqual(['article', 'word']);
  expect(flags[1].snippet).toHaveLength(200);

  expect(await loadSettings()).toEqual({ wordsPerDay: 10, c1Ratio: 0.5, reminderTime: '21:00', provider: 'gemini' });
  await saveSettings({ wordsPerDay: 8, c1Ratio: 0.3, reminderTime: '20:30', provider: 'claude' });
  expect(await loadSettings()).toEqual({ wordsPerDay: 8, c1Ratio: 0.3, reminderTime: '20:30', provider: 'claude' });

  expect(await getApiKey('gemini')).toBeNull();
  await setApiKey('gemini', '  AIza-test  ');
  expect(await getApiKey('gemini')).toBe('AIza-test');
  await setApiKey('gemini', '');
  expect(await getApiKey('gemini')).toBeNull();
});
