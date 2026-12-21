import { validContent } from '../__fixtures__/content';
import { buildLesson, isTyped, judgeSpelling, sentenceWithAnswer } from '../lesson';
import type { Grammar } from '../schema';
import { DEFAULT_SETTINGS, validateDailyContent } from '../validate';
import { IDIOM_KINDS, pickVariety } from '../variety';

const errorFix = (): Grammar & { format: 'error_fix'; accepted: string[] } => ({
  id: 'G3',
  format: 'error_fix',
  topic: 'past simple',
  question: 'She [has gone] to the bank yesterday afternoon.',
  options: [],
  answer: 'A',
  accepted: ['went'],
  explanation_zh: '有 yesterday 要用過去式 went',
  explanation_en: 'Yesterday needs the past simple.',
});

const sentences = ['A. He has lived here since 2015.', 'B. They have finished it yesterday.', 'C. We have known her for years.', 'D. I have never seen snow.'];

test('片語種類和找錯誤題型每套輪流換', () => {
  expect(IDIOM_KINDS.length).toBeGreaterThanOrEqual(8);
  const kinds = new Set(Array.from({ length: 8 }, (_, i) => pickVariety(i + 1).idiomKind.id));
  expect(kinds.size).toBe(IDIOM_KINDS.length);
  expect([1, 2, 3, 4].map((n) => pickVariety(n).errorFormat)).toEqual(['error', 'error_sentence', 'error_right', 'error_fix']);
  expect(pickVariety(5).errorFormat).toBe('error');
});

describe('新的找錯誤題型', () => {
  test('改正錯誤（error_fix）合格會通過', () => {
    const c = validContent();
    c.grammar[2] = errorFix() as never;
    const r = validateDailyContent(c, [], { ...DEFAULT_SETTINGS, errorFormat: 'error_fix' });
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  test('改正錯誤沒有用 [ ] 標出錯處、或答案和錯的一樣，會被拒絕', () => {
    const c = validContent();
    c.grammar[2] = { ...errorFix(), question: 'She has gone to the bank yesterday afternoon.', accepted: ['has gone'] } as never;
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join('\n')).toMatch('用一組 [ ] 標出錯的那段');
    }
  });

  test('選出有錯的句子（error_sentence）要附改正後的句子', () => {
    const c = validContent();
    const g = { ...c.grammar[2], format: 'error_sentence' as const, question: '', options: sentences, answer: 'B' as const, accepted: ['They finished it yesterday.'] };
    c.grammar[2] = g as never;
    expect(validateDailyContent(c, []).ok).toBe(true);
    c.grammar[2] = { ...g, accepted: [] } as never;
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
  });

  test('找錯誤題型和這一套指定的不同會被拒絕', () => {
    const r = validateDailyContent(validContent(), [], { ...DEFAULT_SETTINGS, errorFormat: 'error_right' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('找錯誤題 format 要用 error_right');
  });

  test('出過的片語不能再出', () => {
    const r = validateDailyContent(validContent(), [], { ...DEFAULT_SETTINGS, usedIdioms: ['a piece of cake'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('之前出過了');
  });

  test('組題：改正錯誤是打字題，選句子題的選項是整句', () => {
    const c = validContent();
    c.grammar[2] = errorFix() as never;
    c.grammar[0] = { ...c.grammar[0], format: 'error_right', question: '', options: sentences, answer: 'C' } as never;
    const ex = buildLesson([], c.grammar, [], () => 0.3);
    const fix = ex.find((e) => e.type === 'errfix')!;
    expect(isTyped(fix)).toBe(true);
    expect(fix.wrong).toBe('has gone');
    expect(judgeSpelling(fix, 'Went').verdict).toBe('correct');
    expect(sentenceWithAnswer(fix)).toBe('She went to the bank yesterday afternoon.');
    const right = ex.find((e) => e.type === 'rightsent')!;
    expect(right.answer).toBe('We have known her for years.');
    expect(right.options).toHaveLength(4);
  });
});
