// 預先準備題目：手上一直保持 3 套還沒玩的題目，玩完一套就在背景補下一套，按「開始」不用等。
// 同時只會有一個 AI 請求，一套一套依序產生。
import { createCaller } from './ai/providers';
import { generateDaily } from './daily';
import { todayKey } from './dates';
import { addLesson, allSessions, getApiKey, loadSettings, pendingLesson, wordsToAvoid, type Session } from './db';
import { recentTopics, weakPoints } from './stats';
import { pickThemes } from './themes';
import { pickVariety } from './variety';

/** 手上要保持幾套還沒玩的題目。 */
export const BUFFER_SIZE = 3;

let inflight: Promise<Session> | null = null;
let filling: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function onPrepareChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isPreparing(): boolean {
  return inflight !== null;
}

export async function readyCount(): Promise<number> {
  return (await allSessions()).filter((s) => !s.completed && s.content).length;
}

/** 呼叫 AI 產生一套新題目並存起來。 */
function generateOne(): Promise<Session> {
  if (inflight) return inflight;
  const p = (async () => {
    const today = todayKey();
    const [avoid, sessions, settings] = await Promise.all([wordsToAvoid(), allSessions(), loadSettings()]);
    const key = await getApiKey(settings.provider);
    const themes = pickThemes(today, settings.wordsPerDay);
    // 片語種類、找錯誤題型每套輪流換；出過的片語不再出
    const n = sessions.reduce((a, s) => Math.max(a, s.id), 0) + 1;
    const { idiomKind, errorFormat } = pickVariety(n);
    const pendingTopics = new Set(
      sessions.filter((s) => !s.completed).flatMap((s) => (s.content?.grammar ?? []).map((g) => g.topic.trim().toLowerCase())),
    );
    const usedIdioms = [
      ...new Set(sessions.flatMap((s) => (s.content?.grammar ?? []).filter((g) => g.format === 'idiom').map((g) => g.topic.trim().toLowerCase()))),
    ].slice(-200);
    const content = await generateDaily(createCaller(settings.provider, key), {
      learnedWords: avoid, // 已學過的字，加上準備好還沒玩的
      // 已經排進還沒玩的套裡的弱點不再出，不然準備好的每一套都會考同一個文法點
      weakPoints: weakPoints(sessions, today).filter((t) => !pendingTopics.has(t)),
      recentTopics: recentTopics(sessions),
      settings: { ...settings, themes, idiomKind: idiomKind.en, errorFormat, usedIdioms },
    });
    return addLesson({ ...content, themes: themes.map((t) => ({ id: t.id, zh: t.zh, emoji: t.emoji })) }, today, settings.difficulty);
  })();
  inflight = p;
  notify();
  p.finally(() => {
    inflight = null;
    notify();
  }).catch(() => {});
  return p;
}

/** 請 AI 再產生一套（已經在產生的話就等那一套）。 */
export function generateNext(): Promise<Session> {
  return generateOne();
}

/** 下一套要玩的題目：有準備好的就用最早的那套，沒有才當場產生。 */
export async function ensureNextLesson(): Promise<Session> {
  const pending = await pendingLesson();
  if (pending) return pending;
  return generateOne();
}

/** 在背景把題目補到 BUFFER_SIZE 套；產生失敗就停下來，把錯誤丟出去。 */
export function fillBuffer(): Promise<void> {
  if (filling) return filling;
  const p = (async () => {
    while ((await readyCount()) < BUFFER_SIZE) await generateOne();
  })();
  filling = p;
  p.finally(() => {
    filling = null;
  }).catch(() => {});
  return p;
}
