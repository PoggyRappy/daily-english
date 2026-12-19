// 依實際日期決定這一輪要混入哪些主題單字：節日（台灣／華人與西方節日）、季節、生活情境。
// 越接近節日，相關單字出現的機率和數量越高；平常則以當季主題為主，偶爾穿插生活情境。
import { addDays, fromDateKey, toDateKey } from './dates';

export type ThemeKind = 'holiday' | 'season' | 'scenario';

export interface Holiday {
  id: string;
  name: string; // 英文名稱（給 AI）
  zh: string; // 中文名稱（給畫面）
  emoji: string;
  date: string; // YYYY-MM-DD
}

export interface ThemePick {
  id: string; // 給 AI 標在單字的 theme 欄位
  kind: ThemeKind;
  topic: string; // 英文主題（給 AI）
  zh: string; // 中文（給畫面）
  emoji: string;
  count: number; // 這一輪要出幾個相關單字
}

// ---------- 農曆節日 ----------

const lunarFmt = (() => {
  try {
    return new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  } catch {
    return null; // 不支援農曆的環境就略過農曆節日
  }
})();

/** 國曆日期對應的農曆月日；閏月回傳 null。 */
export function lunarOf(date: string): { month: number; day: number } | null {
  if (!lunarFmt) return null;
  const parts = lunarFmt.formatToParts(new Date(`${date}T12:00:00Z`));
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  if (!/^\d+$/.test(m) || !/^\d+$/.test(d)) return null;
  return { month: Number(m), day: Number(d) };
}

/** 某個國曆年份裡，農曆 month/day 是哪一天。 */
function lunarDateInYear(year: number, month: number, day: number): string | null {
  let d = `${year}-01-01`;
  while (d.startsWith(String(year))) {
    const l = lunarOf(d);
    if (l && l.month === month && l.day === day) return d;
    d = addDays(d, 1);
  }
  return null;
}

/** 復活節（西方教會，Anonymous Gregorian algorithm）。 */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toDateKey(new Date(year, month - 1, day));
}

/** 11 月第 4 個星期四（美國感恩節）。 */
function thanksgiving(year: number): string {
  const d = new Date(year, 10, 1);
  const firstThu = 1 + ((4 - d.getDay() + 7) % 7);
  return toDateKey(new Date(year, 10, firstThu + 21));
}

const cache = new Map<number, Holiday[]>();

export function holidaysOf(year: number): Holiday[] {
  const hit = cache.get(year);
  if (hit) return hit;
  const fixed = (m: number, d: number) => toDateKey(new Date(year, m - 1, d));
  const list: (Holiday | null)[] = [
    { id: 'new-year', name: "New Year's Day", zh: '元旦', emoji: '🎆', date: fixed(1, 1) },
    { id: 'valentine', name: "Valentine's Day", zh: '情人節', emoji: '💝', date: fixed(2, 14) },
    { id: 'easter', name: 'Easter', zh: '復活節', emoji: '🐣', date: easter(year) },
    { id: 'qingming', name: 'Tomb-Sweeping Day (Qingming)', zh: '清明節', emoji: '🌿', date: fixed(4, 4) },
    { id: 'halloween', name: 'Halloween', zh: '萬聖節', emoji: '🎃', date: fixed(10, 31) },
    { id: 'bonfire', name: 'Bonfire Night (Guy Fawkes Night)', zh: '英國煙火節', emoji: '🔥', date: fixed(11, 5) },
    { id: 'thanksgiving', name: 'Thanksgiving', zh: '感恩節', emoji: '🦃', date: thanksgiving(year) },
    { id: 'christmas', name: 'Christmas', zh: '聖誕節', emoji: '🎄', date: fixed(12, 25) },
  ];
  const lunar: [string, string, string, string, number, number][] = [
    ['lunar-new-year', 'Lunar New Year (Spring Festival)', '農曆新年', '🧧', 1, 1],
    ['lantern', 'Lantern Festival', '元宵節', '🏮', 1, 15],
    ['dragon-boat', 'Dragon Boat Festival', '端午節', '🐉', 5, 5],
    ['qixi', 'Qixi Festival (Chinese Valentine’s Day)', '七夕', '🌌', 7, 7],
    ['mid-autumn', 'Mid-Autumn Festival', '中秋節', '🥮', 8, 15],
  ];
  for (const [id, name, zh, emoji, m, d] of lunar) {
    const date = lunarDateInYear(year, m, d);
    list.push(date ? { id, name, zh, emoji, date } : null);
  }
  const result = list.filter((h): h is Holiday => h !== null).sort((a, b) => a.date.localeCompare(b.date));
  cache.set(year, result);
  return result;
}

