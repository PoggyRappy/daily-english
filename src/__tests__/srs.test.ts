import { addDays } from '../dates';
import { afterReview, isDue, startReview, type ReviewState } from '../srs';

describe('間隔複習（步驟 5）', () => {
  test('每天都有複習時，單字剛好在第 1、3、7 天出現', () => {
    const base = '2026-12-19';
    let state: ReviewState = startReview(base);
    const shownOn: number[] = [];
    for (let day = 0; day <= 30; day++) {
      const today = addDays(base, day);
      if (isDue(state, today)) {
        shownOn.push(day);
        state = afterReview(state, true, today);
      }
    }
    expect(shownOn).toEqual([1, 3, 7]);
  });

  test('複習時按「不熟」→ 從當天重新排 1、3、7', () => {
    const base = '2026-12-19';
    let state = startReview(base);
    state = afterReview(state, false, addDays(base, 1)); // 第 1 天忘了
    const shownOn: number[] = [];
    for (let day = 2; day <= 30; day++) {
      const today = addDays(base, day);
      if (isDue(state, today)) {
        shownOn.push(day);
        state = afterReview(state, true, today);
      }
    }
    expect(shownOn).toEqual([2, 4, 8]);
  });

  test('跨月份日期計算正確', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});
