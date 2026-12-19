import { levelInfo, mastery, streak, xpForLesson } from '../game';
import type { ItemResult } from '../schema';

const r = (correct: boolean): ItemResult => ({ kind: 'new', ref: 'x', type: 'cloze', correct });

test('經驗值：答對 10、完成 20、全對再加 20', () => {
  expect(xpForLesson([r(true), r(false), r(true)])).toBe(40);
  expect(xpForLesson([r(true), r(true)])).toBe(60);
});

test('等級：0、100、300、600 為各級起點', () => {
  expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 100 });
  expect(levelInfo(99)).toEqual({ level: 1, into: 99, need: 100 });
  expect(levelInfo(100)).toEqual({ level: 2, into: 0, need: 200 });
  expect(levelInfo(650)).toEqual({ level: 4, into: 50, need: 400 });
});

test('連續天數：今天沒做從昨天算，中斷就歸零', () => {
  const done = new Set(['2026-12-17', '2026-12-18', '2026-12-19']);
  expect(streak(done, '2026-12-19')).toBe(3);
  expect(streak(done, '2026-12-20')).toBe(3); // 今天還沒做，連續紀錄還在
  expect(streak(done, '2026-12-21')).toBe(0); // 昨天沒做，中斷
});

test('精熟度', () => {
  expect(mastery({ correct: 0, wrong: 0, review: null })).toBe('new');
  expect(mastery({ correct: 2, wrong: 0, review: null })).toBe('mastered');
  expect(mastery({ correct: 1, wrong: 1, review: { baseDate: '2026-12-19', stage: 1 } })).toBe('learning');
  expect(mastery({ correct: 3, wrong: 1, review: { baseDate: '2026-12-01', stage: 3 } })).toBe('mastered');
});
