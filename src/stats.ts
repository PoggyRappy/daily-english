// 週報與近期弱點的計算（純函式，方便測試）。
import { addDays } from './dates';
import type { DailyContent, GradeResult } from './schema';

export interface SessionRecord {
  date: string;
  content: DailyContent | null;
  grade: GradeResult | null;
  score: number | null; // 答對題數
  completed: boolean;
}

/** 某段期間內答錯的文法點，依次數由多到少。 */
export function wrongGrammarTopics(sessions: SessionRecord[], from: string, to: string): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (s.date < from || s.date > to || !s.content || !s.grade) continue;
    for (const r of s.grade.results) {
      if (r.correct) continue;
      const q = s.content.questions.find((x) => x.id === r.id);
      if (!q || q.type !== 'grammar') continue;
      const topic = q.topic.trim().toLowerCase();
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** 近 7 天（不含今天）答錯的題型或文法點，給出題 AI 參考。 */
export function weakPoints(sessions: SessionRecord[], today: string): string[] {
  const from = addDays(today, -7);
  const to = addDays(today, -1);
  const topics = wrongGrammarTopics(sessions, from, to).map((t) => t.topic);
  const readingWrong = sessions.some(
    (s) =>
      s.date >= from &&
      s.date <= to &&
      s.grade?.results.some((r) => !r.correct && s.content?.questions.find((q) => q.id === r.id)?.type === 'reading'),
  );
  if (readingWrong) topics.push('reading comprehension');
  return topics;
}

export interface WeeklyReport {
  from: string;
  to: string;
  studyDays: number;
  averageScore: number | null; // 每天答對題數的平均，四捨五入到小數一位
  topWrongTopics: { topic: string; count: number }[];
}

/** 本週 = 今天往回共 7 天。 */
export function weeklyReport(sessions: SessionRecord[], today: string): WeeklyReport {
  const from = addDays(today, -6);
  const inWeek = sessions.filter((s) => s.date >= from && s.date <= today && s.completed);
  const scores = inWeek.map((s) => s.score).filter((x): x is number => x !== null);
  const averageScore = scores.length
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
    : null;
  return {
    from,
    to: today,
    studyDays: inWeek.length,
    averageScore,
    topWrongTopics: wrongGrammarTopics(sessions, from, today).slice(0, 3),
  };
}
