import { AiError, type ModelCaller } from '../ai/common';
import { buildGenerateMessage, generateDaily } from '../daily';
import { DEFAULT_SETTINGS } from '../validate';
import { validContent } from '../__fixtures__/content';

const input = { learnedWords: ['apple'], weakPoints: ['present perfect'], settings: DEFAULT_SETTINGS };

function fakeCaller(...replies: unknown[]): ModelCaller & { calls: number; messages: string[] } {
  const fn = (async (_schema: unknown, message: string) => {
    fn.calls++;
    fn.messages.push(message);
    return replies.shift() ?? null;
  }) as unknown as ModelCaller & { calls: number; messages: string[] };
  fn.calls = 0;
  fn.messages = [];
  return fn;
}

const nineWords = () => ({ ...validContent(), words: validContent().words.slice(0, 9) });

test('產生訊息附上已學單字、弱點與設定', () => {
  const m = buildGenerateMessage(input);
  expect(m).toContain('["apple"]');
  expect(m).toContain('["present perfect"]');
  expect(m).toContain('"words_per_day":10');
  expect(m).toContain('"difficulty":3');
});

describe('generateDaily（不合格自動重試 1 次）', () => {
  test('第一次不合格、第二次合格 → 成功，共呼叫 2 次', async () => {
    const call = fakeCaller(nineWords(), validContent());
    await expect(generateDaily(call, input)).resolves.toBeTruthy();
    expect(call.calls).toBe(2);
  });

  test('重試時附上上次的輸出和沒通過的檢查，請 AI 修正', async () => {
    const call = fakeCaller(nineWords(), validContent());
    await generateDaily(call, input);
    expect(call.messages[0]).not.toContain('<上次的輸出>');
    expect(call.messages[1]).toContain('<上次的輸出>');
    expect(call.messages[1]).toContain('"word":"meticulous"');
    expect(call.messages[1]).toContain('- 單字數應為 10，實際 9');
  });

  test('第一次無法解析時，重試用一般的產生訊息', async () => {
    const call = fakeCaller(null, validContent());
    await generateDaily(call, input);
    expect(call.messages[1]).not.toContain('<上次的輸出>');
  });

  test('兩次都不合格 → 丟出錯誤，不會呼叫第 3 次', async () => {
    const call = fakeCaller(nineWords(), nineWords(), validContent());
    await expect(generateDaily(call, input)).rejects.toThrow(AiError);
    expect(call.calls).toBe(2);
  });
});
