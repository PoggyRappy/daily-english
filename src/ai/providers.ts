// 可選的 AI 服務。預設 Gemini（有免費方案）。
import { createClaudeCaller, testClaudeKey } from './claude';
import { AiError, type ModelCaller } from './common';
import { createGeminiCaller, testGeminiKey } from './gemini';

export type Provider = 'gemini' | 'claude';

export const PROVIDERS: Record<Provider, { label: string; keyHint: string; whereToGetKey: string }> = {
  gemini: {
    label: 'Google Gemini（免費）',
    keyHint: 'AIza...',
    whereToGetKey: '到 aistudio.google.com 登入 Google 帳號，點「Get API key」建立。',
  },
  claude: {
    label: 'Claude（付費）',
    keyHint: 'sk-ant-...',
    whereToGetKey: '到 platform.claude.com 的 API Keys 建立，帳號需有額度。',
  },
};

export function isProvider(v: unknown): v is Provider {
  return v === 'gemini' || v === 'claude';
}

/** 去掉複製時夾帶的空白和換行。 */
export function normalizeKey(raw: string): string {
  return raw.replace(/\s+/g, '');
}

/** 金鑰只會是英數字和少數符號；有中文或全形字元代表貼錯了。 */
export function keyFormatError(key: string): string | null {
  if (!key) return null;
  if (!/^[\x21-\x7e]+$/.test(key)) return '金鑰裡有中文字或全形字元，請重新複製貼上。';
  return null;
}

export function createCaller(provider: Provider, apiKey: string | null): ModelCaller {
  if (!apiKey) throw new AiError(`還沒設定 ${PROVIDERS[provider].label} 的 API 金鑰，請到設定頁輸入。`);
  return provider === 'gemini' ? createGeminiCaller(apiKey) : createClaudeCaller(apiKey);
}

export function testKey(provider: Provider, apiKey: string): Promise<void> {
  return provider === 'gemini' ? testGeminiKey(apiKey) : testClaudeKey(apiKey);
}
