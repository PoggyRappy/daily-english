import { vi, type Mock } from 'vitest';
import { createClaudeCaller, CLAUDE_MODEL } from '../ai/claude';
import { AiError } from '../ai/common';
import { createGeminiCaller, GEMINI_MODEL } from '../ai/gemini';
import { toJsonSchema } from '../ai/jsonSchema';
import { createCaller } from '../ai/providers';
import { DailyContentSchema } from '../schema';
import { validContent } from '../__fixtures__/content';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

const asFetch = (m: Mock) => m as unknown as typeof fetch;

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

test('JSON Schema 有 enum、required，物件都不允許多餘欄位', () => {
  const s = toJsonSchema(DailyContentSchema) as { $schema?: string; properties: Record<string, any>; required: string[]; additionalProperties: boolean };
  expect(s.$schema).toBeUndefined();
  expect(s.required).toEqual(['words', 'article', 'questions']);
  expect(s.additionalProperties).toBe(false);
  expect(s.properties.words.items.properties.cefr.enum).toEqual(['B2', 'C1']);
  expect(s.properties.words.items.additionalProperties).toBe(false);
  expect(s.properties.article.additionalProperties).toBe(false);
});

describe('Gemini（generateContent）', () => {
  const ok = (text: string, finishReason = 'STOP') =>
    jsonResponse(200, {
      candidates: [{ finishReason, content: { parts: [{ text: 'thinking…', thought: true }, { text }] } }],
    });

  test('請求格式正確（不帶瀏覽器會擋的標頭），並略過思考內容取出 JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(JSON.stringify(validContent())));
    const out = await createGeminiCaller('g-key', asFetch(fetchMock))(DailyContentSchema, 'hi', 'medium');
    expect(out?.words).toHaveLength(10);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`);
    expect(Object.keys(init.headers).sort()).toEqual(['content-type', 'x-goog-api-key']);
    expect(init.headers['x-goog-api-key']).toBe('g-key');
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0].text).toBe('hi');
    expect(body.systemInstruction.parts[0].text).toContain('<任務>');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema.required).toEqual(['words', 'article', 'questions']);
  });

  test('MAX_TOKENS 回傳 null；SAFETY 或被擋丟出錯誤', async () => {
    const call = (r: Response) => createGeminiCaller('k', asFetch(vi.fn().mockResolvedValue(r)))(DailyContentSchema, 'x', 'low');
    await expect(call(ok('{', 'MAX_TOKENS'))).resolves.toBeNull();
    await expect(call(ok('', 'SAFETY'))).rejects.toThrow(AiError);
    await expect(call(jsonResponse(200, { promptFeedback: { blockReason: 'OTHER' } }))).rejects.toThrow(AiError);
  });

  test('429 重試後仍失敗 → 提示額度用完', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(429, { error: { message: 'RESOURCE_EXHAUSTED' } }));
    const done = expect(createGeminiCaller('k', asFetch(fetchMock))(DailyContentSchema, 'x', 'low')).rejects.toThrow(
      '額度暫時用完',
    );
    await vi.advanceTimersByTimeAsync(10_000); // 跳過重試前的等待（2 秒 + 4 秒）
    await done;
    expect(fetchMock).toHaveBeenCalledTimes(3); // 第一次 + 重試 2 次
  });

  test('金鑰錯誤（400 + API key 訊息）→ 提示金鑰無效，不重試', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(400, { error: { message: 'API key not valid.' } }));
    await expect(createGeminiCaller('k', asFetch(fetchMock))(DailyContentSchema, 'x', 'low')).rejects.toThrow(
      'API 金鑰無效',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Claude（Messages API）', () => {
  test('請求格式正確（含瀏覽器直連標頭），並解析回傳的 JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        stop_reason: 'end_turn',
        content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(validContent()) }],
      }),
    );
    const out = await createClaudeCaller('c-key', asFetch(fetchMock))(DailyContentSchema, 'hi', 'medium');
    expect(out?.words).toHaveLength(10);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('c-key');
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    const body = JSON.parse(init.body);
    expect(body.model).toBe(CLAUDE_MODEL);
    expect(body.fallbacks).toBe('default');
    expect(body.output_config.format.type).toBe('json_schema');
  });

  test('500 會重試，之後成功；401 不重試', async () => {
    const good = jsonResponse(200, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(validContent()) }] });
    const retry = vi.fn().mockResolvedValueOnce(jsonResponse(500, {})).mockResolvedValueOnce(good);
    await expect(createClaudeCaller('k', asFetch(retry))(DailyContentSchema, 'x', 'low')).resolves.not.toBeNull();
    expect(retry).toHaveBeenCalledTimes(2);

    const unauth = vi.fn().mockResolvedValue(jsonResponse(401, {}));
    await expect(createClaudeCaller('k', asFetch(unauth))(DailyContentSchema, 'x', 'low')).rejects.toThrow('API 金鑰無效');
    expect(unauth).toHaveBeenCalledTimes(1);
  });

  test('refusal 丟出錯誤', async () => {
    const m = vi.fn().mockResolvedValue(jsonResponse(200, { stop_reason: 'refusal', content: [] }));
    await expect(createClaudeCaller('k', asFetch(m))(DailyContentSchema, 'x', 'low')).rejects.toThrow(AiError);
  });
});

test('沒有金鑰時提示到設定頁輸入', () => {
  expect(() => createCaller('gemini', null)).toThrow('還沒設定 Google Gemini（免費） 的 API 金鑰');
});
