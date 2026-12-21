// 用一關的內容組出 Duolingo 式的題目：新字、複習字和文法題隨機打散，文法題平均穿插在中間。
// 新字不先給答案：題目本身附中文提示，答完再看完整解釋；答錯的題目最後會改成拼字題再練一次。
// 題目全部由程式組出，AI 只負責單字資料，所以產生得快、題型也能自由變化。
import type { ExerciseType, Grammar, LessonTheme, Word } from './schema';
import { findWordMatch } from './validate';

export const BLANK = '_____';

export interface Exercise {
  id: string;
  kind: 'new' | 'review' | 'grammar';
  type: ExerciseType;
  ref: string; // 單字或文法題 id
  prompt: string; // 主要題目：挖空的例句、中文意思或文法題
  hint?: string; // 輔助說明
  options?: string[]; // 選擇題的選項；拼字題沒有
  answer: string; // 正確答案（選項文字或拼法）
  accept?: string[]; // 拼字題可接受的寫法（小寫）
  alts?: string[]; // 拼字題：也算對的近義詞（小寫）
  near?: { word: string; reason_zh: string }[]; // 拼字題：意思相近但不適合這個情境的字
  sentence?: string; // 完整句子（念出來、答完顯示用）
  sentenceZh?: string;
  theme?: string; // 主題標籤文字，例如「🎄 聖誕節」（找不到圖示時才顯示 emoji）
  themeId?: string; // 主題 id，畫面用來配對 icons.tsx 的圖示
  themeZh?: string;
  correction?: string; // 找錯誤題：錯的部分（或錯的那句）正確的寫法
  wrong?: string; // 改正錯誤題：句子裡標出來的錯誤寫法
  idiom?: string; // 片語題：句子裡要標出的片語
  word?: Word;
  grammar?: Grammar;
  lessonId?: number; // 來自哪一套題目（一輪可能跨兩套）
}

export type Rng = () => number;

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 把例句中的單字（含詞形變化）挖空；找不到就回傳 null。 */
export function blankSentence(example: string, word: string): { sentence: string; form: string } | null {
  const m = findWordMatch(example, word);
  if (!m) return null;
  return { sentence: example.slice(0, m.index) + BLANK + example.slice(m.index + m.form.length), form: m.form };
}

/** 干擾選項：優先挑同詞性的字，不足再補其他字。 */
export function pickDistractors(target: Word, pool: Word[], n: number, rng: Rng): Word[] {
  const others = pool.filter((w) => w.word.toLowerCase() !== target.word.toLowerCase());
  const samePos = shuffle(others.filter((w) => w.pos === target.pos), rng);
  const rest = shuffle(others.filter((w) => w.pos !== target.pos), rng);
  return [...samePos, ...rest].slice(0, n);
}

export type Inflection = '' | 's' | 'ed' | 'ing' | 'ly' | 'er' | 'est';

const CONS_Y = /[^aeiou]y$/;

/** 例句裡的詞形是原形加了哪一種變化。 */
export function inflectionOf(base: string, form: string): Inflection {
  const b = base.toLowerCase().trim();
  const f = form.toLowerCase().trim();
  if (f === b || !f.startsWith(b.replace(CONS_Y, '').replace(/e$/, ''))) return '';
  if (f.endsWith('ing')) return 'ing';
  if (f.endsWith('ed')) return 'ed';
  if (f.endsWith('est')) return 'est';
  if (f.endsWith('ly')) return 'ly';
  if (f.endsWith('er') && !b.endsWith('er')) return 'er';
  if (f.endsWith('s') && !b.endsWith('s')) return 's';
  return '';
}

/** 把原形套上同一種規則變化（不處理不規則變化與子音重複）。 */
export function inflect(base: string, kind: Inflection): string {
  const w = base.trim();
  if (!kind || w.includes(' ')) return w;
  const endsE = /e$/i.test(w) && !/ee$/i.test(w);
  switch (kind) {
    case 'ing':
      return (endsE ? w.slice(0, -1) : w) + 'ing';
    case 'ed':
      return CONS_Y.test(w) ? w.slice(0, -1) + 'ied' : /e$/i.test(w) ? w + 'd' : w + 'ed';
    case 's':
      return CONS_Y.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : w + 's';
    case 'ly':
      return CONS_Y.test(w) ? w.slice(0, -1) + 'ily' : /le$/i.test(w) ? w.slice(0, -1) + 'y' : w + 'ly';
    case 'er':
    case 'est':
      return CONS_Y.test(w) ? w.slice(0, -1) + 'i' + kind : /e$/i.test(w) ? w + kind.slice(1) : w + kind;
  }
}

