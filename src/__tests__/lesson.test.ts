import { BLANK, blankSentence, buildLesson, checkAnswer, pickDistractors, stripLetter, type Exercise } from '../lesson';
import { validContent } from '../__fixtures__/content';

// 固定的亂數，讓結果可重現
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('例句挖空：用實際出現的詞形，不會挖到別的字', () => {
  expect(blankSentence('She scrutinized every candidate.', 'scrutinize')).toEqual({
    sentence: `She ${BLANK} every candidate.`,
    form: 'scrutinized',
  });
  expect(blankSentence('The candidate was candid.', 'candid')?.sentence).toBe(`The candidate was ${BLANK}.`);
  expect(blankSentence('No match here.', 'candid')).toBeNull();
});

test('干擾選項優先挑同詞性、不含答案本身', () => {
  const words = validContent().words;
  const target = words[4]; // scrutinize（v.）
  const ds = pickDistractors(target, words, 3, seeded());
  expect(ds).toHaveLength(3);
  expect(ds.map((d) => d.word)).not.toContain(target.word);
  expect(ds.every((d) => d.pos === 'v.' || words.filter((w) => w.pos === 'v.').length < 4)).toBe(true);
  expect(ds.filter((d) => d.pos === 'v.')).toHaveLength(2); // 只有另外 2 個動詞
});

describe('buildLesson', () => {
  const c = validContent();
  const steps = buildLesson(c.words, c.grammar, [c.words[0]], seeded());
  const exercises = steps.filter((s) => s.kind === 'exercise').map((s) => (s as { exercise: Exercise }).exercise);

  test('順序：複習 → 每個新字（介紹 + 練習）→ 2 題文法', () => {
    expect(steps[0]).toMatchObject({ kind: 'exercise', exercise: { kind: 'review' } });
    expect(steps[1]).toMatchObject({ kind: 'intro', word: { word: 'meticulous' } });
    expect(steps[2]).toMatchObject({ kind: 'exercise', exercise: { kind: 'new', ref: 'meticulous' } });
    expect(steps.slice(-2).map((s) => s.kind === 'exercise' && s.exercise.type)).toEqual(['grammar', 'grammar']);
    expect(steps).toHaveLength(1 + 10 * 2 + 2);
  });

  test('新字題型輪流：填空 → 看中文選英文 → 拼字', () => {
    const types = exercises.filter((e) => e.kind === 'new').map((e) => e.type);
    expect(types.slice(0, 6)).toEqual(['cloze', 'zh2en', 'spell', 'cloze', 'zh2en', 'spell']);
  });

  test('選擇題有 4 個不重複的選項，且包含正確答案', () => {
    for (const e of exercises.filter((x) => x.options)) {
      expect(e.options).toHaveLength(4);
      expect(new Set(e.options).size).toBe(4);
      expect(e.options).toContain(e.answer);
    }
  });

  test('填空題的題目有空格、答案不會出現在題目裡', () => {
    const cloze = exercises.find((e) => e.type === 'cloze')!;
    expect(cloze.prompt).toContain(BLANK);
    expect(cloze.prompt.toLowerCase()).not.toContain(cloze.answer.toLowerCase());
  });

  test('文法題選項去掉字母前綴，答案對應正確', () => {
    const g = exercises.find((e) => e.type === 'grammar')!;
    expect(g.options).toContain('has lived');
    expect(g.answer).toBe('has lived');
  });
});

test('拼字題不分大小寫、接受原形或例句中的詞形', () => {
  const c = validContent();
  const steps = buildLesson(c.words.slice(0, 3), [], [], seeded());
  const spell = steps.find((s) => s.kind === 'exercise' && s.exercise.type === 'spell');
  const ex = (spell as { exercise: Exercise }).exercise;
  expect(checkAnswer(ex, ' PRAGMATIC ')).toBe(true);
  expect(checkAnswer(ex, 'pragmatik')).toBe(false);
});

test('stripLetter', () => {
  expect(stripLetter('A. has lived')).toBe('has lived');
  expect(stripLetter('D) is living')).toBe('is living');
  expect(stripLetter('no prefix')).toBe('no prefix');
});
