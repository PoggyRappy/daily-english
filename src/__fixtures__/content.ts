export const WORDS = [
  'meticulous', 'ubiquitous', 'pragmatic', 'resilient', 'scrutinize',
  'ambiguous', 'mitigate', 'tenacious', 'alleviate', 'candid',
];

/** 一份合格的關卡內容（10 個字、4 題文法）。 */
export function validContent() {
  return {
    words: WORDS.map((w, i) => ({
      word: w,
      pos: i === 4 || i === 6 || i === 8 ? 'v.' : 'adj.',
      cefr: (i < 6 ? 'B2' : 'C1') as 'B2' | 'C1', // 難度 3：B2 6 個、C1 4 個
      meaning_zh: `中文${i}`,
      definition_en: `definition of ${w}`,
      example: `The manager said the new plan was quite ${w} for the whole team.`,
      example_zh: `經理說新計畫對整個團隊來說相當${i}。`,
      distractors: [`${w}x`, `${w}y`, `${w}z`],
      theme: '',
      fill: {
        sentence: `Everyone at the meeting agreed that her reply was ${w} and clear.`,
        sentence_zh: `會議上大家都同意她的回覆${i}又清楚。`,
        accepted: [] as string[],
        near: [{ word: `${w}ish`, reason_zh: '語氣不對，這裡要用原本的字' }],
      },
    })),
    grammar: [1, 2, 3, 4].map((n) => ({
      id: `G${n}`,
      topic: ['present perfect', 'relative clauses', 'passive voice', 'conditionals'][n - 1],
      question: `She ___ here since 2020. (${n})`,
      options: ['A. has lived', 'B. lived', 'C. lives', 'D. is living'],
      answer: 'A' as const,
      explanation_zh: 'since 搭配現在完成式',
      explanation_en: 'Since + a point in time takes the present perfect.',
    })),
  };
}
