// 週報與近期弱點的計算（純函式，方便測試）。
import { addDays } from './dates';
import type { Exercise } from './lesson';
import type { Cefr, DailyContent, ItemResult } from './schema';

/**
 * 一關的紀錄。一天可以玩很多關；date 是完成的那天（還沒完成時是產生的那天）。
 * 還沒完成的是 AI 準備好的一套題目；完成的是玩過的一輪（題數照設定，可能來自一套或兩套）。
 */
export interface SessionRecord {
  id: number; // 第幾關（從 1 開始）
  date: string;
  content: DailyContent | null;
  results: ItemResult[] | null;
  xp: number;
  completed: boolean;
  difficulty?: number; // 產生這一輪時的難度（舊資料沒有）
  queue?: Exercise[]; // 還沒完成的一套：組好、還沒出過的題目（第一次練到這套時才組）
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

/**
 * 近 7 天答錯、而且最近一次還是答錯的文法點，最多 2 個，給出題 AI 加強。
 * 最近一次答對就算克服了，不再列入，避免同一個文法點每輪一直出現。
 */
export function weakPoints(sessions: SessionRecord[], today: string): string[] {
  const from = addDays(today, -6);
  const last = new Map<string, boolean>(); // 文法點 → 最近一次是否答對
  const done = sessions.filter((s) => s.completed && s.date >= from && s.date <= today).sort((a, b) => a.id - b.id);
  for (const s of done) {
    for (const r of s.results ?? []) {
      if (r.kind !== 'grammar') continue;
      const g = s.content?.grammar.find((x) => x.id === r.ref);
      if (!g || g.format === 'idiom') continue;
      last.set(g.topic.trim().toLowerCase(), r.correct);
    }
  }
  return wrongGrammarTopics(sessions, from, today)
    .map((t) => t.topic)
    .filter((t) => last.get(t) === false)
    .slice(0, 2);
}

/**
 * 最近 n 套考過的文法點（不含片語），請 AI 換別的點出題。
 * 包含已經準備好、還沒玩的套，預先準備的幾套之間才不會考一樣的點。
 * 玩過的一輪是從套裡切出來的，題目和原本的套重複，所以只算帶來新文法點的紀錄，
 * 不然最近幾筆都是同一套切出來的輪，回看的範圍會變得太短。
 */
export function recentTopics(sessions: SessionRecord[], n = 4): string[] {
  const newest = sessions.filter((s) => s.content).sort((a, b) => b.id - a.id);
  const set = new Set<string>();
  let counted = 0;
  for (const s of newest) {
    if (counted >= n) break;
    const topics = s.content!.grammar.filter((g) => g.format !== 'idiom').map((g) => g.topic.trim().toLowerCase());
    if (!topics.some((t) => !set.has(t))) continue;
    topics.forEach((t) => set.add(t));
    counted++;
  }
  return [...set];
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
  icon: string; // icons.tsx 的圖示名稱
  name: string;
  how: string; // 怎麼拿到
  earned: boolean;
}

/** 本週的徽章；streakDays 是目前的連續天數。 */
export function weeklyBadges(r: WeeklyReport, streakDays: number): Badge[] {
  return [
    { id: 'streak7', icon: 'flame', name: '七日連勝', how: '連續 7 天都有練習', earned: streakDays >= 7 },
    { id: 'allweek', icon: 'calendar', name: '全勤', how: '這 7 天每天都練習', earned: r.studyDays === 7 },
    { id: 'perfect', icon: 'hundred', name: '完美一輪', how: '一輪全對而且沒用提示', earned: r.perfectRounds >= 1 },
    { id: 'nohint', icon: 'brain', name: '靠自己', how: '3 輪以上沒用提示', earned: r.noHintRounds >= 3 },
    { id: 'words', icon: 'books', name: '單字收藏家', how: '一週收集 30 個新單字', earned: r.newWords >= 30 },
    { id: 'sharp', icon: 'target', name: '神準', how: '至少 3 輪、平均答對率 90% 以上', earned: r.rounds >= 3 && (r.averageAccuracy ?? 0) >= 90 },
    { id: 'grind', icon: 'shoe', name: '勤奮', how: '一週完成 10 輪', earned: r.rounds >= 10 },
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

// ---------- 個人檔案（點頭像看） ----------

export interface ProfileStats {
  firstDate: string | null; // 第一次練習的日期
  daysTogether: number; // 從第一次練習到今天共幾天
  studyDays: number;
  rounds: number;
  words: number;
  mastered: number;
  longestStreak: number;
  bestDay: { date: string; xp: number } | null;
  favourite: { word: string; correct: number } | null; // 答對最多次的字
}

export function profileStats(
  sessions: SessionRecord[],
  words: { word: { word: string }; correct: number; mastered: boolean }[],
  today: string,
): ProfileStats {
  const done = sessions.filter((s) => s.completed);
  const dates = [...new Set(done.map((s) => s.date))].sort();
  let longest = 0;
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    run = i > 0 && addDays(dates[i - 1], 1) === dates[i] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const byDay = new Map<string, number>();
  for (const s of done) byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.xp);
  let best: { date: string; xp: number } | null = null;
  for (const [date, xp] of byDay) if (!best || xp > best.xp) best = { date, xp };
  const fav = [...words].sort((a, b) => b.correct - a.correct)[0];
  const first = dates[0] ?? null;
  const span = first ? Math.round((new Date(`${today}T12:00`).getTime() - new Date(`${first}T12:00`).getTime()) / 86400000) + 1 : 0;
  return {
    firstDate: first,
    daysTogether: span,
    studyDays: dates.length,
    rounds: done.length,
    words: words.length,
    mastered: words.filter((w) => w.mastered).length,
    longestStreak: longest,
    bestDay: best,
    favourite: fav && fav.correct > 0 ? { word: fav.word.word, correct: fav.correct } : null,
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
