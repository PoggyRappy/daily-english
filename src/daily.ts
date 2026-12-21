// 每日內容的產生（呼叫 AI）。
import { AiError, type ModelCaller } from './ai/common';
import { IELTS_BANDS, levelCounts } from './game';
import { DailyContentSchema, type DailyContent } from './schema';
import { validateDailyContent, type GenerateSettings } from './validate';

export interface GenerateInput {
  learnedWords: string[];
  weakPoints: string[];
  recentTopics?: string[];
  settings: GenerateSettings;
}

export function buildGenerateMessage(input: GenerateInput): string {
  const difficulty = Math.min(5, Math.max(1, Math.round(input.settings.difficulty ?? 3)));
  return [
    `<輸入 id="learned_words">${JSON.stringify(input.learnedWords)}</輸入>`,
    `<輸入 id="weak_points">${JSON.stringify(input.weakPoints)}</輸入>`,
    `<輸入 id="recent_topics">${JSON.stringify(input.recentTopics ?? [])}</輸入>`,
    `<輸入 id="settings">${JSON.stringify({
      words_per_day: input.settings.wordsPerDay,
      difficulty: difficulty,
      ielts_band: IELTS_BANDS[difficulty - 1],
      cefr_counts: levelCounts(input.settings.wordsPerDay, difficulty),
    })}</輸入>`,
    `<輸入 id="grammar_plan">${JSON.stringify({
      error_format: input.settings.errorFormat ?? 'error',
      idiom_kind: input.settings.idiomKind ?? 'everyday idiom or proverb',
    })}</輸入>`,
    `<輸入 id="used_idioms">${JSON.stringify(input.settings.usedIdioms ?? [])}</輸入>`,
    `<輸入 id="themes">${JSON.stringify(
      (input.settings.themes ?? []).map((t) => ({ id: t.id, topic: t.topic, count: t.count })),
    )}</輸入>`,
  ].join('\n');
}

/**
 * 重試用的訊息：附上上次的輸出和沒通過的檢查，請 AI 只修正有問題的地方。
 * 從頭重新產生的話，常常修好一處又錯另一處。
 */
export function buildRetryMessage(input: GenerateInput, previous: unknown, errors: string[]): string {
  return [
    buildGenerateMessage(input),
    '',
    '<上次的輸出>',
    JSON.stringify(previous),
    '</上次的輸出>',
    '',
    '<沒通過的檢查>',
    ...errors.map((e) => `- ${e}`),
    '</沒通過的檢查>',
    '',
    '上次的輸出沒有通過 <限制> 的檢查。請輸出修正後的完整 JSON：只修改上面列出的問題，其他內容保持不變。',
  ].join('\n');
}

/** 產生今日內容；不合格自動重試 1 次（附上問題請 AI 修正），再不合格就丟出錯誤。 */
export async function generateDaily(call: ModelCaller, input: GenerateInput): Promise<DailyContent> {
  let lastErrors: string[] = [];
  let previous: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const message =
      attempt > 0 && previous !== null ? buildRetryMessage(input, previous, lastErrors) : buildGenerateMessage(input);
    const raw = await call(DailyContentSchema, message, 'low');
    const result = validateDailyContent(raw, input.learnedWords, input.settings);
    if (result.ok) return result.content;
    lastErrors = raw === null ? ['AI 回傳內容無法解析'] : result.errors;
    if (raw !== null) previous = raw;
  }
  throw new AiError(`今日題目產生失敗（已重試 1 次）：\n${lastErrors.slice(0, 5).join('\n')}`);
}
