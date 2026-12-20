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

describe('IELTS 程度、主題字、拼字題', () => {
  test('各難度的單字程度數量加起來剛好', async () => {
    const { levelCounts } = await import('../game');
    expect(levelCounts(10, 1)).toEqual({ B1: 6, B2: 4 });
    expect(levelCounts(10, 3)).toEqual({ B2: 6, C1: 4 });
    expect(levelCounts(10, 5)).toEqual({ C1: 6, C2: 4 });
    for (const n of [5, 8, 12, 15]) for (let d = 1; d <= 5; d++) {
      expect(Object.values(levelCounts(n, d)).reduce((a, b) => a + (b ?? 0), 0)).toBe(n);
    }
  });

  test('難度 1 要 B1 字，給 B2/C1 會被拒絕', () => {
    const r = validateDailyContent(validContent(), [], { wordsPerDay: 10, difficulty: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('B1 單字數應為 6');
  });

  test('主題字數量要剛好，theme 只能用給定的 id', () => {
    const themes = [{ id: 'christmas', kind: 'holiday' as const, topic: 'Christmas', zh: '聖誕節', emoji: '🎄', count: 2 }];
    const c = validContent();
    c.words[0].theme = 'christmas';
    let r = validateDailyContent(c, [], { wordsPerDay: 10, difficulty: 3, themes });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('主題「christmas」的單字應為 2 個，實際 1');
    c.words[1].theme = 'christmas';
    expect(validateDailyContent(c, [], { wordsPerDay: 10, difficulty: 3, themes }).ok).toBe(true);
    c.words[2].theme = 'halloween';
    expect(validateDailyContent(c, [], { wordsPerDay: 10, difficulty: 3, themes }).ok).toBe(false);
  });

  test('拼字題句子要用到單字、和例句不同；accepted 不能是答案', () => {
    const c = validContent();
    c.words[0].fill!.sentence = c.words[0].example;
    c.words[1].fill!.sentence = 'This sentence does not use the target word at all.';
    c.words[3].fill!.accepted = ['resilient'];
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const e = r.errors.join('\n');
      expect(e).toMatch('meticulous 的 fill.sentence 要和 example 不同');
      expect(e).toMatch('fill.sentence 沒有用到單字：ubiquitous');
      expect(e).toMatch('resilient 的 fill.accepted');
    }
  });

  test('near 不合格的直接拿掉，不會讓整份題目重做；衍生字（-ion、-ly）可以當 near', () => {
    const c = validContent();
    const w = c.words[4]; // scrutinize
    w.fill!.near = [
      { word: 'scrutinized', reason_zh: '詞形變化，不算 near' },
      { word: 'scrutiny', reason_zh: '這是名詞，空格要動詞' },
      { word: 'examine', reason_zh: '' },
    ];
    c.words[2].fill!.near = [];
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.content.words[4].fill!.near.map((n) => n.word)).toEqual(['scrutiny']);
      expect(r.content.words[2].fill!.near).toEqual([]);
    }
  });

  test('實際失敗的例子：celebrate 配 celebration、frequent 配 frequently 都要通過', async () => {
    const { inflections } = await import('../validate');
    expect(inflections('celebrate')).not.toContain('celebration');
    expect(inflections('frequent')).not.toContain('frequently');
    expect(inflections('celebrate')).toContain('celebrated');
  });
});

describe('文法區題型檢查', () => {
  test('題型數量不對會被拒絕', () => {
    const c = validContent();
    c.grammar[4].format = 'choice';
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toMatch('format 為 idiom 的題目應為 1 題，實際 0 題');
  });
  test('找錯誤題的選項要依序出現在句子裡，且要附改正寫法', () => {
    const c = validContent();
    c.grammar[2].options = ['A. to', 'B. has gone', 'C. the bank', 'D. afternoon'];
    c.grammar[2].accepted = [];
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join('\n')).toMatch('要依序、原封不動地出現在 question 裡');
      expect(r.errors.join('\n')).toMatch('改正後的寫法');
    }
  });
  test('動詞題要有括號原形、沒有選項；片語要出現在句子裡；選項不能重複', () => {
    const c = validContent();
    c.grammar[3].question = 'By next June, she ___ her degree.';
    c.grammar[4].topic = 'break the ice';
    c.grammar[0].options = ['A. has lived', 'B. Has lived', 'C. lives', 'D. lived'];
    const r = validateDailyContent(c, []);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const e = r.errors.join('\n');
      expect(e).toMatch('括號裡附上動詞原形');
      expect(e).toMatch('topic 是片語本身');
      expect(e).toMatch('G1 的 4 個選項不能重複');
    }
  });
});

test('同一輪的文法點不能重複', () => {
  const c = validContent();
  c.grammar[1].topic = 'Present Perfect';
  const r = validateDailyContent(c, []);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors.join('\n')).toMatch('同一輪的文法點不能重複：present perfect');
});
