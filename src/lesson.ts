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

/** 文法題選項是 "A. has lived" 的格式，顯示時去掉字母。 */
export function stripLetter(option: string): string {
  return option.replace(/^\s*[A-D][.)、:：]\s*/, '');
}

function wordExercise(word: Word, type: ExerciseType, kind: 'new' | 'review', pool: Word[], rng: Rng): Exercise {
  const blank = blankSentence(word.example, word.word);
  const id = `${kind}:${word.word}`;
  const distractors = pickDistractors(word, pool, 3, rng);

  if (type === 'spell' && blank && !word.word.trim().includes(' ')) {
    return {
      id,
      kind,
      type,
      ref: word.word,
      prompt: blank.sentence,
      hint: `${word.meaning_zh}（${blank.form[0]}${'_'.repeat(Math.max(blank.form.length - 1, 0))}，${blank.form.length} 個字母）`,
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
      options: shuffle([word.word, ...distractors.map((d) => d.word)], rng),
      answer: word.word,
      word,
    };
  }
  // 例句填空：選項用同樣的詞形變化，避免看字尾就猜到答案
  const suffix = blank.form.toLowerCase().startsWith(word.word.toLowerCase())
    ? blank.form.slice(word.word.length)
    : '';
  return {
    id,
    kind,
    type: 'cloze',
    ref: word.word,
    prompt: blank.sentence,
    hint: word.meaning_zh,
    options: shuffle([blank.form, ...distractors.map((d) => d.word + suffix)], rng),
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
  const total = items.length + inserts.length;
  const seg = total / inserts.length;
  const positions = new Set<number>();
  inserts.forEach((_, k) => {
    const lo = Math.max(1, Math.floor(k * seg + seg * 0.25));
    const hi = Math.max(lo, Math.floor((k + 1) * seg - seg * 0.25));
    let p = Math.min(total - 1, lo + Math.floor(rng() * (hi - lo + 1)));
    while (positions.has(p)) p = (p + 1) % total;
    positions.add(p);
  });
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

export function checkAnswer(ex: Exercise, input: string): boolean {
  if (ex.type === 'spell') {
    const v = input.trim().toLowerCase();
    return (ex.accept ?? [ex.answer.toLowerCase()]).includes(v);
  }
  return input === ex.answer;
}
