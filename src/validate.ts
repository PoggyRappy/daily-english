// 檢查 AI 產生的每日內容是否符合 prompts/daily.md 的 <限制>。
// 只擋會讓 App 出錯或違反學習規則的問題；字數等「大約」的要求放寬檢查，避免一直重試。
import { DailyContentSchema, type DailyContent } from './schema';

export interface GenerateSettings {
  wordsPerDay: number;
  c1Ratio: number;
  difficulty?: number; // 1–5，影響單字和文法的難度
}

/** 每關的文法題數。 */
export const GRAMMAR_COUNT = 4;

export const DEFAULT_SETTINGS: GenerateSettings = { wordsPerDay: 10, c1Ratio: 0.5 };

const TOKEN_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g; // 英文字或數字各算 1 字

export function countWords(text: string): number {
  return (text.match(TOKEN_RE) ?? []).length;
}

/** 單字的常見詞形變化（不含不規則變化）。 */
export function wordForms(word: string): string[] {
  const w = word.toLowerCase().trim();
  const forms = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`, `${w}ly`, `${w}er`, `${w}est`]);
  if (w.endsWith('e')) {
    forms.add(`${w.slice(0, -1)}ing`);
    forms.add(`${w.slice(0, -1)}ion`);
  }
  if (/[^aeiou]y$/.test(w)) {
    const stem = w.slice(0, -1);
    ['ies', 'ied', 'ier', 'iest', 'ily'].forEach((s) => forms.add(stem + s));
  }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) {
    const last = w[w.length - 1];
    forms.add(`${w}${last}ed`);
    forms.add(`${w}${last}ing`);
  }
  return [...forms];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordRegex(word: string): RegExp {
  const parts = word.toLowerCase().trim().split(/\s+/);
  if (parts.length > 1) {
    // 片語：只對第一個字套詞形變化，例如 "carry out" -> "carried out"
    const head = wordForms(parts[0]).map(escapeRe).join('|');
    const rest = parts.slice(1).map(escapeRe).join('\\s+');
    return new RegExp(`\\b(?:${head})\\s+${rest}\\b`, 'i');
  }
  const forms = wordForms(word).map(escapeRe).join('|');
  return new RegExp(`\\b(?:${forms})\\b`, 'i');
}

/** 文字中這個單字（或片語）實際出現的樣子和位置，例如 "scrutinized"；沒出現回傳 null。 */
export function findWordMatch(text: string, word: string): { form: string; index: number } | null {
  const m = wordRegex(word).exec(text);
  return m ? { form: m[0], index: m.index } : null;
}

export function findWordForm(text: string, word: string): string | null {
  return findWordMatch(text, word)?.form ?? null;
}

export function containsWord(text: string, word: string): boolean {
  return findWordForm(text, word) !== null;
}

/** 比對是否為已學過的字：不分大小寫，也不算詞形變化。 */
export function isLearned(word: string, learned: string[]): boolean {
  const forms = new Set(wordForms(word));
  const w = word.toLowerCase().trim();
  return learned.some((l) => {
    const lw = l.toLowerCase().trim();
    return forms.has(lw) || wordForms(lw).includes(w);
  });
}

export function validateDailyContent(
  raw: unknown,
  learnedWords: string[],
  settings: GenerateSettings = DEFAULT_SETTINGS,
): { ok: true; content: DailyContent } | { ok: false; errors: string[] } {
  const parsed = DailyContentSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `結構錯誤 ${i.path.join('.')}: ${i.message}`) };
  }
  const c = parsed.data;
  const errors: string[] = [];

  // 單字
  if (c.words.length !== settings.wordsPerDay) {
    errors.push(`單字數應為 ${settings.wordsPerDay}，實際 ${c.words.length}`);
  }
  const expectedC1 = Math.round(settings.wordsPerDay * settings.c1Ratio);
  const actualC1 = c.words.filter((w) => w.cefr === 'C1').length;
  if (c.words.length === settings.wordsPerDay && actualC1 !== expectedC1) {
    errors.push(`C1 單字數應為 ${expectedC1}，實際 ${actualC1}`);
  }
  const seen = new Set<string>();
  for (const w of c.words) {
    const key = w.word.toLowerCase().trim();
    if (!key) errors.push('有單字是空的');
    if (seen.has(key)) errors.push(`單字重複：${w.word}`);
    seen.add(key);
    if (isLearned(w.word, learnedWords)) errors.push(`已學過的單字：${w.word}`);
    if (!w.meaning_zh.trim()) errors.push(`沒有中文意思：${w.word}`);
    // 填空題要從例句挖掉這個字，所以例句一定要用到它
    if (!containsWord(w.example, w.word)) errors.push(`例句沒有用到單字：${w.word}（${w.example}）`);
    const ds = (w.distractors ?? []).map((d) => d.toLowerCase().trim());
    if (ds.length !== 3) errors.push(`${w.word} 的 distractors 應為 3 個，實際 ${ds.length}`);
    else if (new Set(ds).size !== 3 || ds.some((d) => !d || wordForms(key).includes(d)))
      errors.push(`${w.word} 的 distractors 不能重複、不能是空的或單字本身（${w.distractors.join(', ')}）`);
    const n = countWords(w.example);
    if (n < 5 || n > 30) errors.push(`例句應為一句約 8–20 字的句子（${w.word}：${n} 字）`);
  }

  // 文法題
  if (c.grammar.length !== GRAMMAR_COUNT) errors.push(`文法題應為 ${GRAMMAR_COUNT} 題，實際 ${c.grammar.length} 題`);
  const ids = new Set<string>();
  for (const g of c.grammar) {
    if (ids.has(g.id)) errors.push(`題號重複：${g.id}`);
    ids.add(g.id);
    if (g.options.length !== 4) errors.push(`${g.id} 應有 4 個選項，實際 ${g.options.length}`);
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, content: c };
}
