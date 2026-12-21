// 一輪的題數照設定（5、10、20、30 題）：AI 準備的一套題目通常比一輪多，
// 沒出到的題目存在那一套的 queue 裡，下一輪先出；不夠一輪就從下一套接著出。
import { addCompletedRound, allSessions, deleteLesson, dueWords, putLesson, saveLearnedWords, recordReview, type Session } from './db';
import { buildLesson, type Exercise, type Rng } from './lesson';
import { generateNext } from './prepare';
import type { DailyContent, Grammar, ItemResult, LessonTheme, Word } from './schema';

/** 套裡的題目：還沒組過就組好存起來（複習字避開其他套已經排進去的）。 */
async function ensureQueue(set: Session, today: string, rng: Rng): Promise<Exercise[]> {
  if (set.queue) return set.queue;
  const others = (await allSessions()).filter((s) => s.id !== set.id && !s.completed);
  const queuedReview = new Set(
    others.flatMap((s) => (s.queue ?? []).filter((e) => e.kind === 'review').map((e) => e.ref.toLowerCase())),
  );
  const due = (await dueWords(today)).map((w) => w.word).filter((w) => !queuedReview.has(w.word.toLowerCase()));
  const c = set.content!;
  const queue = buildLesson(c.words, c.grammar, due, rng, c.themes ?? []).map((e) => ({
    ...e,
    id: `${set.id}:${e.id}`, // 跨兩套時 id 才不會撞（例如兩套都有 grammar:g1）
    lessonId: set.id,
  }));
  await putLesson({ ...set, queue });
  return queue;
}

/** 組出這一輪的題目，剛好 size 題：先出上一輪留下的，不夠再從下一套接（沒有就請 AI 產生）。 */
export async function nextRound(size: number, today: string, rng: Rng = Math.random): Promise<Exercise[]> {
  const out: Exercise[] = [];
  const rest: Exercise[] = []; // 用到的套裡，這一輪還輪不到的題目
  const used = new Set<number>();
  while (out.length < size) {
    let set = (await allSessions()).find((s) => !s.completed && s.content && !used.has(s.id));
    if (!set) set = await generateNext();
    used.add(set.id);
    const queue = await ensureQueue(set, today, rng);
    if (queue.length === 0) {
      await deleteLesson(set.id); // 空的一套（不該發生），丟掉換下一套
      continue;
    }
    const take = queue.slice(0, size - out.length);
    out.push(...take);
    rest.push(...queue.slice(take.length));
  }
  return mixRound(out, rest);
}

const isIdiom = (e: Exercise) => e.type === 'idiom';
const isGrammar = (e: Exercise) => e.kind === 'grammar' && e.type !== 'idiom';

/**
 * 每輪至少要有 1 題片語、1 題文法：這一輪沒有的話，從同一套後面拉一題上來，
 * 換掉這一輪靠後面的一題單字（被換掉的那題還在套裡，下一輪先出）。
 */
export function mixRound(round: Exercise[], rest: Exercise[]): Exercise[] {
  const out = [...round];
  const pool = [...rest];
  for (const want of [isIdiom, isGrammar]) {
    if (out.some(want)) continue;
    const pick = pool.find(want);
    if (!pick) continue;
    // 放在後半段、前一題不是文法題的位置，避免文法題連在一起
    const g = (k: number) => out[k]?.kind === 'grammar';
    let i = out.length - 1;
    while (i > 0 && (g(i) || g(i - 1) || g(i + 1))) i--;
    if (i <= 0) i = out.findLastIndex((e) => e.kind !== 'grammar'); // 找不到不相鄰的位置，就放在最後一題單字
    if (i <= 0) continue;
    out[i] = pick;
    pool.splice(pool.indexOf(pick), 1);
  }
  return out;
}

/**
 * 一輪做完：每套把出過的題目從 queue 拿掉（出完就刪掉那套），
 * 這一輪另存成一筆完成紀錄，內容只放這一輪出到的單字和文法題。
 * 回傳這一輪紀錄的編號。
 */
export async function finishRound(
  round: Exercise[],
  results: Map<string, ItemResult>,
  xp: number,
  today: string,
): Promise<number> {
  const sessions = await allSessions();
  const ids = [...new Set(round.map((e) => e.lessonId!))];
  const multi = ids.length > 1;
  const gid = (lessonId: number, id: string) => (multi ? `${lessonId}:${id}` : id);

  const words: Word[] = [];
  const grammar: Grammar[] = [];
  const list: ItemResult[] = [];
  for (const ex of round) {
    const r = results.get(ex.id);
    if (ex.kind === 'new' && ex.word) words.push(ex.word);
    if (ex.kind === 'grammar' && ex.grammar) grammar.push({ ...ex.grammar, id: gid(ex.lessonId!, ex.grammar.id) });
    if (r) list.push(r.kind === 'grammar' ? { ...r, ref: gid(ex.lessonId!, r.ref) } : r);
  }
  const themes: LessonTheme[] = [];
  for (const id of ids)
    for (const t of sessions.find((s) => s.id === id)?.content?.themes ?? [])
      if (!themes.some((x) => x.id === t.id)) themes.push(t);
  const content: DailyContent = { words, grammar, themes };

  await saveLearnedWords(words, today, list);
  for (const r of list.filter((x) => x.kind === 'review')) await recordReview(r.ref, r.correct, today);

  const played = new Set(round.map((e) => e.id));
  for (const id of ids) {
    const set = sessions.find((s) => s.id === id);
    if (!set) continue;
    const rest = (set.queue ?? []).filter((e) => !played.has(e.id));
    if (rest.length === 0) await deleteLesson(id);
    else await putLesson({ ...set, queue: rest });
  }
  const difficulty = sessions.find((s) => s.id === ids[0])?.difficulty;
  return addCompletedRound(content, today, list, xp, difficulty);
}

