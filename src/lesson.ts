// 用每日內容組出 Duolingo 式的關卡：複習 → 新字介紹 + 練習（題型輪流）→ 文法題。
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

export type Step = { kind: 'intro'; word: Word } | { kind: 'exercise'; exercise: Exercise };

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

const NEW_TYPES: ExerciseType[] = ['cloze', 'zh2en', 'spell'];

export function buildLesson(today: Word[], grammar: Grammar[], due: Word[], rng: Rng = Math.random): Step[] {
  const pool = [...today, ...due];
  const steps: Step[] = [];
  due.forEach((w, i) => {
    steps.push({ kind: 'exercise', exercise: wordExercise(w, i % 2 === 0 ? 'cloze' : 'zh2en', 'review', pool, rng) });
  });
  today.forEach((w, i) => {
    steps.push({ kind: 'intro', word: w });
    steps.push({ kind: 'exercise', exercise: wordExercise(w, NEW_TYPES[i % NEW_TYPES.length], 'new', pool, rng) });
  });
  for (const g of grammar) {
    const letters = ['A', 'B', 'C', 'D'];
    steps.push({
      kind: 'exercise',
      exercise: {
        id: `grammar:${g.id}`,
        kind: 'grammar',
        type: 'grammar',
        ref: g.id,
        prompt: g.question,
        hint: '選出正確的文法',
        options: g.options.map(stripLetter),
        answer: stripLetter(g.options[letters.indexOf(g.answer)] ?? ''),
        grammar: g,
      },
    });
  }
  return steps;
}

export function checkAnswer(ex: Exercise, input: string): boolean {
  if (ex.type === 'spell') {
    const v = input.trim().toLowerCase();
    return (ex.accept ?? [ex.answer.toLowerCase()]).includes(v);
  }
  return input === ex.answer;
}
