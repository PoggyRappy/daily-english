// Google Gemini（有免費方案）：瀏覽器直接呼叫 generateContent。
// （Interactions API 需要 Api-Revision 標頭，瀏覽器的跨網域檢查不允許，所以不用它。）
// 金鑰到 Google AI Studio 申請。免費方案送出的內容會被 Google 用來改善產品。
import { DAILY_PROMPT } from '../prompt';
import { AiError, parseJsonText, postJsonWithRetry, type ModelCaller } from './common';
import { toJsonSchema } from './jsonSchema';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

interface GenerateResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

export function extractText(data: GenerateResponse): string {
  return (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
}

export function createGeminiCaller(apiKey: string, fetchImpl: typeof fetch = fetch): ModelCaller {
  return async (schema, userMessage) => {
    const data = (await postJsonWithRetry({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      serviceName: 'Gemini API',
      fetchImpl,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: DAILY_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: toJsonSchema(schema),
          maxOutputTokens: 16000,
        },
      }),
    })) as GenerateResponse;

    if (data.promptFeedback?.blockReason) throw new AiError('Gemini 拒絕了這次請求，請再試一次。');
    const finish = data.candidates?.[0]?.finishReason;
    if (finish === 'MAX_TOKENS') return null; // 超過輸出長度
    if (finish && finish !== 'STOP') throw new AiError(`Gemini 沒有完成這次請求（${finish}），請再試一次。`);
    return parseJsonText(schema, extractText(data));
  };
}

/** 用很短的請求確認金鑰和模型可以用；失敗會丟出中文的 AiError。 */
export async function testGeminiKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await postJsonWithRetry({
    url: `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    serviceName: 'Gemini API',
    fetchImpl,
    timeoutMs: 60_000,
    maxRetries: 0,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }] }),
  });
}