/**
 * 每個字自己的錯誤選項：優先用 AI 為這個字出的 distractors，每題各不相同；
 * 舊資料沒有的話，才從同一關的其他字挑。
 */
export function distractorWords(word: Word, pool: Word[], rng: Rng): string[] {
  const own = [...new Set((word.distractors ?? []).map((d) => d.trim()).filter(Boolean))].filter(
    (d) => d.toLowerCase() !== word.word.toLowerCase(),
  );
  const extra = pickDistractors(word, pool, 3, rng)
    .map((w) => w.word)
    .filter((d) => !own.some((o) => o.toLowerCase() === d.toLowerCase()));
  return [...shuffle(own, rng), ...extra].slice(0, 3);
}

/** 文法題選項是 "A. has lived" 的格式，顯示時去掉字母。 */
export function stripLetter(option: string): string {
  return option.replace(/^\s*[A-D][.)、:：]\s*/, '');
}

function wordExercise(word: Word, type: ExerciseType, kind: 'new' | 'review', pool: Word[], rng: Rng): Exercise {
  const blank = blankSentence(word.example, word.word);
  const id = `${kind}:${word.word}`;
  const distractors = distractorWords(word, pool, rng);

  // 拼字題用另一個句子（fill），和選擇題的例句沒有關聯；舊資料沒有 fill 才退回例句
  const fillBlank = word.fill ? blankSentence(word.fill.sentence, word.word) : null;
  const spellBlank = fillBlank ?? blank;
  if (type === 'spell' && spellBlank && !word.word.trim().includes(' ')) {
    return {
      id,
      kind,
      type,
      ref: word.word,
      prompt: spellBlank.sentence,
      hint: `${word.meaning_zh}（${spellBlank.form.length} 個字母）`,
      answer: spellBlank.form,
      accept: [spellBlank.form.toLowerCase(), word.word.toLowerCase()],
      alts: fillBlank ? word.fill!.accepted.map((a) => a.toLowerCase().trim()).filter(Boolean) : [],
      near: fillBlank ? word.fill!.near : [],
      sentence: fillBlank ? word.fill!.sentence : word.example,
      sentenceZh: fillBlank ? word.fill!.sentence_zh : word.example_zh,
      word,
    };
  }
  if (type === 'zh2en' || !blank) {
    return {
      id,
      kind,
      type: 'zh2en',
      ref: word.word,
      prompt: word.meaning_zh,
      hint: word.pos,
      options: shuffle([word.word, ...distractors], rng),
      answer: word.word,
      word,
    };
  }
  // 例句填空：錯誤選項換成和答案一樣的詞形變化（-ed、-ing、-s…），避免看字尾就猜到答案
  const form = inflectionOf(word.word, blank.form);
  return {
    id,
    kind,
    type: 'cloze',
    ref: word.word,
    prompt: blank.sentence,
    hint: word.meaning_zh,
    options: shuffle([blank.form, ...distractors.map((d) => inflect(d, form))], rng),
    answer: blank.form,
    word,
  };
}

/** 新字大多出選擇題，約每 3 個出 1 題拼字（有中文、字母數和提示可以用）；複習字三種輪流。 */
const NEW_TYPES: ExerciseType[] = ['cloze', 'zh2en', 'spell'];
const REVIEW_TYPES: ExerciseType[] = ['spell', 'cloze', 'zh2en'];

const BLANK_RE = /_{2,}/;

