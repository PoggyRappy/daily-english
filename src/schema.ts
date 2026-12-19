// AI 回傳內容的結構。數量等規則在 validate.ts 另外檢查。
import { z } from 'zod';

export const CEFR = ['B1', 'B2', 'C1', 'C2'] as const;
export type Cefr = (typeof CEFR)[number];

/** 獨立的拼字填空題：用另一個句子，和選擇題的例句沒有關聯。 */
export const FillSchema = z.object({
  sentence: z.string(), // 另一個用到這個字的句子（不同於 example）
  sentence_zh: z.string(),
  accepted: z.array(z.string()), // 放進空格也通順的近義詞（照空格需要的詞形）
  near: z.array(z.object({ word: z.string(), reason_zh: z.string() })), // 容易想到但不適合這個情境的字
});

export const WordSchema = z.object({
  word: z.string(),
  pos: z.string(),
  cefr: z.enum(CEFR),
  meaning_zh: z.string(),
  definition_en: z.string(),
  example: z.string(),
  example_zh: z.string(),
  distractors: z.array(z.string()), // 這個字專用的 3 個錯誤選項（舊資料可能沒有）
  theme: z.string().optional(), // 主題 id（節日、季節、生活情境），一般單字為 ""
  fill: FillSchema.optional(), // 舊資料沒有
});

/** 給 AI 的結構：theme 和 fill 都必填。 */
export const GenWordSchema = WordSchema.extend({ theme: z.string(), fill: FillSchema });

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
  words: z.array(GenWordSchema),
  grammar: z.array(GrammarSchema),
});

/** 這一輪混入的主題（程式依日期決定，存在練習紀錄裡給畫面顯示）。 */
export interface LessonTheme {
  id: string;
  zh: string;
  emoji: string;
}

export type Word = z.infer<typeof WordSchema>;
export type Grammar = z.infer<typeof GrammarSchema>;
export type Fill = z.infer<typeof FillSchema>;
export interface DailyContent {
  words: Word[];
  grammar: Grammar[];
  themes?: LessonTheme[];
}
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
