// 檢查 AI 產生的每日內容是否符合 prompts/daily.md 的 <限制>。
// 回傳錯誤訊息陣列；空陣列代表合格。
import { DailyContentSchema, type DailyContent } from './schema';

export interface GenerateSettings {
  wordsPerDay: number;
  c1Ratio: number;
}

export const DEFAULT_SETTINGS: GenerateSettings = { wordsPerDay: 10, c1Ratio: 0.5 };

const TOKEN_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g; // 英文字或數字各算 1 字

export function countWords(text: string): number {
  return (text.match(TOKEN_RE) ?? []).length;
}

/** 單字的常見詞形變化（不含不規則變化）。 */
export function wordForms(word: string): string[] {
  const w = word.toLowerCase().trim();
  const forms = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`, `${w}ly`, `${w}er`, `${w}est`]);
  if (w.endsWith('e')) forms.add(`${w.slice(0, -1)}ing`);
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

/** 文字中是否出現這個單字（或片語）的任一詞形。 */
export function containsWord(text: string, word: string): boolean {
  const parts = word.toLowerCase().trim().split(/\s+/);
  if (parts.length > 1) {
    // 片語：只對第一個字套詞形變化，例如 "carry out" -> "carried out"
    const head = wordForms(parts[0]).map(escapeRe).join('|');
    const rest = parts.slice(1).map(escapeRe).join('\\s+');
    return new RegExp(`\\b(?:${head})\\s+${rest}\\b`, 'i').test(text);
  }
  const forms = wordForms(word).map(escapeRe).join('|');
  return new RegExp(`\\b(?:${forms})\\b`, 'i').test(text);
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
    if (seen.has(key)) errors.push(`單字重複：${w.word}`);
    seen.add(key);
    if (isLearned(w.word, learnedWords)) errors.push(`已學過的單字：${w.word}`);
    const n = countWords(w.example);
    if (n < 10 || n > 25) errors.push(`例句長度應為 10–25 字（${w.word}：${n} 字）`);
    if (!containsWord(w.example, w.word)) errors.push(`例句沒有用到單字：${w.word}`);
  }

  // 短文
  const articleCount = countWords(c.article.text);
  if (articleCount < 150 || articleCount > 200) {
    errors.push(`短文應為 150–200 字，實際 ${articleCount} 字`);
  }
  for (const w of c.words) {
    if (!containsWord(c.article.text, w.word)) errors.push(`短文沒有出現單字：${w.word}`);
  }

  // 題目
  if (c.questions.length !== 5) errors.push(`題目應為 5 題，實際 ${c.questions.length} 題`);
  const grammar = c.questions.filter((q) => q.type === 'grammar').length;
  const reading = c.questions.filter((q) => q.type === 'reading').length;
  if (grammar !== 3 || reading !== 2) errors.push(`題型應為文法 3、閱讀 2，實際文法 ${grammar}、閱讀 ${reading}`);
  const ids = new Set<string>();
  for (const q of c.questions) {
    if (ids.has(q.id)) errors.push(`題號重複：${q.id}`);
    ids.add(q.id);
    if (q.options.length !== 4) errors.push(`${q.id} 應有 4 個選項，實際 ${q.options.length}`);
  }

  if (errors.length > 0) return { ok: false, errors };
  // 字數由程式計算，不採用 AI 自己數的 word_count
  return { ok: true, content: { ...c, article: { ...c.article, word_count: articleCount } } };
}
