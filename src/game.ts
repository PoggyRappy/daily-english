import type { Cefr } from './schema';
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
/** 舊版設定的 C1 比例，只用來把舊設定換算成難度。 */
export const C1_BY_DIFFICULTY = [0, 0.3, 0.5, 0.7, 1];

/** 難度對應的 IELTS 目標分數。 */
export const IELTS_BANDS = ['5.0', '5.5–6.0', '6.5', '7.0–7.5', '8.0+'];

/** 各難度的單字程度比例（IELTS 5 ≈ B1、6–6.5 ≈ B2、7–8 ≈ C1、8.5+ ≈ C2）。 */
const LEVEL_MIX: Record<number, Partial<Record<Cefr, number>>> = {
  1: { B1: 0.6, B2: 0.4 },
  2: { B1: 0.2, B2: 0.7, C1: 0.1 },
  3: { B2: 0.6, C1: 0.4 },
  4: { B2: 0.2, C1: 0.6, C2: 0.2 },
  5: { C1: 0.6, C2: 0.4 },
};

/** n 個單字裡各程度要幾個（最大餘數法，總數剛好 n）。 */
export function levelCounts(n: number, difficulty: number): Partial<Record<Cefr, number>> {
  const mix = LEVEL_MIX[Math.min(5, Math.max(1, Math.round(difficulty)))];
  const entries = (Object.entries(mix) as [Cefr, number][]).map(([k, r]) => ({ k, exact: n * r, c: Math.floor(n * r) }));
  let left = n - entries.reduce((a, e) => a + e.c, 0);
  for (const e of [...entries].sort((a, b) => b.exact - b.c - (a.exact - a.c))) {
    if (left <= 0) break;
    e.c++;
    left--;
  }
  return Object.fromEntries(entries.filter((e) => e.c > 0).map((e) => [e.k, e.c]));
}
export const DIFFICULTY_NAMES = IELTS_BANDS.map((b) => `IELTS ${b}`);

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

// ---------- 升級獎勵：小芽進化、顏色與配件、實用加成 ----------

export type RewardKind = 'evolve' | 'color' | 'accessory' | 'perk';
export type PerkId = 'typo2' | 'freeze' | 'bonus';

export interface Reward {
  level: number;
  kind: RewardKind;
  id: string; // 顏色、配件或加成的 id；進化是階段數字
  name: string;
  desc: string;
}

export const REWARDS: Reward[] = [
  { level: 2, kind: 'color', id: 'sky', name: '天空藍', desc: '小芽的新顏色' },
  { level: 3, kind: 'accessory', id: 'scarf', name: '紅圍巾', desc: '暖呼呼的圍巾' },
  { level: 4, kind: 'perk', id: 'typo2', name: '拼字寬限', desc: '打字題拼錯一個字母，可以提醒 2 次（原本 1 次）' },
  { level: 5, kind: 'evolve', id: '2', name: '進化：花苞', desc: '頭上的嫩芽長出花苞' },
  { level: 6, kind: 'color', id: 'sakura', name: '櫻花粉', desc: '小芽的新顏色' },
  { level: 7, kind: 'accessory', id: 'glasses', name: '圓眼鏡', desc: '看起來很會讀書' },
  { level: 8, kind: 'perk', id: 'freeze', name: '連續保護', desc: '漏掉一天時自動保住連續天數，每 7 天 1 次' },
  { level: 10, kind: 'evolve', id: '3', name: '進化：開花', desc: '花苞開成一朵花' },
  { level: 12, kind: 'accessory', id: 'hat', name: '冒險帽', desc: '正式成為冒險家' },
  { level: 14, kind: 'color', id: 'sunset', name: '夕陽橘', desc: '小芽的新顏色' },
  { level: 15, kind: 'perk', id: 'bonus', name: '完成加碼', desc: '每完成一輪多 10 XP' },
  { level: 17, kind: 'color', id: 'lavender', name: '薰衣草紫', desc: '小芽的新顏色' },
  { level: 18, kind: 'accessory', id: 'crown', name: '小皇冠', desc: '單字王國的國王' },
  { level: 20, kind: 'evolve', id: '4', name: '進化：金色花冠', desc: '開出閃閃發亮的金色花' },
];

/** 小芽的進化階段：Lv1 嫩芽、Lv5 花苞、Lv10 開花、Lv20 金色花冠。 */
export function stageFor(level: number): number {
  return REWARDS.filter((r) => r.kind === 'evolve' && r.level <= level).reduce((a, r) => Math.max(a, Number(r.id)), 1);
}

export function unlocked(level: number, kind: 'color' | 'accessory'): string[] {
  const base = kind === 'color' ? ['mint'] : ['none'];
  return [...base, ...REWARDS.filter((r) => r.kind === kind && r.level <= level).map((r) => r.id)];
}

export function hasPerk(level: number, perk: PerkId): boolean {
  return REWARDS.some((r) => r.kind === 'perk' && r.id === perk && r.level <= level);
}

/** 這一級拿到的獎勵（升級畫面顯示用）。 */
export function rewardsBetween(fromLevel: number, toLevel: number): Reward[] {
  return REWARDS.filter((r) => r.level > fromLevel && r.level <= toLevel);
}

/** 打字題拼錯一個字母可以提醒幾次。 */
export function typoAllowance(level: number): number {
  return hasPerk(level, 'typo2') ? 2 : 1;
}

/** 完成一輪的加碼經驗值。 */
export function completionBonus(level: number): number {
  return hasPerk(level, 'bonus') ? 10 : 0;
}

/**
 * 連續保護：Lv8 起，昨天沒練習、前天有練習（或前天也被保護）、而且 7 天內沒用過，
 * 就自動把昨天記成保護日，連續天數不會斷。回傳要新增的保護日，不需要就回傳 null。
 */
export function freezeToApply(completed: Set<string>, freezes: string[], today: string, level: number): string | null {
  if (!hasPerk(level, 'freeze')) return null;
  const y = addDays(today, -1);
  const yy = addDays(today, -2);
  const covered = (d: string) => completed.has(d) || freezes.includes(d);
  if (covered(y) || !covered(yy)) return null;
  if (freezes.some((f) => f > addDays(today, -8))) return null;
  return y;
}
