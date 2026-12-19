// 週報與近期弱點的計算（純函式，方便測試）。
import { addDays } from './dates';
import type { DailyContent, ItemResult } from './schema';

/** 一關的紀錄。一天可以玩很多關；date 是完成的那天（還沒完成時是產生的那天）。 */
export interface SessionRecord {
  id: number; // 第幾關（從 1 開始）
  date: string;
  content: DailyContent | null;
  results: ItemResult[] | null;
  xp: number;
  completed: boolean;
}

/** 答對率（0–100，四捨五入）；沒有題目回傳 null。 */
export function accuracy(results: ItemResult[] | null): number | null {
  if (!results || results.length === 0) return null;
  return Math.round((results.filter((r) => r.correct).length / results.length) * 100);
}

/** 某段期間內答錯的文法點，依次數由多到少。 */
export function wrongGrammarTopics(sessions: SessionRecord[], from: string, to: string): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (!s.completed || s.date < from || s.date > to || !s.content || !s.results) continue;
    for (const r of s.results) {
      if (r.correct || r.kind !== 'grammar') continue;
      const g = s.content.grammar.find((x) => x.id === r.ref);
      if (!g) continue;
      const topic = g.topic.trim().toLowerCase();
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/** 近 7 天（含今天玩過的關卡）答錯的文法點，給出題 AI 參考。 */
export function weakPoints(sessions: SessionRecord[], today: string): string[] {
  return wrongGrammarTopics(sessions, addDays(today, -6), today).map((t) => t.topic);
}

export interface WeeklyReport {
  from: string;
  to: string;
  days: DayStat[]; // 由舊到新，共 7 天
  studyDays: number;
  weekXp: number;
  averageAccuracy: number | null; // 有完成那幾天的平均答對率
  newWords: number;
  topWrongTopics: { topic: string; count: number }[];
}

export interface DayStat {
  date: string;
  completed: boolean; // 這天至少完成一關
  lessons: number; // 完成幾關
  xp: number;
  accuracy: number | null; // 這天所有題目合起來的答對率
  newWords: number;
}

/** 本週 = 今天往回共 7 天。 */
export function weeklyReport(sessions: SessionRecord[], today: string): WeeklyReport {
  const from = addDays(today, -6);
  const days: DayStat[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i);
    const done = sessions.filter((s) => s.completed && s.date === date);
    days.push({
      date,
      completed: done.length > 0,
      lessons: done.length,
      xp: done.reduce((a, s) => a + s.xp, 0),
      accuracy: accuracy(done.flatMap((s) => s.results ?? [])),
      newWords: done.reduce((a, s) => a + (s.content?.words.length ?? 0), 0),
    });
  }
  const done = days.filter((d) => d.completed);
  const accs = done.map((d) => d.accuracy).filter((a): a is number => a !== null);
  return {
    from,
    to: today,
    days,
    studyDays: done.length,
    weekXp: done.reduce((a, d) => a + d.xp, 0),
    averageAccuracy: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null,
    newWords: done.reduce((a, d) => a + d.newWords, 0),
    topWrongTopics: wrongGrammarTopics(sessions, from, today).slice(0, 3),
  };
}

// ---------- 某一天的摘要（首頁點日期時看） ----------

export interface RoundSummary {
  id: number;
  xp: number;
  accuracy: number | null;
  words: { word: string; meaning: string; correct: boolean | null; hinted: boolean }[];
  reviews: { word: string; correct: boolean }[];
  grammar: { topic: string; question: string; correct: boolean | null }[];
}

export interface DaySummary {
  date: string;
  rounds: RoundSummary[];
  xp: number;
  accuracy: number | null;
}

export function daySummary(sessions: SessionRecord[], date: string): DaySummary {
  const done = sessions.filter((s) => s.completed && s.date === date && s.content);
  const rounds = done.map((s): RoundSummary => {
    const results = s.results ?? [];
    const find = (kind: ItemResult['kind'], ref: string) =>
      results.find((r) => r.kind === kind && r.ref.toLowerCase() === ref.toLowerCase());
    return {
      id: s.id,
      xp: s.xp,
      accuracy: accuracy(results),
      words: s.content!.words.map((w) => {
        const r = find('new', w.word);
        return { word: w.word, meaning: w.meaning_zh, correct: r ? r.correct : null, hinted: !!r?.hinted };
      }),
      reviews: results.filter((r) => r.kind === 'review').map((r) => ({ word: r.ref, correct: r.correct })),
      grammar: s.content!.grammar.map((g) => {
        const r = find('grammar', g.id);
        return { topic: g.topic, question: g.question, correct: r ? r.correct : null };
      }),
    };
  });
  return {
    date,
    rounds,
    xp: rounds.reduce((a, r) => a + r.xp, 0),
    accuracy: accuracy(done.flatMap((s) => s.results ?? [])),
  };
}
