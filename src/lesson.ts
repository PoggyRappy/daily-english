// 用一關的內容組出 Duolingo 式的題目：新字、複習字和文法題隨機打散，文法題平均穿插在中間。
// 新字不先給答案：題目本身附中文提示，答完再看完整解釋；答錯的題目最後會改成拼字題再練一次。
// 題目全部由程式組出，AI 只負責單字資料，所以產生得快、題型也能自由變化。
import type { ExerciseType, Grammar, Word } from './schema';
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
  word?: Word;
  grammar?: Grammar;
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

  if (type === 'spell' && blank && !word.word.trim().includes(' ')) {
    return {
      id,
      kind,
      type,
      ref: word.word,
      prompt: blank.sentence,
      hint: `${word.meaning_zh}（${blank.form.length} 個字母）`,
      answer: blank.form,
      accept: [blank.form.toLowerCase(), word.word.toLowerCase()],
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

/** 新字還沒看過答案，只出有提示的選擇題；複習字可以出拼字。 */
const NEW_TYPES: ExerciseType[] = ['cloze', 'zh2en'];
const REVIEW_TYPES: ExerciseType[] = ['spell', 'cloze', 'zh2en'];

function grammarExercise(g: Grammar): Exercise {
  const letters = ['A', 'B', 'C', 'D'];
  return {
    id: `grammar:${g.id}`,
    kind: 'grammar',
    type: 'grammar',
    ref: g.id,
    prompt: g.question,
    options: g.options.map(stripLetter),
    answer: stripLetter(g.options[letters.indexOf(g.answer)] ?? ''),
    grammar: g,
  };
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

export function buildLesson(words: Word[], grammar: Grammar[], due: Word[], rng: Rng = Math.random): Exercise[] {
  const pool = [...words, ...due];
  const reviewEx = shuffle(due, rng).map((w, i) => wordExercise(w, REVIEW_TYPES[i % REVIEW_TYPES.length], 'review', pool, rng));
  const newEx = shuffle(words, rng).map((w, i) => wordExercise(w, NEW_TYPES[i % NEW_TYPES.length], 'new', pool, rng));
  return interleave(shuffle([...reviewEx, ...newEx], rng), shuffle(grammar, rng).map(grammarExercise), rng);
}

/** 答錯後排到最後再練一次：單字題改成拼字（剛看過答案），文法題原題再做。 */
export function retryExercise(ex: Exercise, rng: Rng = Math.random): Exercise {
  const retry = ex.word && ex.type !== 'spell' ? wordExercise(ex.word, 'spell', ex.kind as 'new' | 'review', [ex.word], rng) : ex;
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
  return ex.type === 'spell' ? Math.max(1, ex.answer.length - 1) : 2;
}

/**
 * 第 level 次提示的內容。
 * 選擇題：第 1 次給第一個字母（文法題給考點），第 2 次刪掉 2 個錯誤選項。
 * 拼字題：每次多填一個字母。
 */
export function hintState(ex: Exercise, level: number): HintState {
  const state: HintState = { text: null, firstLetter: null, hidden: [], spellPrefix: null };
  if (level <= 0) return state;
  if (ex.type === 'spell') {
    const prefix = ex.answer.slice(0, Math.min(level, maxHints(ex)));
    return { ...state, text: `提示：開頭是「${prefix}」`, spellPrefix: prefix };
  }
  if (ex.type === 'grammar') state.text = `提示：這題考「${ex.grammar?.topic ?? '文法'}」`;
  else {
    state.firstLetter = ex.answer[0];
    state.text = `提示：第一個字母是「${ex.answer[0]}」，共 ${ex.answer.length} 個字母`;
  }
  if (level >= 2) state.hidden = (ex.options ?? []).filter((o) => o !== ex.answer).slice(0, 2);
  return state;
}

/** 念出答案用的句子：文法題把空格換成正確答案。 */
export function sentenceWithAnswer(ex: Exercise): string {
  if (ex.grammar) return ex.grammar.question.replace(/_{2,}/, ex.answer);
  return ex.word?.example ?? ex.answer;
}

export function checkAnswer(ex: Exercise, input: string): boolean {
  if (ex.type === 'spell') {
    const v = input.trim().toLowerCase();
    return (ex.accept ?? [ex.answer.toLowerCase()]).includes(v);
  }
  return input === ex.answer;
}
