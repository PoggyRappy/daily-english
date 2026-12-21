import 'fake-indexeddb/auto';
import { vi } from 'vitest';
import { validContent } from '../__fixtures__/content';

vi.mock('../daily', () => ({ generateDaily: vi.fn(async () => validContent()) }));
vi.mock('../ai/providers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ai/providers')>()),
  createCaller: () => async () => null,
}));

import { allSessions, resetDbForTests } from '../db';
import type { Exercise } from '../lesson';
import { fillBuffer } from '../prepare';
import { finishRound, nextRound } from '../round';
import type { ItemResult } from '../schema';

const TODAY = '2026-12-21';
const allRight = (round: Exercise[]) =>
  new Map<string, ItemResult>(round.map((e) => [e.id, { kind: e.kind, ref: e.ref, type: e.type, correct: true }]));

beforeEach(resetDbForTests);

test('一輪照設定的題數出，沒出到的留到下一輪先出', async () => {
  await fillBuffer();
  const setSize = (() => {
    const c = validContent();
    return c.words.length + c.grammar.length;
  })();
  expect(setSize).toBeGreaterThan(5);

  const first = await nextRound(5, TODAY);
  expect(first).toHaveLength(5);
  expect(new Set(first.map((e) => e.lessonId))).toEqual(new Set([1]));
  // 中途離開再進來：題目一樣
  expect((await nextRound(5, TODAY)).map((e) => e.id)).toEqual(first.map((e) => e.id));

  await finishRound(first, allRight(first), 50, TODAY);
  const set1 = (await allSessions()).find((s) => s.id === 1)!;
  expect(set1.completed).toBe(false);
  expect(set1.queue).toHaveLength(setSize - 5);

  const done = (await allSessions()).filter((s) => s.completed);
  expect(done).toHaveLength(1);
  expect(done[0].results).toHaveLength(5);
  expect(done[0].xp).toBe(50);

  // 下一輪先出第 1 套剩下的，不夠再從第 2 套接
  const second = await nextRound(setSize, TODAY);
  expect(second).toHaveLength(setSize);
  expect(second.slice(0, setSize - 5).map((e) => e.id)).toEqual(set1.queue!.map((e) => e.id));
  expect(second[setSize - 1].lessonId).toBe(2);

  await finishRound(second, allRight(second), 100, TODAY);
  const after = await allSessions();
  expect(after.some((s) => s.id === 1)).toBe(false); // 出完的套刪掉
  expect(after.find((s) => s.id === 2)!.queue).toHaveLength(setSize - 5);
  const rounds = after.filter((s) => s.completed);
  expect(rounds).toHaveLength(2);
  // 跨兩套的那一輪，文法題 id 加上套的編號，結果對得起來
  const r2 = rounds[1];
  for (const r of r2.results!.filter((x) => x.kind === 'grammar'))
    expect(r2.content!.grammar.some((g) => g.id === r.ref)).toBe(true);
});
