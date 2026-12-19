// Claude（付費）：瀏覽器直接呼叫 Messages API。
// 金鑰只存在這支手機（瀏覽器的 IndexedDB），不在原始碼裡，也不會上傳到 GitHub。
import { DAILY_PROMPT } from '../prompt';
import { AiError, parseJsonText, postJsonWithRetry, type ModelCaller } from './common';
import { toJsonSchema } from './jsonSchema';

export const CLAUDE_MODEL = 'claude-sonnet-5-5';

interface MessagesResponse {
  stop_reason: string | null;
  content: { type: string; text?: string }[];
}

export function createClaudeCaller(apiKey: string, fetchImpl: typeof fetch = fetch): ModelCaller {
  return async (schema, userMessage, effort) => {
    const data = (await postJsonWithRetry({
      url: 'https://api.anthropic.com/v1/messages',
      serviceName: 'Claude API',
      fetchImpl,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        // 允許從瀏覽器直接呼叫（金鑰是使用者自己的，只給自己用）
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 16000,
        // Sonnet 5.5 被安全分類器擋下時，由伺服器自動改用備援模型
        fallbacks: 'default',
        system: DAILY_PROMPT,
        output_config: { effort, format: { type: 'json_schema', schema: toJsonSchema(schema) } },
        messages: [{ role: 'user', content: userMessage }],
      }),
    })) as MessagesResponse;

    if (data.stop_reason === 'refusal') throw new AiError('AI 拒絕了這次請求，請再試一次。');
    if (data.stop_reason === 'max_tokens') return null;
    const text = data.content
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('');
    return parseJsonText(schema, text);
  };
}

/** 用很短的請求確認金鑰和模型可以用；失敗會丟出中文的 AiError。 */
export async function testClaudeKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await postJsonWithRetry({
    url: 'https://api.anthropic.com/v1/messages',
    serviceName: 'Claude API',
    fetchImpl,
    timeoutMs: 60_000,
    maxRetries: 0,
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 1024,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Reply with OK.' }],
    }),
  });
}
