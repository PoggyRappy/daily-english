import { validContent } from '../__fixtures__/content';
import { buildLesson, isPractice, recallExercise, recallLimit } from '../lesson';
import { validateDailyContent } from '../validate';

const rng = () => 0.42;

test('答對的新字換一種題型再考一次，不計分', () => {
  const c = validContent();
  const ex = buildLesson(c.words, [], [], rng);
  for (const e of ex) {
    const again = recallExercise(e, rng)!;
    expect(again).not.toBeNull();
    expect(again.type).not.toBe(e.type);
    expect(again.ref).toBe(e.ref);
    expect(again.id).toBe(`${e.id}:again`);
    expect(isPractice(again)).toBe(true);
  }
  expect(isPractice(ex[0])).toBe(false);
});

test('複習字和文法題不會再記一次', () => {
  const c = validContent();
  const ex = buildLesson([], c.grammar, [c.words[0]], rng);
  expect(ex.map((e) => recallExercise(e, rng)).every((x) => x === null)).toBe(true);
});

test('一輪最多約三成的字再記一次，至少 2 個', () => {
  expect([5, 10, 20, 30].map(recallLimit)).toEqual([2, 3, 6, 9]);
});

test('記憶提示和 emoji 要合格', () => {
  const c = validContent();
  c.words[0].memory_zh = '';
  c.words[1].emoji = 'idea';
  const r = validateDailyContent(c, []);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.errors.join('\n')).toMatch('memory_zh');
    expect(r.errors.join('\n')).toMatch('emoji 要是 1 個 emoji');
  }
});
