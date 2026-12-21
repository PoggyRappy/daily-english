export const WORDS = [
  'meticulous', 'ubiquitous', 'pragmatic', 'resilient', 'scrutinize',
  'ambiguous', 'mitigate', 'tenacious', 'alleviate', 'candid',
];

/** 一份合格的關卡內容（10 個字、6 題文法區題目）。 */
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
      memory_zh: `記憶${i}：拆成字根記`,
      emoji: '💡',
      fill: {
        sentence: `Everyone at the meeting agreed that her reply was ${w} and clear.`,
        sentence_zh: `會議上大家都同意她的回覆${i}又清楚。`,
        accepted: [] as string[],
        near: [{ word: `${w}ish`, reason_zh: '語氣不對，這裡要用原本的字' }],
      },
    })),
    grammar: [
      ...[1, 2].map((n) => ({
        id: `G${n}`,
        format: 'choice' as const,
        topic: ['present perfect', 'relative clauses'][n - 1],
        question: `She ___ here since 2020. (${n})`,
        options: ['A. has lived', 'B. lived', 'C. lives', 'D. is living'],
        answer: 'A' as const,
        accepted: [] as string[],
        explanation_zh: 'since 搭配現在完成式',
        explanation_en: 'Since + a point in time takes the present perfect.',
      })),
      {
        id: 'G3',
        format: 'error' as const,
        topic: 'past simple',
        question: 'She has gone to the bank yesterday afternoon.',
        options: ['A. has gone', 'B. to', 'C. the bank', 'D. afternoon'],
        answer: 'A' as const,
        accepted: ['went'],
        explanation_zh: '有 yesterday 要用過去式 went',
        explanation_en: 'Yesterday needs the past simple.',
      },
      {
        id: 'G4',
        format: 'verb' as const,
        topic: 'future perfect',
        question: 'By next June, she ___ (finish) her degree.',
        options: [] as string[],
        answer: 'A' as const,
        accepted: ['will have finished', "will've finished"],
        explanation_zh: 'by + 未來時間點用未來完成式',
        explanation_en: 'By + a future time takes the future perfect.',
      },
      {
        id: 'G5',
        format: 'idiom' as const,
        topic: 'a piece of cake',
        question: "Don't worry about the test; it will be a piece of cake.",
        options: ['A. 非常簡單', 'B. 一塊蛋糕', 'C. 令人期待', 'D. 一點點'],
        answer: 'A' as const,
        accepted: [] as string[],
        explanation_zh: '口語，形容事情很容易',
        explanation_en: 'Something very easy.',
      },
      {
        id: 'G6',
        format: 'idiom' as const,
        topic: 'put off',
        question: 'We had to put off the meeting until next week.',
        options: ['A. 延後', 'B. 取消', 'C. 脫下', 'D. 提前'],
        answer: 'A' as const,
        accepted: [] as string[],
        explanation_zh: '片語動詞，把事情延到之後再做',
        explanation_en: 'To postpone something.',
      },
    ],
  };
}
