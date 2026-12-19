import { AiError, type ModelCaller } from '../ai/common';
import { generateDaily, gradeAnswers } from '../daily';
import { DEFAULT_SETTINGS } from '../validate';
import { validContent } from '../__fixtures__/content';

const input = { learnedWords: [], weakPoints: [], settings: DEFAULT_SETTINGS };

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

  test('AI 回傳無法解析（null）也算不合格', async () => {
    await expect(generateDaily(fakeCaller(null, null), input)).rejects.toThrow('AI 回傳內容無法解析');
  });
});

describe('gradeAnswers（在本機批改，不呼叫 AI）', () => {
  test('故意答錯 2 題：分數 3，錯題附解析', () => {
    const content = validContent();
    const { grade, score } = gradeAnswers(content, { Q1: 'B', Q2: 'C', Q3: 'A', Q4: 'B', Q5: 'B' });
    expect(score).toBe(3);
    expect(grade.score).toBe('3/5');
    expect(grade.results.filter((r) => !r.correct).map((r) => r.id)).toEqual(['Q1', 'Q2']);
    expect(grade.results[0].feedback_en).toBe(content.questions[0].explanation_en);
  });

  test('答錯題目裡出現的今日單字會排入複習', () => {
    const content = validContent();
    content.questions[0].question = 'Which word best completes: She is very ___ about details?';
    content.questions[0].options = ['A. meticulous', 'B. candid', 'C. noisy', 'D. lazy'];
    const { grade } = gradeAnswers(content, { Q1: 'C', Q2: 'A', Q3: 'A', Q4: 'B', Q5: 'B' });
    expect(grade.review_words.sort()).toEqual(['candid', 'meticulous']);
  });

  test('全對時沒有要複習的字', () => {
    const { grade, score } = gradeAnswers(validContent(), { Q1: 'A', Q2: 'A', Q3: 'A', Q4: 'B', Q5: 'B' });
    expect(score).toBe(5);
    expect(grade.review_words).toEqual([]);
  });
});
