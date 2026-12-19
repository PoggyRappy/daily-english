// 遊戲化：經驗值、等級、連續天數、單字精熟度（純函式，方便測試）。
import { addDays } from './dates';
import type { ItemResult } from './schema';
import type { ReviewState } from './srs';

export const XP_PER_CORRECT = 10;
export const XP_COMPLETE = 20;
export const XP_PERFECT = 20;

export const XP_WITH_HINT = 5;

/** 經驗值：答對 10（用了提示只有 5）、完成 20，全部答對且沒用提示再加 20。 */
export function xpForLesson(results: ItemResult[]): number {
  const correct = results.filter((r) => r.correct);
  const perfect = results.length > 0 && results.every((r) => r.correct && !r.hinted);
  const points = correct.reduce((a, r) => a + (r.hinted ? XP_WITH_HINT : XP_PER_CORRECT), 0);
  return points + XP_COMPLETE + (perfect ? XP_PERFECT : 0);
}

/** 第 n 級的起點經驗值：0、100、300、600、1000…（每級多 100）。 */
export function levelStart(level: number): number {
  return 50 * level * (level - 1);
}

export function levelInfo(totalXp: number): { level: number; into: number; need: number } {
  let level = 1;
  while (totalXp >= levelStart(level + 1)) level++;
  return { level, into: totalXp - levelStart(level), need: levelStart(level + 1) - levelStart(level) };
}

/** 連續學習天數：今天完成了就從今天往回算，還沒完成就從昨天往回算。 */
export function streak(completed: Set<string>, today: string): number {
  let day = completed.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (completed.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** 難度 1–5 對應的 C1 單字比例。 */
export const C1_BY_DIFFICULTY = [0, 0.3, 0.5, 0.7, 1];
export const DIFFICULTY_NAMES = ['入門', '基礎', '標準', '進階', '挑戰'];

/** 依這一關第一次作答的答對率調整難度：85% 以上升一級，未滿 60% 降一級。 */
export function nextDifficulty(current: number, accuracy: number | null): number {
  if (accuracy === null) return current;
  if (accuracy >= 85) return Math.min(5, current + 1);
  if (accuracy < 60) return Math.max(1, current - 1);
  return current;
}

export type Mastery = 'mastered' | 'learning' | 'new';

/** 精熟：答對 2 次以上且沒在複習中，或已經完成 1、3、7 天三次複習。 */
export function mastery(w: { correct: number; wrong: number; review: ReviewState | null }): Mastery {
  if (w.review && w.review.stage >= 3) return 'mastered';
  if (w.review) return 'learning';
  if (w.correct >= 2) return 'mastered';
  return w.wrong > 0 ? 'learning' : 'new';
}