const daysBetween = (from: string, to: string) =>
  Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / 86400000);

/** 這段期間（節前 10 天到節後 2 天）有效的節日，附上距離天數（負數＝已過）。 */
export function nearbyHolidays(today: string): (Holiday & { daysUntil: number })[] {
  const y = fromDateKey(today).getFullYear();
  return [...holidaysOf(y - 1), ...holidaysOf(y), ...holidaysOf(y + 1)]
    .map((h) => ({ ...h, daysUntil: daysBetween(today, h.date) }))
    .filter((h) => h.daysUntil <= 10 && h.daysUntil >= -2)
    .sort((a, b) => Math.abs(a.daysUntil) - Math.abs(b.daysUntil));
}

const SEASONS = [
  { id: 'spring', months: [3, 4, 5], topic: 'spring (weather, plants, allergies, spring cleaning)', zh: '春季', emoji: '🌸' },
  { id: 'summer', months: [6, 7, 8], topic: 'summer (heat, typhoons, holidays, beach)', zh: '夏季', emoji: '☀️' },
  { id: 'autumn', months: [9, 10, 11], topic: 'autumn (harvest, falling leaves, back to school)', zh: '秋季', emoji: '🍁' },
  { id: 'winter', months: [12, 1, 2], topic: 'winter (cold fronts, hot pot, year-end)', zh: '冬季', emoji: '❄️' },
];

export function seasonOf(today: string) {
  const m = fromDateKey(today).getMonth() + 1;
  return SEASONS.find((s) => s.months.includes(m))!;
}

export const SCENARIOS = [
  { id: 'travel', topic: 'travel and airports', zh: '旅遊', emoji: '✈️' },
  { id: 'work', topic: 'the workplace and meetings', zh: '職場', emoji: '💼' },
  { id: 'dining', topic: 'dining and restaurants', zh: '餐廳', emoji: '🍽️' },
  { id: 'health', topic: 'health and seeing a doctor', zh: '看醫生', emoji: '🩺' },
  { id: 'shopping', topic: 'shopping and returns', zh: '購物', emoji: '🛍️' },
  { id: 'housing', topic: 'renting and housing', zh: '租屋', emoji: '🏠' },
  { id: 'money', topic: 'banking and money', zh: '銀行', emoji: '🏦' },
  { id: 'transport', topic: 'public transport', zh: '交通', emoji: '🚇' },
];

/**
 * 決定這一輪的主題單字。
 * 節日：當天或前 3 天 3 個字；前 4–7 天 2 個；前 8–10 天或節後 2 天，60% 機率 1 個。
 * 季節：沒有節日時 70% 機率 1–2 個，有節日時 30% 機率 1 個。
 * 生活情境：50% 機率 1 個（隨機挑一種情境）。
 * 主題字總數最多 wordsPerRound 的一半。
 */
export function pickThemes(today: string, wordsPerRound: number, rng: () => number = Math.random): ThemePick[] {
  const picks: ThemePick[] = [];
  const h = nearbyHolidays(today)[0];
  if (h) {
    const d = h.daysUntil;
    const count = d >= 0 && d <= 3 ? 3 : d >= 4 && d <= 7 ? 2 : rng() < 0.6 ? 1 : 0;
    if (count) picks.push({ id: h.id, kind: 'holiday', topic: h.name, zh: h.zh, emoji: h.emoji, count });
  }
  const s = seasonOf(today);
  if (rng() < (h ? 0.3 : 0.7)) picks.push({ id: s.id, kind: 'season', topic: s.topic, zh: s.zh, emoji: s.emoji, count: !h && rng() < 0.5 ? 2 : 1 });
  if (rng() < 0.5) {
    const sc = SCENARIOS[Math.floor(rng() * SCENARIOS.length)];
    picks.push({ id: sc.id, kind: 'scenario', topic: sc.topic, zh: sc.zh, emoji: sc.emoji, count: 1 });
  }
  // 總數不超過一半
  let budget = Math.floor(wordsPerRound / 2);
  return picks
    .map((p) => {
      const c = Math.min(p.count, budget);
      budget -= c;
      return { ...p, count: c };
    })
    .filter((p) => p.count > 0);
}
