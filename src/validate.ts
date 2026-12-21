// 檢查 AI 產生的每日內容是否符合 prompts/daily.md 的 <限制>。
// 只擋會讓 App 出錯或違反學習規則的問題；字數等「大約」的要求放寬檢查，避免一直重試。
import { CEFR, DailyContentSchema, isErrorFormat, type DailyContent, type ErrorFormat, type GrammarFormat } from './schema';
import { levelCounts } from './game';
import type { ThemePick } from './themes';

export interface GenerateSettings {
  wordsPerDay: number;
  c1Ratio?: number; // 舊欄位，已不使用
  difficulty?: number; // 1–5，對應 IELTS 分數，決定單字程度比例和文法難度
  themes?: ThemePick[]; // 這一輪要混入的主題單字
  idiomKind?: string; // 這一套片語題的種類（給 AI 的說明）
  errorFormat?: ErrorFormat; // 這一套找錯誤要出哪一種
  usedIdioms?: string[]; // 之前出過的片語，不能再出（小寫）
}

/** 每套文法區各題型的題數：填空選擇 2、找錯誤 1（四種找錯題型之一）、動詞形式 1、片語意思 2（每輪至少出到 1 題片語）。 */
export const GRAMMAR_PLAN = { choice: 2, error: 1, verb: 1, idiom: 2 } as const;
type PlanKey = keyof typeof GRAMMAR_PLAN;
/** 題型歸到哪一類計算題數（四種找錯題型都算 error）。 */
export const planKey = (f: GrammarFormat): PlanKey => (isErrorFormat(f) ? 'error' : (f as PlanKey));
export const GRAMMAR_COUNT = Object.values(GRAMMAR_PLAN).reduce((a, b) => a + b, 0);

const stripOption = (o: string) => o.replace(/^\s*[A-D][.)、:：]\s*/, '').trim();
const blanks = (q: string) => (q.match(/_{2,}/g) ?? []).length;

export const DEFAULT_SETTINGS: GenerateSettings = { wordsPerDay: 10, difficulty: 3 };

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

/**
 * 只算同一個字的屈折變化（複數、過去式、進行式…），不含 -ly、-ion、-er 這類衍生字。
 * 拼字題的 near 正好可以是衍生字（例如 celebrate 的空格打 celebration：詞性不對），所以要用這個比較嚴格的版本。
 */
