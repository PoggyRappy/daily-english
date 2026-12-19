import { containsWord, countWords, isLearned, validateDailyContent } from '../validate';
import { validContent } from '../__fixtures__/content';

describe('validateDailyContent（步驟 2 的檢查）', () => {
  test('合格內容通過，word_count 由程式重算', () => {
    const c = validContent();
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.content.article.word_count).toBe(countWords(c.article.text));
  });

  test('只有 9 個單字會被拒絕', () => {
    const c = validContent();
    c.words = c.words.slice(0, 9);
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('單字數應為 10，實際 9');
  });

  test('結構不對（缺欄位）會被拒絕', () => {
    const r = validateDailyContent({ words: [] }, []);
    expect(r.ok).toBe(false);
  });

  test('出現已學過的單字會被拒絕（含詞形變化、不分大小寫）', () => {
    const r = validateDailyContent(validContent(), ['Mitigated']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain('已學過的單字：mitigate');
  });

  test('題型比例錯誤會被拒絕', () => {
    const c = validContent();
    c.questions[0].type = 'reading';
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
  });

  test('短文太短會被拒絕', () => {
    const c = validContent();
    c.article.text = c.words.map((w) => w.word).join(' ');
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.some((e) => e.startsWith('短文應為 150–200 字'))).toBe(true);
  });
});

describe('詞形比對', () => {
  test.each([
    ['She scrutinized the report.', 'scrutinize'],
    ['It alleviates pain.', 'alleviate'],
    ['They carried out the plan.', 'carry out'],
    ['The stopping point.', 'stop'],
  ])('"%s" 含有 %s', (text, word) => {
    expect(containsWord(text, word)).toBe(true);
  });

  test('不會把別的字誤判成同一個字', () => {
    expect(containsWord('a candidate', 'candid')).toBe(false);
    expect(isLearned('candid', ['candidate'])).toBe(false);
  });
});

test('數字也算一個字', () => {
  expect(countWords('In 2020, she earned 3 awards.')).toBe(6);
});
