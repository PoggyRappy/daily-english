import { containsWord, countWords, findWordForm, isLearned, validateDailyContent } from '../validate';
import { validContent } from '../__fixtures__/content';

describe('validateDailyContent', () => {
  test('合格內容通過', () => {
    expect(validateDailyContent(validContent(), []).ok).toBe(true);
  });

  test('只有 9 個單字會被拒絕', () => {
    const c = validContent();
    c.words = c.words.slice(0, 9);
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('單字數應為 10，實際 9');
  });

  test('結構不對（缺欄位）會被拒絕', () => {
    expect(validateDailyContent({ words: [] }, []).ok).toBe(false);
  });

  test('出現已學過的單字會被拒絕（含詞形變化、不分大小寫）', () => {
    const r = validateDailyContent(validContent(), ['Mitigated']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain('已學過的單字：mitigate');
  });

  test('例句沒有用到單字會被拒絕（填空題做不出來）', () => {
    const c = validContent();
    c.words[0].example = 'This sentence does not contain the target word at all.';
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch('例句沒有用到單字：meticulous');
  });

  test('例句字數只擋太離譜的（少於 5 或多於 30 字）', () => {
    const c = validContent();
    c.words[0].example = 'She is meticulous.'; // 3 字
    expect(validateDailyContent(c, []).ok).toBe(false);
    c.words[0].example = 'She is very meticulous about details.'; // 6 字：可接受
    expect(validateDailyContent(c, []).ok).toBe(true);
  });

  test('文法題要正好 2 題、各 4 個選項', () => {
    const c = validContent();
    c.grammar = c.grammar.slice(0, 1);
    expect(validateDailyContent(c, []).ok).toBe(false);
    const d = validContent();
    d.grammar[0].options = ['A. x', 'B. y', 'C. z'];
    expect(validateDailyContent(d, []).ok).toBe(false);
  });

  test('distractors 數量不對、重複或是單字本身會被拒絕', () => {
    const c = validContent();
    c.words[0].distractors = ['a', 'b'];
    c.words[1].distractors = ['dup', 'dup', 'c'];
    c.words[2].distractors = ['pragmatic', 'x', 'y'];
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.filter((e) => e.includes('distractors'))).toHaveLength(3);
  });

  test('C1 比例錯誤會被拒絕', () => {
    const c = validContent();
    c.words[0].cefr = 'C1';
    expect(validateDailyContent(c, []).ok).toBe(false);
  });
});

describe('詞形比對', () => {
  test.each([
    ['She scrutinized the report.', 'scrutinize', 'scrutinized'],
    ['It alleviates pain.', 'alleviate', 'alleviates'],
    ['They carried out the plan.', 'carry out', 'carried out'],
    ['The stopping point.', 'stop', 'stopping'],
  ])('"%s" 含有 %s（%s）', (text, word, form) => {
    expect(containsWord(text, word)).toBe(true);
    expect(findWordForm(text, word)).toBe(form);
  });

  test('不會把別的字誤判成同一個字', () => {
    expect(containsWord('a candidate', 'candid')).toBe(false);
    expect(isLearned('candid', ['candidate'])).toBe(false);
  });

  test('數字也算一個字', () => {
    expect(countWords('In 2020, she earned 3 awards.')).toBe(6);
  });
});
