import { googleCalendarUrl, parseTime, shouldRemindNow } from '../reminder';

describe('打開 App 時的提醒（步驟 6）', () => {
  test('(a) 今天還沒學、已過 21:00 → 提醒', () => {
    expect(shouldRemindNow(new Date(2026, 11, 19, 21, 0), '21:00', false)).toBe(true);
    expect(shouldRemindNow(new Date(2026, 11, 19, 23, 30), '21:00', false)).toBe(true);
  });

  test('(b) 今天已完成 → 不提醒', () => {
    expect(shouldRemindNow(new Date(2026, 11, 19, 22, 0), '21:00', true)).toBe(false);
  });

  test('還沒到提醒時間 → 不提醒', () => {
    expect(shouldRemindNow(new Date(2026, 11, 19, 20, 59), '21:00', false)).toBe(false);
  });

  test('格式錯誤的時間不提醒', () => {
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('9pm')).toBeNull();
    expect(shouldRemindNow(new Date(2026, 11, 19, 22, 0), 'abc', false)).toBe(false);
  });
});

describe('Google 日曆重複提醒網址', () => {
  test('每天 21:00、10 分鐘、附 App 網址', () => {
    const url = googleCalendarUrl('21:00', 'https://me.github.io/daily-english/', new Date(2026, 11, 19, 8, 0), 'Asia/Taipei');
    const p = new URL(url!).searchParams;
    expect(url!.startsWith('https://calendar.google.com/calendar/render?')).toBe(true);
    expect(p.get('action')).toBe('TEMPLATE');
    expect(p.get('dates')).toBe('20261219T210000/20261219T211000');
    expect(p.get('ctz')).toBe('Asia/Taipei');
    expect(p.get('recur')).toBe('RRULE:FREQ=DAILY');
    expect(p.get('details')).toContain('https://me.github.io/daily-english/');
  });

  test('時間格式錯誤回傳 null', () => {
    expect(googleCalendarUrl('9pm', 'x', new Date(), 'Asia/Taipei')).toBeNull();
  });
});
