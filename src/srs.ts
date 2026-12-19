// 間隔複習：答錯或標成「不熟」的那天為基準日，第 1、3、7 天各複習一次。
import { addDays } from './dates';

export const REVIEW_OFFSETS = [1, 3, 7] as const;

export interface ReviewState {
  baseDate: string; // 開始排程的那天
  stage: number; // 下一次要做第幾次複習（0、1、2）；>= 3 代表排程結束
}

export function startReview(today: string): ReviewState {
  return { baseDate: today, stage: 0 };
}

export function dueDate(state: ReviewState): string | null {
  if (state.stage >= REVIEW_OFFSETS.length) return null;
  return addDays(state.baseDate, REVIEW_OFFSETS[state.stage]);
}

export function isDue(state: ReviewState | null, today: string): boolean {
  if (!state) return false;
  const due = dueDate(state);
  return due !== null && due <= today;
}

/** 複習後：記得就往下一階段；不熟就從今天重新排。 */
export function afterReview(state: ReviewState, remembered: boolean, today: string): ReviewState {
  if (!remembered) return startReview(today);
  return { ...state, stage: state.stage + 1 };
}
