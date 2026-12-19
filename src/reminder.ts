// 提醒：PWA 沒有伺服器就不能自己排推播，所以分兩部分：
// 1. Google 日曆：每天固定時間的重複提醒（日曆負責準時通知，做完也會響）。
// 2. 打開 App 時：過了提醒時間、今天還沒完成，就在首頁顯示提醒。

export function parseTime(s: string): { h: number; m: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

/** 打開 App 時要不要顯示「今天還沒學」的提醒。 */
export function shouldRemindNow(now: Date, reminderTime: string, completedToday: boolean): boolean {
  if (completedToday) return false;
  const t = parseTime(reminderTime);
  if (!t) return false;
  return now.getHours() * 60 + now.getMinutes() >= t.h * 60 + t.m;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function stamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

/**
 * 「新增到 Google 日曆」的網址：從 start 那天起，每天 reminderTime 一個 10 分鐘的活動。
 * 使用者在日曆頁面按「儲存」才會建立，App 不會自己改日曆。
 */
export function googleCalendarUrl(reminderTime: string, appUrl: string, start: Date, timeZone: string): string | null {
  const t = parseTime(reminderTime);
  if (!t) return null;
  const begin = new Date(start.getFullYear(), start.getMonth(), start.getDate(), t.h, t.m);
  const end = new Date(begin.getTime() + 10 * 60 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'DE：今天練英文了嗎？',
    details: `打開 App 完成今天的單字、短文和練習題：\n${appUrl}`,
    dates: `${stamp(begin)}/${stamp(end)}`,
    ctz: timeZone,
    recur: 'RRULE:FREQ=DAILY',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