/** 空格是不是在句首（句子開頭或句號、問號、驚嘆號之後）。 */
export function blankStartsSentence(question: string): boolean {
  const before = question.split(BLANK_RE)[0];
  return before.trim() === '' || /[.!?]["')\]]?\s*$/.test(before);
}

/**
 * 選項的大小寫跟著空格的位置走：句首要大寫（Had I known…），句中要小寫（the film had already…）。
 * AI 常給錯，例如句首用 had、句中用 Had；I、縮寫（全大寫）不改。
 */
export function fitCase(option: string, sentenceStart: boolean): string {
  if (!option) return option;
  if (sentenceStart) return option[0].toUpperCase() + option.slice(1);
  const first = option.split(/[\s'’]/)[0];
  if (first === 'I' || (first.length > 1 && first === first.toUpperCase())) return option;
  return option[0].toLowerCase() + option.slice(1);
}

function grammarExercise(g: Grammar): Exercise {
  const letters = ['A', 'B', 'C', 'D'];
  const format = g.format ?? 'choice';
  const opts = g.options.map(stripLetter);
  const base = { id: `grammar:${g.id}`, kind: 'grammar' as const, ref: g.id, grammar: g };
  const picked = opts[letters.indexOf(g.answer)] ?? '';

  if (format === 'verb') {
    const accepted = (g.accepted ?? []).map((a) => a.trim()).filter(Boolean);
    const start = blankStartsSentence(g.question);
    const answer = fitCase(accepted[0] ?? '', start);
    return {
      ...base,
      type: 'verb',
      prompt: g.question.replace(BLANK_RE, BLANK),
      answer,
      accept: accepted.map((a) => normalizeTyped(a)),
      alts: [],
      near: [],
    };
  }
  if (format === 'error_fix') {
    const accepted = (g.accepted ?? []).map((a) => a.trim()).filter(Boolean);
    const wrong = g.question.match(/\[([^\]]+)\]/)?.[1]?.trim() ?? '';
    return {
      ...base,
      type: 'errfix',
      prompt: g.question,
      answer: accepted[0] ?? '',
      accept: accepted.map((a) => normalizeTyped(a)),
      alts: [],
      near: [],
      wrong,
      correction: accepted[0],
    };
  }
  if (format === 'error_sentence') {
    return { ...base, type: 'errsent', prompt: '', options: opts, answer: picked, correction: g.accepted?.[0]?.trim() };
  }
  if (format === 'error_right') {
    return { ...base, type: 'rightsent', prompt: '', options: opts, answer: picked };
  }
  if (format === 'error') {
    return { ...base, type: 'error', prompt: g.question, options: opts, answer: picked, correction: g.accepted?.[0]?.trim() };
  }
  if (format === 'idiom') {
    return { ...base, type: 'idiom', prompt: g.question, options: opts, answer: picked, idiom: g.topic.trim() };
  }
  const start = blankStartsSentence(g.question);
  const fixed = opts.map((o) => fitCase(o, start));
  return {
    ...base,
    type: 'grammar',
    prompt: g.question.replace(BLANK_RE, BLANK),
    options: fixed,
    answer: fixed[letters.indexOf(g.answer)] ?? '',
  };
}

/** 打字題比對前的整理：小寫、去頭尾空白、多個空白變一個、彎引號變直引號。 */
export function normalizeTyped(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[’‘]/g, "'");
}

/** 把文法題平均穿插進單字題：每題放在自己那一段裡的隨機位置，不會擠在一起，也不會出現在第一題。 */
export function interleave<T>(items: T[], inserts: T[], rng: Rng): T[] {
  if (inserts.length === 0) return [...items];
  if (items.length < inserts.length) return [...items, ...inserts]; // 太少題無法穿插
  const total = items.length + inserts.length;
  const seg = total / inserts.length;
  const picks = inserts.map((_, k) => {
    const lo = Math.max(1, Math.floor(k * seg + seg * 0.25));
    const hi = Math.max(lo, Math.floor((k + 1) * seg - seg * 0.25));
    return lo + Math.floor(rng() * (hi - lo + 1));
  });
  // 拉開間距：相鄰兩題文法之間至少隔一題，也不超出範圍
  for (let k = 0; k < picks.length; k++) picks[k] = Math.max(picks[k], k === 0 ? 1 : picks[k - 1] + 2);
  for (let k = picks.length - 1; k >= 0; k--) {
    picks[k] = Math.min(picks[k], k === picks.length - 1 ? total - 1 : picks[k + 1] - 2);
  }
  const positions = new Set(picks);
  const out: T[] = [];
  let i = 0;
  let j = 0;
  for (let p = 0; p < total; p++) out.push(positions.has(p) ? inserts[j++] : items[i++]);
  return out;
}

/**
 * 每個字在一輪裡只出一題（答錯的再練一次除外），所以拼字題不會出現剛在選擇題看過的答案。
 * themes 是這一輪的主題，用來在題目上標出「🎄 聖誕節」之類的標籤。
 */
export function buildLesson(
  words: Word[],
  grammar: Grammar[],
  due: Word[],
  rng: Rng = Math.random,
  themes: LessonTheme[] = [],
): Exercise[] {
  const pool = [...words, ...due];
  const tag = (w: Word) => {
    const t = themes.find((x) => x.id === w.theme);
    return t ? `${t.emoji} ${t.zh}` : undefined;
  };
  const reviewEx = shuffle(due, rng).map((w, i) => wordExercise(w, REVIEW_TYPES[i % REVIEW_TYPES.length], 'review', pool, rng));
  const newEx = shuffle(words, rng).map((w, i) => ({
    ...wordExercise(w, NEW_TYPES[i % NEW_TYPES.length], 'new', pool, rng),
    theme: tag(w),
    themeId: themes.find((x) => x.id === w.theme)?.id,
    themeZh: themes.find((x) => x.id === w.theme)?.zh,
  }));
  // AI 常把正確答案放在 A，選項重新洗牌；找錯誤題的選項要照句子順序，不洗
  const grammarEx = shuffle(grammar, rng)
    .map(grammarExercise)
    .map((e) => (e.options && e.type !== 'error' ? { ...e, options: shuffle(e.options, rng) } : e));
  return interleave(shuffle([...reviewEx, ...newEx], rng), grammarEx, rng);
}

/** 一輪最多幾個字會「再記一次」：約三成，至少 2 個。 */
export function recallLimit(roundSize: number): number {
  return Math.max(2, Math.round(roundSize * 0.3));
}

/**
 * 答對的新字，幾題後換一種題型再考一次（不計分），讓這個字在同一輪多出現一次、加深記憶。
 * 換不出不同題型（例如片語沒辦法出拼字）就回傳 null。
 */
export function recallExercise(ex: Exercise, rng: Rng = Math.random): Exercise | null {
  if (!ex.word || ex.kind !== 'new') return null;
  const order: ExerciseType[] = ex.type === 'spell' ? ['zh2en', 'cloze'] : ex.type === 'zh2en' ? ['spell', 'cloze'] : ['spell', 'zh2en'];
  for (const t of order) {
    const e = wordExercise(ex.word, t, 'new', [ex.word], rng);
    if (e.type !== ex.type)
      return { ...e, id: `${ex.id}:again`, theme: ex.theme, themeId: ex.themeId, themeZh: ex.themeZh, lessonId: ex.lessonId };
  }
  return null;
}

/** 練習用、不計分的題目：答錯重練、再記一次。 */
export function isPractice(ex: Exercise): boolean {
  return ex.id.endsWith(':retry') || ex.id.endsWith(':again');
}

/** 答錯後排到最後再練一次：同一種題型重出（選項重新洗牌），文法題原題再做。 */
export function retryExercise(ex: Exercise, rng: Rng = Math.random): Exercise {
  const retry =
    ex.word && ex.type !== 'spell'
      ? { ...ex, options: ex.options ? shuffle(ex.options, rng) : undefined }
      : ex;
  return { ...retry, id: `${ex.id}:retry`, kind: ex.kind };
}

// ---------- 提示（參考 epop：答不出來時一步一步給線索） ----------

export interface HintState {
  text: string | null; // 顯示在題目下方的提示
  firstLetter: string | null; // 填空題的空格裡先顯示第一個字母
  hidden: string[]; // 被刪掉的錯誤選項
  spellPrefix: string | null; // 拼字題先幫忙填好的開頭
}

/** 這題最多可以按幾次提示：拼字題每次多給一個字母（留最後一個字母自己拼），選擇題 2 次。 */
export function maxHints(ex: Exercise): number {
  return isTyped(ex) ? Math.max(1, ex.answer.length - 1) : 2;
}

/** 要自己打字作答的題目（拼字、動詞形式）。 */
export function isTyped(ex: Exercise): boolean {
  return ex.type === 'spell' || ex.type === 'verb' || ex.type === 'errfix';
}

/**
 * 第 level 次提示的內容。
 * 選擇題：第 1 次給第一個字母（文法題給考點），第 2 次刪掉 2 個錯誤選項。
 * 拼字題：每次多填一個字母。
 */
export function hintState(ex: Exercise, level: number): HintState {
  const state: HintState = { text: null, firstLetter: null, hidden: [], spellPrefix: null };
  if (level <= 0) return state;
  if (isTyped(ex)) {
    const prefix = ex.answer.slice(0, Math.min(level, maxHints(ex)));
    return { ...state, text: `提示：開頭是「${prefix}」`, spellPrefix: prefix };
  }
  if (ex.type === 'grammar' || ex.type === 'error' || ex.type === 'errsent' || ex.type === 'rightsent') state.text = `提示：這題考「${ex.grammar?.topic ?? '文法'}」`;
  else if (ex.type === 'idiom') state.text = '提示：片語不能照字面翻譯，從整句的情境來猜';
  else {
    state.firstLetter = ex.answer[0];
    state.text = `提示：第一個字母是「${ex.answer[0]}」，共 ${ex.answer.length} 個字母`;
  }
  if (level >= 2) state.hidden = (ex.options ?? []).filter((o) => o !== ex.answer).slice(0, 2);
  return state;
}

/** 念出答案用的句子：文法題把空格換成正確答案。 */
export function sentenceWithAnswer(ex: Exercise): string {
  if (ex.type === 'error' && ex.correction) return ex.prompt.replace(ex.answer, ex.correction);
  if (ex.type === 'errsent') return ex.correction ?? ex.answer;
  if (ex.type === 'rightsent') return ex.answer;
  if (ex.type === 'errfix') return ex.prompt.replace(/\[[^\]]*\]/, ex.answer);
  if (ex.type === 'idiom') return ex.prompt;
  if (ex.grammar) {
    const filled = ex.grammar.question.replace(BLANK_RE, ex.answer);
    return ex.type === 'verb' ? filled.replace(/\s*\([A-Za-z][A-Za-z ]*\)/, '') : filled;
  }
  return ex.sentence ?? ex.word?.example ?? ex.answer;
}

