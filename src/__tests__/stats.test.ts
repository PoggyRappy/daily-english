import type { ItemResult } from '../schema';
import { accuracy, weakPoints, weeklyReport, type SessionRecord } from '../stats';
import { validContent } from '../__fixtures__/content';

function session(date: string, wrongGrammar: string[], wrongWords: number, completed = true): SessionRecord {
  const content = validContent();
  const results: ItemResult[] = [
    ...content.words.map((w, i) => ({ kind: 'new' as const, ref: w.word, type: 'cloze' as const, correct: i >= wrongWords })),
    ...content.grammar.map((g) => ({ kind: 'grammar' as const, ref: g.id, type: 'grammar' as const, correct: !wrongGrammar.includes(g.id) })),
  ];
  return { date, content, results, xp: completed ? 100 : 0, completed };
}

describe('週報（用假資料手算比對）', () => {
  // G1 = present perfect，G2 = relative clauses；每天 12 題
  const sessions = [
    session('2026-12-10', ['G1', 'G2'], 0), // 超過 7 天，不算
    session('2026-12-13', ['G1'], 2), // 9/12 = 75%
    session('2026-12-15', ['G2'], 0), // 11/12 = 92%
    session('2026-12-18', [], 0), // 12/12 = 100%
    session('2026-12-19', ['G1'], 0, false), // 未完成：不算天數，但錯題仍計入
  ];

  test('學習天數、經驗值、平均答對率、新單字數、最常錯的文法點', () => {
    const r = weeklyReport(sessions, '2026-12-19');
    expect(r.from).toBe('2026-12-13');
    expect(r.days.map((d) => d.completed)).toEqual([true, false, true, false, false, true, false]);
    expect(r.studyDays).toBe(3);
    expect(r.weekXp).toBe(300);
    expect(r.averageAccuracy).toBe(89); // (75 + 92 + 100) / 3 = 89
    expect(r.newWords).toBe(30);
    expect(r.topWrongTopics).toEqual([
      { topic: 'present perfect', count: 2 },
      { topic: 'relative clauses', count: 1 },
    ]);
  });

  test('沒有資料時平均答對率為 null', () => {
    expect(weeklyReport([], '2026-12-19').averageAccuracy).toBeNull();
    expect(accuracy([])).toBeNull();
  });

  test('弱點：近 7 天（不含今天）答錯的文法點', () => {
    expect(weakPoints(sessions, '2026-12-19')).toEqual(['present perfect', 'relative clauses']);
  });
});
