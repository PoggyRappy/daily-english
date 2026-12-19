import { BLANK, blankSentence, buildLesson, checkAnswer, interleave, pickDistractors, retryExercise, stripLetter } from '../lesson';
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
  const exercises = buildLesson(c.words, c.grammar, [c.words[0]], seeded());

  test('每個字、每題文法各出一題，沒有先給答案的介紹卡', () => {
    expect(exercises).toHaveLength(1 + 10 + 4);
    expect(exercises.filter((e) => e.kind === 'grammar')).toHaveLength(4);
  });

  test('順序是打散的，不是照 AI 給的單字順序', () => {
    const order = exercises.filter((e) => e.kind === 'new').map((e) => e.ref);
    expect(order).not.toEqual(c.words.map((w) => w.word));
    expect([...order].sort()).toEqual(c.words.map((w) => w.word).sort());
  });

  test('文法題穿插在中間：不在第一題、不會連續兩題', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const ex = buildLesson(c.words, c.grammar, [], seeded(seed));
      const pos = ex.map((e, i) => (e.kind === 'grammar' ? i : -1)).filter((i) => i >= 0);
      expect(pos).toHaveLength(4);
      expect(pos[0]).toBeGreaterThan(0);
      for (let i = 1; i < pos.length; i++) expect(pos[i] - pos[i - 1]).toBeGreaterThan(1);
    }
  });

  test('新字只出有中文提示的選擇題（填空、看中文選英文），兩種都有', () => {
    const types = new Set(exercises.filter((e) => e.kind === 'new').map((e) => e.type));
    expect(types).toEqual(new Set(['cloze', 'zh2en']));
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

test('interleave 保留全部項目與原本順序', () => {
  const out = interleave([1, 2, 3, 4, 5, 6], [100, 200], seeded());
  expect(out.filter((x) => x < 100)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(out.filter((x) => x >= 100)).toEqual([100, 200]);
});

test('答錯重練：單字題改成拼字，不分大小寫、接受原形或例句中的詞形', () => {
  const c = validContent();
  const first = buildLesson([c.words[2]], [], [], seeded())[0];
  const ex = retryExercise(first, seeded());
  expect(ex.type).toBe('spell');
  expect(ex.id).toBe(`${first.id}:retry`);
  expect(checkAnswer(ex, ' PRAGMATIC ')).toBe(true);
  expect(checkAnswer(ex, 'pragmatik')).toBe(false);
});

test('stripLetter', () => {
  expect(stripLetter('A. has lived')).toBe('has lived');
  expect(stripLetter('D) is living')).toBe('is living');
  expect(stripLetter('no prefix')).toBe('no prefix');
});
