import type { DailyContent } from '../schema';

const WORDS = [
  'meticulous', 'ubiquitous', 'pragmatic', 'resilient', 'scrutinize',
  'ambiguous', 'mitigate', 'tenacious', 'alleviate', 'candid',
];

/** 一份合格的每日內容（10 個字、短文約 170 字、文法 3 題 + 閱讀 2 題）。 */
export function validContent(): DailyContent {
  const words = WORDS.map((w, i) => ({
    word: w,
    pos: 'adj.',
    cefr: (i < 5 ? 'B2' : 'C1') as 'B2' | 'C1',
    definition_en: `definition of ${w}`,
    meaning_zh: '中文',
    example: `The manager said that the new plan was quite ${w} for everyone on the team.`,
  }));
  const sentences = WORDS.map(
    (w) => `Our team found that being ${w} at work makes a real difference in how projects turn out each quarter.`,
  );
  const text = sentences.join(' ');
  return {
    words,
    article: { title: 'Work Habits', text, word_count: 0 },
    questions: [
      ...[1, 2, 3].map((n) => ({
        id: `Q${n}`,
        type: 'grammar' as const,
        topic: n === 1 ? 'present perfect' : 'relative clauses',
        question: `Grammar question ${n}`,
        options: ['A. a', 'B. b', 'C. c', 'D. d'],
        answer: 'A' as const,
        explanation_en: 'because',
        explanation_zh: '因為',
      })),
      ...[4, 5].map((n) => ({
        id: `Q${n}`,
        type: 'reading' as const,
        topic: 'reading comprehension',
        question: `Reading question ${n}`,
        options: ['A. a', 'B. b', 'C. c', 'D. d'],
        answer: 'B' as const,
        explanation_en: 'because',
        explanation_zh: '因為',
      })),
    ],
  };
}
