// 各家 AI 服務共用的型別與工具。
import type { z } from 'zod';

export class AiError extends Error {}

export type Effort = 'low' | 'medium';

/** 送出一次請求並回傳解析後的 JSON；不合格回傳 null。測試時可替換成假的實作。 */
export type ModelCaller = <T>(schema: z.ZodType<T>, userMessage: string, effort: Effort) => Promise<T | null>;

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** 把 AI 回傳的文字當 JSON 解析，再用 zod 驗證。 */
export function parseJsonText<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface PostOptions {
  url: string;
  headers: Record<string, string>;
  body: string;
  serviceName: string; // 用在錯誤訊息
  fetchImpl: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
}

/**
 * POST 並在 429、5xx 或網路錯誤時重試（預設最多 2 次）。
 * 成功回傳 JSON；失敗丟出中文的 AiError。
 */
export async function postJsonWithRetry(opts: PostOptions): Promise<unknown> {
  const { timeoutMs = 180_000, maxRetries = 2 } = opts;
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await opts.fetchImpl(opts.url, {
        method: 'POST',
        headers: opts.headers,
        body: opts.body,
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      if (attempt < maxRetries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new AiError(`連不上 ${opts.serviceName}，請檢查網路。`);
    }
    clearTimeout(timer);

    if (res.ok) return res.json();

    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < maxRetries) {
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt);
      continue;
    }
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      detail = err.error?.message ?? '';
    } catch {
      // 回應不是 JSON，略過
    }
    if (res.status === 401 || res.status === 403) throw new AiError('API 金鑰無效，請到設定頁重新輸入。');
    if (res.status === 429) throw new AiError(`${opts.serviceName} 的額度暫時用完了，請稍後（或明天）再試。`);
    if (res.status === 400 && /api key/i.test(detail)) throw new AiError('API 金鑰無效，請到設定頁重新輸入。');
    throw new AiError(`${opts.serviceName} 錯誤（${res.status}）：${detail}`);
  }
}
