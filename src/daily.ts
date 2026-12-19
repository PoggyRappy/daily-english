// 每日內容的產生（呼叫 AI）與批改（在本機完成，不呼叫 AI）。
import { AiError, type ModelCaller } from './ai/common';
import { DailyContentSchema, type Answers, type DailyContent, type GradeResult } from './schema';
import { containsWord, validateDailyContent, type GenerateSettings } from './validate';

export interface GenerateInput {
  learnedWords: string[];
  weakPoints: string[];
  settings: GenerateSettings;
}

export function buildGenerateMessage(input: GenerateInput): string {
  return [
    '<輸入 id="mode">generate</輸入>',
    `<輸入 id="learned_words">${JSON.stringify(input.learnedWords)}</輸入>`,
    `<輸入 id="weak_points">${JSON.stringify(input.weakPoints)}</輸入>`,
    `<輸入 id="settings">${JSON.stringify({
      words_per_day: input.settings.wordsPerDay,
      c1_ratio: input.settings.c1Ratio,
    })}</輸入>`,
  ].join('\n');
}

/** 產生今日內容；不合格自動重試 1 次，再不合格就丟出錯誤。 */
export async function generateDaily(call: ModelCaller, input: GenerateInput): Promise<DailyContent> {
  let lastErrors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await call(DailyContentSchema, buildGenerateMessage(input), 'medium');
    const result = validateDailyContent(raw, input.learnedWords, input.settings);
    if (result.ok) return result.content;
    lastErrors = raw === null ? ['AI 回傳內容無法解析'] : result.errors;
  }
  throw new AiError(`今日內容產生失敗（已重試 1 次）：\n${lastErrors.slice(0, 5).join('\n')}`);
}

/**
 * 批改：比對正確答案，解析用出題時一起產生的 explanation。
 * 要複習的單字 = 答錯題目的題幹或選項裡出現的今日單字；
 * 閱讀題答錯時，題目沒用到今日單字就不排（避免整篇的字都被排入）。
 */
export function gradeAnswers(content: DailyContent, answers: Answers): { grade: GradeResult; score: number } {
  const results = content.questions.map((q) => {
    const userAnswer = answers[q.id] ?? '';
    return {
      id: q.id,
      correct: userAnswer === q.answer,
      user_answer: userAnswer,
      answer: q.answer,
      feedback_en: q.explanation_en,
      feedback_zh: q.explanation_zh,
    };
  });
  const review = new Set<string>();
  for (const r of results) {
    if (r.correct) continue;
    const q = content.questions.find((x) => x.id === r.id)!;
    const text = [q.question, ...q.options].join(' ');
    for (const w of content.words) if (containsWord(text, w.word)) review.add(w.word);
  }
  const score = results.filter((r) => r.correct).length;
  return { grade: { results, score: `${score}/${results.length}`, review_words: [...review] }, score };
}
