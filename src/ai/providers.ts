// 可選的 AI 服務。預設 Gemini（有免費方案）。
import { createClaudeCaller } from './claude';
import { AiError, type ModelCaller } from './common';
import { createGeminiCaller } from './gemini';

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

export function createCaller(provider: Provider, apiKey: string | null): ModelCaller {
  if (!apiKey) throw new AiError(`還沒設定 ${PROVIDERS[provider].label} 的 API 金鑰，請到設定頁輸入。`);
  return provider === 'gemini' ? createGeminiCaller(apiKey) : createClaudeCaller(apiKey);
}
