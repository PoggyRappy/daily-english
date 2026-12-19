import type { GradeResult } from '../schema';
import { weakPoints, weeklyReport, type SessionRecord } from '../stats';
import { validContent } from '../__fixtures__/content';

function session(date: string, wrongIds: string[], completed = true): SessionRecord {
  const content = validContent();
  const grade: GradeResult = {
    results: content.questions.map((q) => ({
      id: q.id,
      correct: !wrongIds.includes(q.id),
      user_answer: '',
      answer: q.answer,
      feedback_en: '',
      feedback_zh: '',
    })),
    score: '',
    review_words: [],
  };
  return { date, content, grade, score: 5 - wrongIds.length, completed };
}

describe('週報（步驟 7，用假資料手算比對）', () => {
  // 題目 topic：Q1 = present perfect，Q2/Q3 = relative clauses，Q4/Q5 = 閱讀
  const sessions = [
    session('2026-12-10', ['Q1', 'Q2', 'Q3']), // 超過 7 天，不算
    session('2026-12-13', ['Q1']), // 本週第一天
    session('2026-12-15', ['Q2', 'Q3', 'Q4']),
    session('2026-12-18', []),
    session('2026-12-19', ['Q1', 'Q5'], false), // 未完成：不算學習天數，但錯題仍計入
  ];

  test('學習天數、平均分數、最常錯的文法點', () => {
    const r = weeklyReport(sessions, '2026-12-19');
    expect(r.from).toBe('2026-12-13');
    expect(r.studyDays).toBe(3); // 12/13、12/15、12/18
    expect(r.averageScore).toBe(3.7); // (4 + 2 + 5) / 3 = 3.67
    expect(r.topWrongTopics).toEqual([
      { topic: 'present perfect', count: 2 }, // 12/13 Q1、12/19 Q1
      { topic: 'relative clauses', count: 2 }, // 12/15 Q2、Q3
    ]);
  });

  test('沒有資料時平均分數為 null', () => {
    expect(weeklyReport([], '2026-12-19').averageScore).toBeNull();
  });

  test('弱點：近 7 天（不含今天）的文法點與閱讀', () => {
    expect(weakPoints(sessions, '2026-12-19')).toEqual([
      'relative clauses',
      'present perfect',
      'reading comprehension',
    ]);
  });
});
