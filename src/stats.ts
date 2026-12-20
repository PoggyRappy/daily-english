// 週報與近期弱點的計算（純函式，方便測試）。
import { addDays } from './dates';
import type { Cefr, DailyContent, ItemResult } from './schema';

/** 一關的紀錄。一天可以玩很多關；date 是完成的那天（還沒完成時是產生的那天）。 */
export interface SessionRecord {
  id: number; // 第幾關（從 1 開始）
  date: string;
  content: DailyContent | null;
  results: ItemResult[] | null;
  xp: number;
  completed: boolean;
  difficulty?: number; // 產生這一輪時的難度（舊資料沒有）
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
      if (!g || g.format === 'idiom') continue; // 片語題不算文法點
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
  rounds: number; // 完成幾輪
  reviews: number; // 複習了幾次
  cefr: Partial<Record<Cefr, number>>; // 新單字的程度分布
  difficulty: { from: number; to: number } | null; // 本週第一輪和最後一輪的難度
  perfectRounds: number; // 全對又沒用提示的輪數
  noHintRounds: number;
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
  const rounds = sessions.filter((s) => s.completed && s.date >= from && s.date <= today).sort((a, b) => a.id - b.id);
  const cefr: Partial<Record<Cefr, number>> = {};
  for (const s of rounds) for (const w of s.content?.words ?? []) cefr[w.cefr] = (cefr[w.cefr] ?? 0) + 1;
  const withLevel = rounds.filter((s) => typeof s.difficulty === 'number');
  const noHint = rounds.filter((s) => (s.results ?? []).length > 0 && !(s.results ?? []).some((r) => r.hinted));
  return {
    from,
    to: today,
    rounds: rounds.length,
    reviews: rounds.reduce((a, s) => a + (s.results ?? []).filter((r) => r.kind === 'review').length, 0),
    cefr,
    difficulty: withLevel.length ? { from: withLevel[0].difficulty!, to: withLevel[withLevel.length - 1].difficulty! } : null,
    perfectRounds: noHint.filter((s) => (s.results ?? []).every((r) => r.correct)).length,
    noHintRounds: noHint.length,
    days,
    studyDays: done.length,
    weekXp: done.reduce((a, d) => a + d.xp, 0),
    averageAccuracy: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null,
    newWords: done.reduce((a, d) => a + d.newWords, 0),
    topWrongTopics: wrongGrammarTopics(sessions, from, today).slice(0, 3),
  };
}

// ---------- 和上週比較、徽章、小芽的話 ----------

export interface WeekCompare {
  now: WeeklyReport;
  last: WeeklyReport; // 再往前 7 天
}

export function weekCompare(sessions: SessionRecord[], today: string): WeekCompare {
  return { now: weeklyReport(sessions, today), last: weeklyReport(sessions, addDays(today, -7)) };
}

export interface Badge {
  id: string;
  emoji: string;
  name: string;
  how: string; // 怎麼拿到
  earned: boolean;
}

/** 本週的徽章；streakDays 是目前的連續天數。 */
export function weeklyBadges(r: WeeklyReport, streakDays: number): Badge[] {
  return [
    { id: 'streak7', emoji: '🔥', name: '七日連勝', how: '連續 7 天都有練習', earned: streakDays >= 7 },
    { id: 'allweek', emoji: '🗓️', name: '全勤', how: '這 7 天每天都練習', earned: r.studyDays === 7 },
    { id: 'perfect', emoji: '💯', name: '完美一輪', how: '一輪全對而且沒用提示', earned: r.perfectRounds >= 1 },
    { id: 'nohint', emoji: '🧠', name: '靠自己', how: '3 輪以上沒用提示', earned: r.noHintRounds >= 3 },
    { id: 'words', emoji: '📚', name: '單字收藏家', how: '一週收集 30 個新單字', earned: r.newWords >= 30 },
    { id: 'sharp', emoji: '🎯', name: '神準', how: '至少 3 輪、平均答對率 90% 以上', earned: r.rounds >= 3 && (r.averageAccuracy ?? 0) >= 90 },
    { id: 'grind', emoji: '🏃', name: '勤奮', how: '一週完成 10 輪', earned: r.rounds >= 10 },
  ];
}

/** 小芽對這週的評語（依本週和上週的數據挑一句）。 */
export function weeklyNote(c: WeekCompare, earned: number): string {
  const { now, last } = c;
  if (now.rounds === 0) return last.rounds > 0 ? '這週還沒有一起冒險耶…今天來一輪就好，我在地圖上等你！' : '一起開始第一輪冒險吧！每答對一題我都會幫你加油。';
  const parts: string[] = [];
  if (now.averageAccuracy !== null && last.averageAccuracy !== null) {
    const d = now.averageAccuracy - last.averageAccuracy;
    if (d >= 5) parts.push(`答對率比上週進步了 ${d}%，好厲害！`);
    else if (d <= -5) parts.push(`答對率比上週少了 ${-d}%，可能題目變難了，慢慢來就好。`);
    else parts.push('答對率和上週差不多，很穩定！');
  }
  if (now.difficulty && now.difficulty.to > now.difficulty.from) parts.push('難度也往上升了一級。');
  if (now.rounds > last.rounds && last.rounds > 0) parts.push(`這週多做了 ${now.rounds - last.rounds} 輪。`);
  if (now.studyDays === 7) parts.push('而且天天都有來，太感動了！');
  else if (now.studyDays <= 2) parts.push('下週試著多來幾天，每天一輪也很棒。');
  if (earned > 0) parts.push(`拿到 ${earned} 枚徽章！`);
  if (parts.length === 0) parts.push(`這週完成 ${now.rounds} 輪、收集 ${now.newWords} 個新單字，繼續保持！`);
  return parts.join('');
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
