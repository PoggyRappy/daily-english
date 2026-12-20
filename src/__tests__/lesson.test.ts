import {
  BLANK,
  blankSentence,
  buildLesson,
  checkAnswer,
  editDistance,
  hintState,
  judgeSpelling,
  spellingKey,
  inflect,
  inflectionOf,
  interleave,
  maxHints,
  pickDistractors,
  retryExercise,
  sentenceWithAnswer,
  stripLetter,
} from '../lesson';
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
    expect(exercises).toHaveLength(1 + 10 + 5);
    expect(exercises.filter((e) => e.kind === 'grammar')).toHaveLength(5);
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
      expect(pos).toHaveLength(5);
      expect(pos[0]).toBeGreaterThan(0);
      for (let i = 1; i < pos.length; i++) expect(pos[i] - pos[i - 1]).toBeGreaterThan(1);
    }
  });

  test('新字三種題型都有，每個字一輪只出一題', () => {
    const news = exercises.filter((e) => e.kind === 'new');
    expect(new Set(news.map((e) => e.type))).toEqual(new Set(['cloze', 'zh2en', 'spell']));
    expect(new Set(news.map((e) => e.ref)).size).toBe(news.length);
  });

  test('拼字題用另一個句子（fill），和選擇題的例句無關', () => {
    for (const e of exercises.filter((x) => x.type === 'spell')) {
      expect(e.prompt).toContain(BLANK);
      expect(e.prompt.startsWith('Everyone at the meeting')).toBe(true);
      expect(e.sentence).toBe(e.word!.fill!.sentence);
    }
  });

  test('主題字標上主題標籤', () => {
    const w = c.words.map((x, i) => (i === 0 ? { ...x, theme: 'christmas' } : x));
    const ex = buildLesson(w, [], [], seeded(), [{ id: 'christmas', zh: '聖誕節', emoji: '🎄' }]);
    expect(ex.find((e) => e.ref === 'meticulous')!.theme).toBe('🎄 聖誕節');
    expect(ex.filter((e) => e.theme)).toHaveLength(1);
  });

  test('選擇題有 4 個不重複的選項，且包含正確答案', () => {
    for (const e of exercises.filter((x) => x.options)) {
      expect(e.options).toHaveLength(4);
      expect(new Set(e.options).size).toBe(4);
      expect(e.options).toContain(e.answer);
    }
  });

  test('每題的錯誤選項各自獨立：用這個字自己的 distractors，不拿其他題的答案', () => {
    for (const e of exercises.filter((x) => x.word && x.options)) {
      const others = e.options!.filter((o) => o !== e.answer).map((o) => o.toLowerCase());
      expect(others.every((o) => o.startsWith(e.word!.word.toLowerCase()))).toBe(true); // 夾具的 distractors 是「單字+x/y/z」
    }
  });

  test('舊資料沒有 distractors 時，改用同一關的其他字', () => {
    const old = c.words.map(({ distractors: _d, fill: _f, ...w }) => w) as typeof c.words;
    const ex = buildLesson(old, [], [], seeded());
    for (const e of ex.filter((x) => x.type !== 'spell')) {
      expect(e.options).toHaveLength(4);
      expect(new Set(e.options).size).toBe(4);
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

test('答錯重練：同一種題型再出一次（不會變成看過答案的拼字題）', () => {
  const c = validContent();
  const first = buildLesson([c.words[2]], [], [], seeded())[0];
  const ex = retryExercise(first, seeded());
  expect(ex.type).toBe(first.type);
  expect(ex.id).toBe(`${first.id}:retry`);
  expect([...(ex.options ?? [])].sort()).toEqual([...(first.options ?? [])].sort());
});

describe('拼字題判斷', () => {
  const c = validContent();
  const w = {
    ...c.words[2],
    word: 'lend',
    pos: 'v.',
    fill: {
      sentence: 'Could you lend me your umbrella for the afternoon?',
      sentence_zh: '下午可以借我你的傘嗎？',
      accepted: ['loan'],
      near: [{ word: 'borrow', reason_zh: 'borrow 是借入；這裡是借給別人，要用 lend' }],
    },
  };
  const ex = buildLesson([w, ...c.words.slice(0, 2)], [], [], seeded()).find((e) => e.ref === 'lend')!;
  const spell = ex.type === 'spell' ? ex : { ...ex, type: 'spell' as const, answer: 'lend', accept: ['lend'], alts: ['loan'], near: w.fill.near };

  test('正確答案不分大小寫', () => {
    expect(judgeSpelling(spell, ' LEND ').verdict).toBe('correct');
    expect(checkAnswer(spell, 'lend')).toBe(true);
  });
  test('近義詞也算對，並說明標準答案', () => {
    const r = judgeSpelling(spell, 'loan');
    expect(r).toMatchObject({ verdict: 'accepted' });
    expect(checkAnswer(spell, 'loan')).toBe(true);
  });
  test('不適合情境的近似字：說明原因、不算錯', () => {
    const r = judgeSpelling(spell, 'borrow');
    expect(r.verdict).toBe('near');
    if (r.verdict === 'near') expect(r.note).toContain('借給別人');
    expect(checkAnswer(spell, 'borrow')).toBe(false);
  });
  test('拼錯一個字母先提醒一次，第二次算錯', () => {
    const long = { ...spell, answer: 'pragmatic', accept: ['pragmatic'], alts: [], near: [] };
    expect(judgeSpelling(long, 'pragmatik').verdict).toBe('typo');
    expect(judgeSpelling(long, 'pragmatik', true).verdict).toBe('wrong');
    expect(judgeSpelling(long, 'practical').verdict).toBe('wrong');
  });
  test('英式、美式拼法都算對', () => {
    expect(spellingKey('colour')).toBe(spellingKey('color'));
    expect(spellingKey('organised')).toBe(spellingKey('organized'));
    expect(spellingKey('centre')).toBe(spellingKey('center'));
    expect(spellingKey('travelling')).toBe(spellingKey('traveling'));
    const uk = { ...spell, answer: 'colour', accept: ['colour'], alts: [], near: [] };
    expect(judgeSpelling(uk, 'color')).toMatchObject({ verdict: 'correct' });
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
});

describe('提示', () => {
  const c = validContent();
  const ex = buildLesson(c.words, c.grammar, [], seeded());
  const choice = ex.find((e) => e.type === 'cloze' || e.type === 'zh2en')!;
  const grammar = ex.find((e) => e.type === 'grammar')!;

  test('選擇題：第 1 次給第一個字母，第 2 次刪掉 2 個錯誤選項（不會刪到答案）', () => {
    expect(hintState(choice, 0)).toEqual({ text: null, firstLetter: null, hidden: [], spellPrefix: null });
    expect(hintState(choice, 1)).toMatchObject({ firstLetter: choice.answer[0], hidden: [] });
    const h2 = hintState(choice, 2);
    expect(h2.hidden).toHaveLength(2);
    expect(h2.hidden).not.toContain(choice.answer);
    expect(maxHints(choice)).toBe(2);
  });

  test('文法題：第 1 次給考點', () => {
    expect(hintState(grammar, 1).text).toContain(grammar.grammar!.topic);
    expect(sentenceWithAnswer(grammar)).not.toContain('___');
  });

  test('拼字題：每次多填一個字母，最後一個字母留給自己', () => {
    const spell = ex.find((e) => e.type === 'spell')!;
    expect(spell.hint).not.toContain(spell.answer[0] + '_'); // 題目本身不再直接給第一個字母
    expect(hintState(spell, 1).spellPrefix).toBe(spell.answer.slice(0, 1));
    expect(hintState(spell, 3).spellPrefix).toBe(spell.answer.slice(0, 3));
    expect(maxHints(spell)).toBe(spell.answer.length - 1);
    expect(hintState(spell, 99).spellPrefix).toBe(spell.answer.slice(0, -1));
  });
});

test('錯誤選項套用和答案相同的詞形變化', () => {
  expect(inflectionOf('scrutinize', 'scrutinized')).toBe('ed');
  expect(inflectionOf('mitigate', 'mitigating')).toBe('ing');
  expect(inflectionOf('apply', 'applies')).toBe('s');
  expect(inflectionOf('candid', 'candid')).toBe('');
  expect(inflect('overlook', 'ed')).toBe('overlooked');
  expect(inflect('authorize', 'ed')).toBe('authorized');
  expect(inflect('deny', 'ed')).toBe('denied');
  expect(inflect('postpone', 'ing')).toBe('postponing');
  expect(inflect('agree', 'ing')).toBe('agreeing');
  expect(inflect('approach', 's')).toBe('approaches');
  expect(inflect('easy', 'ly')).toBe('easily');
  expect(inflect('give up', 'ed')).toBe('give up');
});

test('stripLetter', () => {
  expect(stripLetter('A. has lived')).toBe('has lived');
  expect(stripLetter('D) is living')).toBe('is living');
  expect(stripLetter('no prefix')).toBe('no prefix');
});

describe('文法區題型與大小寫', () => {
  const g = (q: string, options: string[]) => ({
    id: 'G9', topic: 't', question: q, options, answer: 'A' as const, explanation_zh: 'x', explanation_en: 'x',
  });
  test('句首空格的選項大寫、句中小寫（Had I known… / the film had already…）', () => {
    const start = buildLesson([], [g('___ I known about the delay, I would have left earlier.', ['A. had', 'B. have', 'C. did', 'D. if'])], [], seeded())[0];
    expect([...start.options!].sort()).toEqual(['Did', 'Had', 'Have', 'If']);
    expect(start.answer).toBe('Had');
    expect(sentenceWithAnswer(start)).toBe('Had I known about the delay, I would have left earlier.');
    const mid = buildLesson([], [g('By the time we arrived, the film ___ already started.', ['Had', 'Have', 'Has', 'Was'])], [], seeded())[0];
    expect([...mid.options!].sort()).toEqual(['had', 'has', 'have', 'was']);
    expect(checkAnswer(mid, 'had')).toBe(true);
    expect(sentenceWithAnswer(mid)).toBe('By the time we arrived, the film had already started.');
    const q = buildLesson([], [g('Where were you? ___ you finished the report?', ['A. Have', 'B. Had', 'C. Did', 'D. Has'])], [], seeded())[0];
    expect(q.options).toContain('Have');
    expect(q.prompt).toContain(BLANK);
  });
  test('I 和全大寫縮寫不會被改成小寫', () => {
    const mid = buildLesson([], [g('Yesterday ___ the report.', ['A. I finished', 'B. UN finished', 'C. She finish', 'D. We finishing'])], [], seeded())[0];
    expect([...mid.options!].sort()).toEqual(['I finished', 'UN finished', 'she finish', 'we finishing']);
  });

  const c = validContent();
  const ex = buildLesson([], c.grammar, [], seeded());
  test('找錯誤題：選項是句子裡的 4 段，答完念出改正後的句子', () => {
    const e = ex.find((x) => x.type === 'error')!;
    expect(e.options).toEqual(['has gone', 'to', 'the bank', 'afternoon']);
    expect(e.answer).toBe('has gone');
    expect(checkAnswer(e, 'has gone')).toBe(true);
    expect(sentenceWithAnswer(e)).toBe('She went to the bank yesterday afternoon.');
  });
  test('動詞形式題：打字作答，接受多種寫法、不分大小寫與多餘空白', () => {
    const e = ex.find((x) => x.type === 'verb')!;
    expect(e.prompt).toContain(BLANK);
    expect(checkAnswer(e, '  Will   have finished ')).toBe(true);
    expect(checkAnswer(e, 'will’ve finished')).toBe(true);
    expect(checkAnswer(e, 'will finish')).toBe(false);
    expect(sentenceWithAnswer(e)).toBe('By next June, she will have finished her degree.');
    expect(hintState(e, 2).spellPrefix).toBe('wi');
  });
  test('片語題：標出片語、選中文意思', () => {
    const e = ex.find((x) => x.type === 'idiom')!;
    expect(e.idiom).toBe('a piece of cake');
    expect(e.answer).toBe('非常簡單');
    expect(hintState(e, 1).text).toContain('字面');
  });
});

test('文法與片語的選項會洗牌（不會永遠是 A），找錯誤題保持句子順序', () => {
  const c = validContent();
  const firsts = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    const ex = buildLesson([], c.grammar, [], seeded(seed));
    firsts.add(ex.find((e) => e.type === 'idiom')!.options![0]);
    expect(ex.find((e) => e.type === 'error')!.options).toEqual(['has gone', 'to', 'the bank', 'afternoon']);
  }
  expect(firsts.size).toBeGreaterThan(1);
});