export function inflections(word: string): string[] {
  const w = word.toLowerCase().trim();
  const forms = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}d`, `${w}ing`]);
  if (w.endsWith('e')) forms.add(`${w.slice(0, -1)}ing`);
  if (/[^aeiou]y$/.test(w)) ['ies', 'ied'].forEach((x) => forms.add(w.slice(0, -1) + x));
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) {
    const last = w[w.length - 1];
    forms.add(`${w}${last}ed`);
    forms.add(`${w}${last}ing`);
  }
  return [...forms];
}

/**
 * 拼字題的 near 是附加的提醒，不值得為了它整份重做：
 * 不合格的（空的、單字本身的詞形、和 accepted 重複、沒有理由）直接拿掉，回傳拿掉後的內容。
 */
export function dropBadNear(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { words?: unknown }).words)) return raw;
  const c = raw as { words: { word?: unknown; fill?: { accepted?: unknown; near?: unknown } }[] };
  return {
    ...c,
    words: c.words.map((w) => {
      if (!w || typeof w.word !== 'string' || !w.fill || !Array.isArray(w.fill.near)) return w;
      const forms = inflections(w.word);
      const acc = Array.isArray(w.fill.accepted) ? w.fill.accepted.map((a) => String(a).toLowerCase().trim()) : [];
      const near = (w.fill.near as { word?: unknown; reason_zh?: unknown }[]).filter((m) => {
        const nw = typeof m?.word === 'string' ? m.word.toLowerCase().trim() : '';
        return nw && typeof m.reason_zh === 'string' && m.reason_zh.trim() && !forms.includes(nw) && !acc.includes(nw);
      });
      return { ...w, fill: { ...w.fill, near: near.slice(0, 3) } };
    }),
  };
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
  const parsed = DailyContentSchema.safeParse(dropBadNear(raw));
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `結構錯誤 ${i.path.join('.')}: ${i.message}`) };
  }
  const c = parsed.data;
  const errors: string[] = [];

  // 單字
  if (c.words.length !== settings.wordsPerDay) {
    errors.push(`單字數應為 ${settings.wordsPerDay}，實際 ${c.words.length}`);
  }
  if (c.words.length === settings.wordsPerDay) {
    const want = levelCounts(settings.wordsPerDay, settings.difficulty ?? 3);
    for (const lv of CEFR) {
      const got = c.words.filter((w) => w.cefr === lv).length;
      if (got !== (want[lv] ?? 0)) errors.push(`${lv} 單字數應為 ${want[lv] ?? 0}，實際 ${got}`);
    }
  }
  // 主題單字：每個主題的字數要剛好，theme 只能是空字串或給定的 id
  const themes = settings.themes ?? [];
  for (const t of themes) {
    const got = c.words.filter((w) => w.theme === t.id).length;
    if (got !== t.count) errors.push(`主題「${t.id}」的單字應為 ${t.count} 個，實際 ${got}`);
  }
  for (const w of c.words) {
    if (w.theme && !themes.some((t) => t.id === w.theme)) errors.push(`${w.word} 的 theme 應為空字串或 ${themes.map((t) => t.id).join('/') || '（空）'}`);
  }
  const seen = new Set<string>();
  for (const w of c.words) {
    const key = w.word.toLowerCase().trim();
    if (!key) errors.push('有單字是空的');
    if (seen.has(key)) errors.push(`單字重複：${w.word}`);
    seen.add(key);
    if (isLearned(w.word, learnedWords)) errors.push(`已學過的單字：${w.word}`);
    if (!w.meaning_zh.trim()) errors.push(`沒有中文意思：${w.word}`);
    if (w.memory_zh !== undefined && (!w.memory_zh.trim() || w.memory_zh.length > 80)) errors.push(`${w.word} 的 memory_zh 要有一句不超過 45 字的記憶提示`);
    if (w.emoji !== undefined && (!w.emoji.trim() || /[A-Za-z0-9]/.test(w.emoji) || [...w.emoji.trim()].length > 8)) errors.push(`${w.word} 的 emoji 要是 1 個 emoji`);
    // 填空題要從例句挖掉這個字，所以例句一定要用到它
    if (!containsWord(w.example, w.word)) errors.push(`例句沒有用到單字：${w.word}（${w.example}）`);
    const ds = (w.distractors ?? []).map((d) => d.toLowerCase().trim());
    if (ds.length !== 3) errors.push(`${w.word} 的 distractors 應為 3 個，實際 ${ds.length}`);
    else if (new Set(ds).size !== 3 || ds.some((d) => !d || wordForms(key).includes(d)))
      errors.push(`${w.word} 的 distractors 不能重複、不能是空的或單字本身（${w.distractors.join(', ')}）`);
    const n = countWords(w.example);
    if (n < 5 || n > 30) errors.push(`例句應為一句約 8–20 字的句子（${w.word}：${n} 字）`);
    // 拼字題用的獨立句子
    const f = w.fill;
    if (!containsWord(f.sentence, w.word)) errors.push(`fill.sentence 沒有用到單字：${w.word}（${f.sentence}）`);
    else if (f.sentence.trim().toLowerCase() === w.example.trim().toLowerCase())
      errors.push(`${w.word} 的 fill.sentence 要和 example 不同`);
    const fn = countWords(f.sentence);
    if (fn < 5 || fn > 30) errors.push(`fill.sentence 應為一句約 8–20 字的句子（${w.word}：${fn} 字）`);
    const forms = inflections(key);
    const acc = f.accepted.map((a) => a.toLowerCase().trim());
    if (acc.length > 3 || acc.some((a) => !a || forms.includes(a)))
      errors.push(`${w.word} 的 fill.accepted 最多 3 個，不能是空的或單字本身（${f.accepted.join(', ')}）`);
    // near 不合格的已在 dropBadNear 拿掉；全部拿掉也可以，只是少了提醒
  }

  // 文法題
  if (c.grammar.length !== GRAMMAR_COUNT) errors.push(`文法題應為 ${GRAMMAR_COUNT} 題，實際 ${c.grammar.length} 題`);
  for (const f of Object.keys(GRAMMAR_PLAN) as PlanKey[]) {
    const got = c.grammar.filter((g) => planKey(g.format) === f).length;
    const name = f === 'error' ? 'error / error_sentence / error_right / error_fix' : f;
    if (got !== GRAMMAR_PLAN[f]) errors.push(`format 為 ${name} 的題目應為 ${GRAMMAR_PLAN[f]} 題，實際 ${got} 題`);
  }
  const want = settings.errorFormat;
  if (want && c.grammar.some((g) => isErrorFormat(g.format) && g.format !== want))
    errors.push(`這一輪的找錯誤題 format 要用 ${want}`);
  const topics = c.grammar.map((g) => g.topic.trim().toLowerCase());
  const dupTopic = topics.find((t, i) => topics.indexOf(t) !== i);
  if (dupTopic) errors.push(`同一輪的文法點不能重複：${dupTopic}`);
  const ids = new Set<string>();
  for (const g of c.grammar) {
    if (ids.has(g.id)) errors.push(`題號重複：${g.id}`);
    ids.add(g.id);
    const opts = g.options.map(stripOption);
    if (g.format === 'error_fix') {
      if (g.options.length !== 0) errors.push(`${g.id}（error_fix）的 options 要是空陣列`);
      const marks = g.question.match(/\[[^\]]+\]/g) ?? [];
      if (marks.length !== 1 || /[[\]]/.test(g.question.replace(marks[0] ?? '', '')))
        errors.push(`${g.id}（error_fix）的 question 要用一組 [ ] 標出錯的那段，例如 She [have lived] here since 2010.`);
      const wrong = (marks[0] ?? '').slice(1, -1).trim().toLowerCase();
      if (g.accepted.length < 1 || g.accepted.length > 3 || g.accepted.some((a) => !a.trim() || a.trim().toLowerCase() === wrong))
        errors.push(`${g.id}（error_fix）的 accepted 要有 1–3 個改正後的寫法，而且要和 [ ] 裡錯的寫法不同`);
      continue;
    }
    if (g.format === 'verb') {
      if (g.options.length !== 0) errors.push(`${g.id}（verb）的 options 要是空陣列`);
      if (blanks(g.question) !== 1) errors.push(`${g.id}（verb）的 question 要有正好 1 個 ___ 空格`);
      if (!/\([A-Za-z][A-Za-z ]*\)/.test(g.question)) errors.push(`${g.id}（verb）的 question 要在括號裡附上動詞原形，例如 (finish)`);
      if (g.accepted.length < 1 || g.accepted.length > 3 || g.accepted.some((a) => !a.trim()))
        errors.push(`${g.id}（verb）的 accepted 要有 1–3 個可接受的答案`);
      continue;
    }
    if (g.options.length !== 4) errors.push(`${g.id} 應有 4 個選項，實際 ${g.options.length}`);
    else if (new Set(opts.map((o) => o.toLowerCase())).size !== 4 || opts.some((o) => !o))
      errors.push(`${g.id} 的 4 個選項不能重複或是空的`);
    if (g.format === 'choice' && blanks(g.question) !== 1) errors.push(`${g.id}（choice）的 question 要有正好 1 個 ___ 空格`);
    if (g.format === 'error') {
      if (blanks(g.question) !== 0) errors.push(`${g.id}（error）的 question 是完整句子，不能有空格`);
      // 4 個選項要依序出現在句子裡（App 會在句子裡標出這 4 段）
      let from = 0;
      for (const o of opts) {
        const at = g.question.indexOf(o, from);
        if (at < 0) {
          errors.push(`${g.id}（error）的選項「${o}」要依序、原封不動地出現在 question 裡`);
          break;
        }
        from = at + o.length;
      }
      const wrong = opts['ABCD'.indexOf(g.answer)] ?? '';
      if (g.accepted.length !== 1 || !g.accepted[0].trim() || g.accepted[0].trim() === wrong)
        errors.push(`${g.id}（error）的 accepted 要有 1 個：錯的部分改正後的寫法`);
    }
    if (g.format === 'error_sentence' || g.format === 'error_right') {
      if (opts.some((o) => countWords(o) < 4 || blanks(o) > 0))
        errors.push(`${g.id}（${g.format}）的 4 個選項都要是完整的英文句子`);
      if (g.format === 'error_sentence') {
        const wrong = opts['ABCD'.indexOf(g.answer)] ?? '';
        if (g.accepted.length !== 1 || !g.accepted[0].trim() || g.accepted[0].trim() === wrong)
          errors.push(`${g.id}（error_sentence）的 accepted 要有 1 個：錯的那句改正後的完整句子`);
      }
    }
    if (g.format === 'idiom' && (settings.usedIdioms ?? []).includes(g.topic.trim().toLowerCase()))
      errors.push(`${g.id}（idiom）的片語「${g.topic}」之前出過了，換一個`);
    if (g.format === 'idiom' && !g.question.toLowerCase().includes(g.topic.toLowerCase().trim()))
      errors.push(`${g.id}（idiom）的 topic 是片語本身，要原封不動地出現在 question 裡（${g.topic}）`);
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, content: c };
}
