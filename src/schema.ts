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
  memory_zh: z.string().optional(), // 記憶小提示：字根字首拆解或聯想（舊資料沒有）
  emoji: z.string().optional(), // 代表意思或情境的 1 個 emoji（舊資料沒有）
});

/** 給 AI 的結構：theme、fill、記憶提示和 emoji 都必填。 */
export const GenWordSchema = WordSchema.extend({ theme: z.string(), fill: FillSchema, memory_zh: z.string(), emoji: z.string() });

/**
 * 文法區的題型：
 * choice 選出填入空格的字；verb 依括號裡的原形打出正確動詞形式；idiom 選出片語在句子裡的意思。
 * 找錯誤四種：error 找出句子裡錯的部分；error_sentence 4 句裡選出有錯的那句；
 * error_right 4 句裡選出唯一正確的那句；error_fix 句子裡錯的部分用 [ ] 標出，打字改正。
 */
export const GRAMMAR_FORMATS = ['choice', 'error', 'verb', 'idiom', 'error_sentence', 'error_right', 'error_fix'] as const;
export type GrammarFormat = (typeof GRAMMAR_FORMATS)[number];
/** 找錯誤的四種題型：每輪出其中一種，輪流換。 */
export const ERROR_FORMATS = ['error', 'error_sentence', 'error_right', 'error_fix'] as const satisfies readonly GrammarFormat[];
export type ErrorFormat = (typeof ERROR_FORMATS)[number];
export const isErrorFormat = (f: string | undefined): f is ErrorFormat => (ERROR_FORMATS as readonly string[]).includes(f ?? '');

export const GrammarSchema = z.object({
  id: z.string(),
  format: z.enum(GRAMMAR_FORMATS).optional(), // 舊資料沒有，視為 choice
  topic: z.string(), // 文法點英文名稱；idiom 題放片語本身
  question: z.string(),
  options: z.array(z.string()), // verb 題為空陣列
  answer: z.enum(['A', 'B', 'C', 'D']),
  accepted: z.array(z.string()).optional(), // verb：可接受的答案；error：錯的部分改正後的寫法
  explanation_zh: z.string(),
  explanation_en: z.string(),
});

/** 給 AI 的結構：format 和 accepted 必填。 */
export const GenGrammarSchema = GrammarSchema.extend({ format: z.enum(GRAMMAR_FORMATS), accepted: z.array(z.string()) });

export const DailyContentSchema = z.object({
  words: z.array(GenWordSchema),
  grammar: z.array(GenGrammarSchema),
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
export type ExerciseType =
  | 'cloze'
  | 'zh2en'
  | 'spell'
  | 'grammar'
  | 'error' // 找出句子裡錯的那段
  | 'errsent' // 選出有錯的句子
  | 'rightsent' // 選出唯一正確的句子
  | 'errfix' // 錯的部分已標出，打字改正
  | 'verb'
  | 'idiom';

/** 一題的作答結果（只記第一次作答）。 */
export interface ItemResult {
  kind: 'new' | 'review' | 'grammar';
  ref: string; // 單字或文法題 id
  type: ExerciseType;
  correct: boolean;
  hinted?: boolean; // 作答前用過提示
}
