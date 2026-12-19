// 準備某一天的題目：已經有就直接用，沒有就呼叫 AI 產生並存起來。
// 同一天同時只會有一個請求；首頁一打開就開始準備，學完今天也會先把明天的準備好，
// 所以大多數時候按下開始就不用等。
import { createCaller } from './ai/providers';
import { generateDaily } from './daily';
import { allSessions, getApiKey, getSession, loadSettings, saveContent, wordsToAvoid } from './db';
import type { DailyContent } from './schema';
import { weakPoints } from './stats';

const inflight = new Map<string, Promise<DailyContent>>();
const listeners = new Set<() => void>();

export function onPrepareChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isPreparing(date: string): boolean {
  return inflight.has(date);
}

export function ensureContent(date: string): Promise<DailyContent> {
  const running = inflight.get(date);
  if (running) return running;
  const p = (async () => {
    const existing = await getSession(date);
    if (existing?.content) return existing.content;
    const [avoid, sessions, settings] = await Promise.all([wordsToAvoid(), allSessions(), loadSettings()]);
    const key = await getApiKey(settings.provider);
    const content = await generateDaily(createCaller(settings.provider, key), {
      learnedWords: avoid,
      weakPoints: weakPoints(sessions, date),
      settings,
    });
    await saveContent(date, content);
    return content;
  })();
  inflight.set(date, p);
  listeners.forEach((fn) => fn());
  p.finally(() => {
    inflight.delete(date);
    listeners.forEach((fn) => fn());
  }).catch(() => {});
  return p;
}
