import 'fake-indexeddb/auto';
import { vi } from 'vitest';
import { validContent } from '../__fixtures__/content';

const calls: { recentTopics?: string[]; learnedWords: string[] }[] = [];
vi.mock('../daily', () => ({
  generateDaily: vi.fn(async (_call: unknown, input: { recentTopics?: string[]; learnedWords: string[] }) => {
    calls.push(input);
    return validContent();
  }),
}));

vi.mock('../ai/providers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ai/providers')>()),
  createCaller: () => async () => null, // 不會真的呼叫 AI
}));

import { completeLesson, resetDbForTests } from '../db';
import { BUFFER_SIZE, ensureNextLesson, fillBuffer, readyCount } from '../prepare';

beforeEach(async () => {
  await resetDbForTests();
  calls.length = 0;
});

test('一次準備 3 套；玩完一套只補 1 套', async () => {
  expect(BUFFER_SIZE).toBe(3);
  await fillBuffer();
  expect(await readyCount()).toBe(3);
  expect(calls).toHaveLength(3);

  const first = await ensureNextLesson();
  expect(first.id).toBe(1); // 先玩最早準備的那套
  await completeLesson(first.id, '2026-12-20', [], 100);
  expect(await readyCount()).toBe(2);
  await fillBuffer();
  expect(await readyCount()).toBe(3);
  expect(calls).toHaveLength(4);
});

test('後面準備的套會避開前面已準備套的單字和文法點', async () => {
  await fillBuffer();
  const c = validContent();
  expect(calls[0].recentTopics).toEqual([]);
  expect(calls[1].recentTopics).toEqual(expect.arrayContaining([c.grammar[0].topic.toLowerCase()]));
  expect(calls[1].learnedWords).toEqual(expect.arrayContaining(c.words.map((w) => w.word)));
});

test('同時呼叫兩次只會跑一個補題流程', async () => {
  await Promise.all([fillBuffer(), fillBuffer(), ensureNextLesson()]);
  expect(await readyCount()).toBe(3);
  expect(calls).toHaveLength(3);
});
