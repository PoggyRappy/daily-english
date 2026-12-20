// 準備下一關的題目：已經有還沒玩的就直接用，沒有就呼叫 AI 產生並存起來。
// 同時只會有一個請求；首頁一打開就開始準備，每玩完一關也會先把下一關準備好，
// 所以大多數時候按下開始就不用等。
import { createCaller } from './ai/providers';
import { generateDaily } from './daily';
import { todayKey } from './dates';
import { addLesson, allSessions, getApiKey, loadSettings, pendingLesson, wordsToAvoid, type Session } from './db';
import { recentTopics, weakPoints } from './stats';
import { pickThemes } from './themes';

let inflight: Promise<Session> | null = null;
const listeners = new Set<() => void>();

export function onPrepareChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isPreparing(): boolean {
  return inflight !== null;
}

export function ensureNextLesson(): Promise<Session> {
  if (inflight) return inflight;
  const p = (async () => {
    const pending = await pendingLesson();
    if (pending) return pending;
    const today = todayKey();
    const [avoid, sessions, settings] = await Promise.all([wordsToAvoid(), allSessions(), loadSettings()]);
    const key = await getApiKey(settings.provider);
    const themes = pickThemes(today, settings.wordsPerDay);
    const content = await generateDaily(createCaller(settings.provider, key), {
      learnedWords: avoid,
      weakPoints: weakPoints(sessions, today),
      recentTopics: recentTopics(sessions),
      settings: { ...settings, themes },
    });
    return addLesson({ ...content, themes: themes.map((t) => ({ id: t.id, zh: t.zh, emoji: t.emoji })) }, today, settings.difficulty);
  })();
  inflight = p;
  listeners.forEach((fn) => fn());
  p.finally(() => {
    inflight = null;
    listeners.forEach((fn) => fn());
  }).catch(() => {});
  return p;
}
