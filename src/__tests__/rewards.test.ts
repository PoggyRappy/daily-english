import { completionBonus, freezeToApply, hasPerk, levelInfo, levelStart, REWARDS, rewardsBetween, stageFor, typoAllowance, unlocked } from '../game';
import { profileStats } from '../stats';
import type { SessionRecord } from '../stats';
import { ICON_NAMES, THEME_ICON } from '../icons';
import { holidaysOf, SCENARIOS } from '../themes';

describe('升級曲線', () => {
  test('每升一級需要的經驗值多 100', () => {
    const gaps = [1, 2, 3, 9, 19].map((n) => levelStart(n + 1) - levelStart(n));
    expect(gaps).toEqual([100, 200, 300, 900, 1900]);
    expect(levelInfo(4500).level).toBe(10);
  });
});

describe('升級獎勵', () => {
  test('進化階段：Lv1 嫩芽、Lv5 花苞、Lv10 開花、Lv20 金色花冠', () => {
    expect([1, 4, 5, 9, 10, 19, 20, 30].map(stageFor)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  test('顏色與配件依等級解鎖，預設各有一個', () => {
    expect(unlocked(1, 'color')).toEqual(['mint']);
    expect(unlocked(6, 'color')).toEqual(['mint', 'sky', 'sakura']);
    expect(unlocked(1, 'accessory')).toEqual(['none']);
    expect(unlocked(12, 'accessory')).toEqual(['none', 'scarf', 'glasses', 'hat']);
  });
  test('實用加成：Lv4 拼字寬限 2 次、Lv8 連續保護、Lv15 完成加碼 10 XP', () => {
    expect([typoAllowance(3), typoAllowance(4)]).toEqual([1, 2]);
    expect([hasPerk(7, 'freeze'), hasPerk(8, 'freeze')]).toEqual([false, true]);
    expect([completionBonus(14), completionBonus(15)]).toEqual([0, 10]);
  });
  test('一次跳好幾級時，列出中間所有獎勵', () => {
    expect(rewardsBetween(4, 6).map((r) => r.name)).toEqual(['進化：花苞', '櫻花粉']);
    expect(rewardsBetween(6, 6)).toEqual([]);
  });
  test('每個等級最多一個獎勵，等級由小到大', () => {
    const lv = REWARDS.map((r) => r.level);
    expect(lv).toEqual([...lv].sort((a, b) => a - b));
    expect(new Set(lv).size).toBe(lv.length);
  });
});

describe('連續保護', () => {
  const done = (...d: string[]) => new Set(d);
  test('Lv8 起，昨天漏掉、前天有練習 → 保住昨天', () => {
    expect(freezeToApply(done('2026-12-18'), [], '2026-12-20', 8)).toBe('2026-12-19');
  });
  test('等級不夠、昨天有練習、或連漏兩天都不保護', () => {
    expect(freezeToApply(done('2026-12-18'), [], '2026-12-20', 7)).toBeNull();
    expect(freezeToApply(done('2026-12-19'), [], '2026-12-20', 8)).toBeNull();
    expect(freezeToApply(done('2026-12-17'), [], '2026-12-20', 8)).toBeNull();
  });
  test('7 天內只能用一次', () => {
    expect(freezeToApply(done('2026-12-18'), ['2026-12-14'], '2026-12-20', 8)).toBeNull();
    expect(freezeToApply(done('2026-12-18'), ['2026-12-12'], '2026-12-20', 8)).toBe('2026-12-19');
  });
});

describe('個人檔案', () => {
  const s = (id: number, date: string, xp: number): SessionRecord =>
    ({ id, date, completed: true, xp, results: [], content: null }) as unknown as SessionRecord;
  test('相處天數、最長連續、最棒的一天、最拿手的字', () => {
    const p = profileStats(
      [s(1, '2026-12-01', 100), s(2, '2026-12-02', 150), s(3, '2026-12-02', 120), s(4, '2026-12-05', 90)],
      [
        { word: { word: 'brisk' }, correct: 3, mastered: true },
        { word: { word: 'linger' }, correct: 1, mastered: false },
      ],
      '2026-12-10',
    );
    expect(p).toMatchObject({
      firstDate: '2026-12-01',
      daysTogether: 10,
      studyDays: 3,
      rounds: 4,
      words: 2,
      mastered: 1,
      longestStreak: 2,
      bestDay: { date: '2026-12-02', xp: 270 },
      favourite: { word: 'brisk', correct: 3 },
    });
  });
  test('沒有紀錄時不出錯', () => {
    expect(profileStats([], [], '2026-12-10')).toMatchObject({ firstDate: null, daysTogether: 0, bestDay: null, favourite: null });
  });
});

describe('圖示', () => {
  test('每個主題都有對應的圖示', () => {
    const ids = [
      ...holidaysOf(2026).map((h) => h.id),
      ...SCENARIOS.map((x) => x.id),
      'spring',
      'summer',
      'autumn',
      'winter',
    ];
    for (const id of ids) expect(ICON_NAMES, id).toContain(THEME_ICON[id]);
  });
});
