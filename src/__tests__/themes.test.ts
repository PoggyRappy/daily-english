import { easter, holidaysOf, lunarOf, nearbyHolidays, pickThemes, seasonOf } from '../themes';

const fixed = (v: number) => () => v;

test('農曆換算與節日日期', () => {
  expect(lunarOf('2026-02-17')).toEqual({ month: 1, day: 1 });
  const h = Object.fromEntries(holidaysOf(2026).map((x) => [x.id, x.date]));
  expect(h['lunar-new-year']).toBe('2026-02-17');
  expect(h['lantern']).toBe('2026-03-03');
  expect(h['dragon-boat']).toBe('2026-06-19');
  expect(h['mid-autumn']).toBe('2026-09-25');
  expect(h['christmas']).toBe('2026-12-25');
  expect(h['thanksgiving']).toBe('2026-11-26');
  expect(easter(2026)).toBe('2026-04-05');
  expect(easter(2027)).toBe('2027-03-28');
});

test('附近的節日：節前 10 天到節後 2 天', () => {
  expect(nearbyHolidays('2026-12-20').map((h) => [h.id, h.daysUntil])).toEqual([['christmas', 5]]);
  expect(nearbyHolidays('2026-12-27')[0]).toMatchObject({ id: 'christmas', daysUntil: -2 });
  expect(nearbyHolidays('2026-12-28').map((h) => h.id)).toEqual(['new-year']);
  expect(nearbyHolidays('2026-07-15')).toEqual([]);
  // 跨年：12 月底就能看到隔年元旦
  expect(nearbyHolidays('2026-12-29').map((h) => h.id)).toContain('new-year');
});

test('季節', () => {
  expect(seasonOf('2026-12-20').zh).toBe('冬季');
  expect(seasonOf('2026-04-01').zh).toBe('春季');
});

test('越接近節日，主題字越多；總數不超過一半', () => {
  expect(pickThemes('2026-12-23', 10, fixed(0.99))).toEqual([
    expect.objectContaining({ kind: 'holiday', zh: '聖誕節', count: 3 }),
  ]);
  expect(pickThemes('2026-12-20', 10, fixed(0.99))[0]).toMatchObject({ zh: '聖誕節', count: 2 });
  // 機率都抽中：節日 3 + 季節 1 + 情境 1，但 6 個字最多 3 個主題字
  const all = pickThemes('2026-12-24', 6, fixed(0));
  expect(all.reduce((a, p) => a + p.count, 0)).toBe(3);
  // 沒有節日的時候以季節為主
  expect(pickThemes('2026-07-15', 10, fixed(0)).map((p) => p.kind)).toEqual(['season', 'scenario']);
  expect(pickThemes('2026-07-15', 10, fixed(0.99))).toEqual([]);
});