/** 英式、美式拼法統一成同一種，比對時兩種都算對（colour/color、organise/organize、centre/center…）。 */
export function spellingKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/our(s|ed|ing|able|ite|ites)?$/, 'or$1')
    .replace(/is(e|es|ed|ing|ation|ations)$/, 'iz$1')
    .replace(/ys(e|es|ed|ing)$/, 'yz$1')
    .replace(/([^aeiou])re(s|d)?$/, '$1er$2')
    .replace(/ll(ed|ing|er|ers)$/, 'l$1')
    .replace(/ogue(s)?$/, 'og$1')
    .replace(/ence$/, 'ense');
}

/** 兩個字的編輯距離（拼錯一個字母算 1）。 */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export type SpellVerdict =
  | { verdict: 'correct'; note?: string } // 對了（可能附上英式拼法的說明）
  | { verdict: 'accepted'; note: string } // 近義詞也算對，附上標準答案
  | { verdict: 'near'; note: string } // 意思相近但不適合這個情境，可以再試一次
  | { verdict: 'typo'; note: string } // 拼錯一個字母，可以再試一次
  | { verdict: 'wrong' };

/**
 * 判斷拼字題。typoUsed：這題已經提醒過一次拼錯，再錯就算錯。
 */
export function judgeSpelling(ex: Exercise, input: string, typoUsed = false): SpellVerdict {
  const v = normalizeTyped(input);
  if (!v) return { verdict: 'wrong' };
  const accept = ex.accept ?? [ex.answer.toLowerCase()];
  if (accept.includes(v)) return { verdict: 'correct' };
  if (accept.some((a) => spellingKey(a) === spellingKey(v)))
    return { verdict: 'correct', note: `拼法也對！這裡用英式拼法：${ex.answer}` };
  if ((ex.alts ?? []).some((a) => a === v || spellingKey(a) === spellingKey(v)))
    return { verdict: 'accepted', note: `「${input.trim()}」放在這裡也可以！這題要練的字是 ${ex.answer}` };
  const near = (ex.near ?? []).find((n) => n.word.toLowerCase().trim() === v || spellingKey(n.word) === spellingKey(v));
  if (near) return { verdict: 'near', note: `「${input.trim()}」在這個情境不太適合：${near.reason_zh}` };
  if (!typoUsed && ex.answer.length >= 5 && editDistance(v, ex.answer.toLowerCase()) === 1)
    return { verdict: 'typo', note: '差一個字母就對了！再檢查一下拼字。' };
  return { verdict: 'wrong' };
}

export function checkAnswer(ex: Exercise, input: string): boolean {
  if (isTyped(ex)) {
    const r = judgeSpelling(ex, input, true);
    return r.verdict === 'correct' || r.verdict === 'accepted';
  }
  return input === ex.answer;
}
