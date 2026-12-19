// AI 回傳內容的結構。數量等規則在 validate.ts 另外檢查。
import { z } from 'zod';

export const WordSchema = z.object({
  word: z.string(),
  pos: z.string(),
  cefr: z.enum(['B2', 'C1']),
  meaning_zh: z.string(),
  definition_en: z.string(),
  example: z.string(),
  example_zh: z.string(),
  distractors: z.array(z.string()), // 這個字專用的 3 個錯誤選項（舊資料可能沒有）
});

export const GrammarSchema = z.object({
  id: z.string(),
  topic: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  answer: z.enum(['A', 'B', 'C', 'D']),
  explanation_zh: z.string(),
  explanation_en: z.string(),
});

export const DailyContentSchema = z.object({
  words: z.array(WordSchema),
  grammar: z.array(GrammarSchema),
});

export type Word = z.infer<typeof WordSchema>;
export type Grammar = z.infer<typeof GrammarSchema>;
export type DailyContent = z.infer<typeof DailyContentSchema>;
export type Choice = 'A' | 'B' | 'C' | 'D';

/** 練習題的種類。 */
export type ExerciseType = 'cloze' | 'zh2en' | 'spell' | 'grammar';

/** 一題的作答結果（只記第一次作答）。 */
export interface ItemResult {
  kind: 'new' | 'review' | 'grammar';
  ref: string; // 單字或文法題 id
  type: ExerciseType;
  correct: boolean;
  hinted?: boolean; // 作答前用過提示
}
