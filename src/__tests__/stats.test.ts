import type { ItemResult } from '../schema';
import { accuracy, daySummary, weakPoints, weeklyReport, type SessionRecord } from '../stats';
import { validContent } from '../__fixtures__/content';

let nextId = 1;
function lesson(date: string, wrongGrammar: string[], wrongWords: number, completed = true): SessionRecord {
  const content = validContent();
  const results: ItemResult[] = [
    ...content.words.map((w, i) => ({ kind: 'new' as const, ref: w.word, type: 'cloze' as const, correct: i >= wrongWords })),
    ...content.grammar.map((g) => ({ kind: 'grammar' as const, ref: g.id, type: 'grammar' as const, correct: !wrongGrammar.includes(g.id) })),
  ];
  return { id: nextId++, date, content, results: completed ? results : null, xp: completed ? 100 : 0, completed };
}

describe('週報（用假資料手算比對）', () => {
  // G1 = present perfect，G2 = relative clauses；每關 10 字 + 4 文法 = 14 題
  const sessions = [
    lesson('2026-12-10', ['G1', 'G2'], 0), // 超過 7 天，不算
    lesson('2026-12-13', ['G1'], 2), // 11/14
    lesson('2026-12-13', [], 0), // 同一天第 2 關 14/14 → 當天 25/28 = 89%
    lesson('2026-12-15', ['G2'], 0), // 13/14 = 93%
    lesson('2026-12-18', [], 0), // 14/14 = 100%
    lesson('2026-12-19', ['G1'], 0, false), // 未完成：不算
  ];

  test('學習天數、經驗值、平均答對率、新單字數、最常錯的文法點', () => {
    const r = weeklyReport(sessions, '2026-12-19');
    expect(r.from).toBe('2026-12-13');
    expect(r.days.map((d) => d.lessons)).toEqual([2, 0, 1, 0, 0, 1, 0]);
    expect(r.days[0]).toMatchObject({ xp: 200, accuracy: 89, newWords: 20 });
    expect(r.studyDays).toBe(3);
    expect(r.weekXp).toBe(400);
    expect(r.averageAccuracy).toBe(94); // (89 + 93 + 100) / 3 = 94
    expect(r.newWords).toBe(40);
    expect(r.topWrongTopics).toEqual([
      { topic: 'present perfect', count: 1 },
      { topic: 'relative clauses', count: 1 },
    ]);
  });

  test('沒有資料時平均答對率為 null', () => {
    expect(weeklyReport([], '2026-12-19').averageAccuracy).toBeNull();
    expect(accuracy([])).toBeNull();
  });

  test('弱點：近 7 天（含今天）完成的關卡裡答錯的文法點', () => {
    expect(weakPoints(sessions, '2026-12-19')).toEqual(['present perfect', 'relative clauses']);
    expect(weakPoints([...sessions, lesson('2026-12-19', ['G3'], 0)], '2026-12-19')).toContain('passive voice');
  });
});

test('某一天的摘要：每一輪的單字、複習、文法對錯', () => {
  const a = lesson('2026-12-19', ['G1'], 1);
  a.results!.push({ kind: 'review', ref: 'candid', type: 'spell', correct: true });
  a.results![1] = { ...a.results![1], hinted: true };
  const b = lesson('2026-12-19', [], 0);
  const other = lesson('2026-12-18', [], 0);
  const s = daySummary([a, b, other, lesson('2026-12-19', [], 0, false)], '2026-12-19');
  expect(s.rounds.map((r) => r.id)).toEqual([a.id, b.id]);
  expect(s.xp).toBe(200);
  expect(s.rounds[0].words[0]).toMatchObject({ word: 'meticulous', correct: false });
  expect(s.rounds[0].words[1]).toMatchObject({ word: 'ubiquitous', correct: true, hinted: true });
  expect(s.rounds[0].reviews).toEqual([{ word: 'candid', correct: true }]);
  expect(s.rounds[0].grammar[0]).toMatchObject({ topic: 'present perfect', correct: false });
  expect(daySummary([a], '2026-12-17').rounds).toEqual([]);
});
