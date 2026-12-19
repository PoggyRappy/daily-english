// AI 回傳內容的結構。數量、字數等規則在 validate.ts 另外檢查。
import { z } from 'zod';

export const WordSchema = z.object({
  word: z.string(),
  pos: z.string(),
  cefr: z.enum(['B2', 'C1']),
  definition_en: z.string(),
  meaning_zh: z.string(),
  example: z.string(),
});

export const QuestionSchema = z.object({
  id: z.string(),
  type: z.enum(['grammar', 'reading']),
  topic: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  answer: z.enum(['A', 'B', 'C', 'D']),
  explanation_en: z.string(),
  explanation_zh: z.string(),
});

export const DailyContentSchema = z.object({
  words: z.array(WordSchema),
  article: z.object({
    title: z.string(),
    text: z.string(),
    word_count: z.number(),
  }),
  questions: z.array(QuestionSchema),
});

export const GradeResultSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      correct: z.boolean(),
      user_answer: z.string(),
      answer: z.string(),
      feedback_en: z.string(),
      feedback_zh: z.string(),
    }),
  ),
  score: z.string(),
  review_words: z.array(z.string()),
});

export type Word = z.infer<typeof WordSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type DailyContent = z.infer<typeof DailyContentSchema>;
export type GradeResult = z.infer<typeof GradeResultSchema>;
export type Choice = 'A' | 'B' | 'C' | 'D';
export type Answers = Record<string, Choice>;
