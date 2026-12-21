import { useEffect, useState } from 'react';
import { keyFormatError, normalizeKey, PROVIDERS, testKey, type Provider } from '../ai/providers';
import {
  backupError,
  clearRecords,
  exportBackup,
  getApiKey,
  importBackup,
  loadSettings,
  saveSettings,
  setApiKey,
  type AppSettings,
  ROUND_SIZES,
} from '../db';
import { todayKey } from '../dates';
import { fx, setFxPrefs } from '../fx';
import { C1_BY_DIFFICULTY, DIFFICULTY_NAMES, levelCounts } from '../game';
import { googleCalendarUrl, parseTime } from '../reminder';
import { Icon } from '../icons';
import { Button, TopBar } from '../ui';

type Tab = 'api' | 'reminder' | 'other';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'api', label: 'API', icon: 'key' },
  { id: 'reminder', label: '提醒', icon: 'clock' },
  { id: 'other', label: '其他', icon: 'gear' },
];
const WORD_OPTIONS = [5, 8, 10, 12, 15];

export function SettingsScreen(props: { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('api');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('');
  const [testing, setTesting] = useState(false);
  const say = (m: string) => {
    setMessage(m);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    (async () => {
      const s = await loadSettings();
      setSettings(s);
      setTime(s.reminderTime);
      setHasKey(!!(await getApiKey(s.provider)));
    })();
  }, []);

  if (!settings) return null;
  const info = PROVIDERS[settings.provider];

  /** 「其他」分頁的選項一改就存。 */
  async function update(patch: Partial<AppSettings>, note: string) {
    const next = { ...settings!, ...patch };
    await saveSettings(next);
    setSettings(next);
    setFxPrefs(next);
    say(note);
  }

  async function doExport() {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `DE-backup-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say(`已匯出備份（${data.lessons.length} 輪練習、${data.words.length} 個單字）。檔案裡不含 API 金鑰。`);
  }

  async function doImport(file: File | undefined) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const err = backupError(data);
      if (err) return say(`✗ ${err}`);
      if (!window.confirm(`要用這份備份（${data.lessons.length} 輪練習、${data.words.length} 個單字）取代目前所有紀錄嗎？目前的紀錄會被覆蓋。`)) return;
      await importBackup(data);
      const s = await loadSettings();
      setSettings(s);
      setFxPrefs(s);
      say('✓ 已從備份還原。API 金鑰沒有變動。');
    } catch {
      say('✗ 讀不懂這個檔案，請選擇 DE 匯出的 .json 備份檔。');
    }
  }

  async function doClear() {
    if (!window.confirm('確定要清除所有學習紀錄嗎？（練習紀錄、單字圖鑑、回報內容）')) return;
    if (!window.confirm('清除後無法復原。建議先匯出備份。真的要清除嗎？')) return;
    await clearRecords();
    say('已清除所有學習紀錄。設定和 API 金鑰保留。');
  }

  async function chooseProvider(p: Provider) {
    const next = { ...settings!, provider: p };
    await saveSettings(next);
    setSettings(next);
    setKeyInput('');
    setHasKey(!!(await getApiKey(p)));
    setMessage('');
  }

  async function saveKey() {
    const key = normalizeKey(keyInput);
    const formatError = keyFormatError(key);
    if (formatError) {
      say(formatError);
      return;
    }
    await setApiKey(settings!.provider, key);
    setHasKey(!!key);
    setKeyInput('');
    say(key ? '金鑰已儲存在這支手機上。可以按「測試金鑰」確認能不能用。' : '金鑰已刪除。');
  }

  async function runTest() {
    const key = await getApiKey(settings!.provider);
    if (!key) return;
    setTesting(true);
    say('測試中…');
    try {
      await testKey(settings!.provider, key);
      say('✓ 金鑰可以用，可以開始今日學習了。');
    } catch (e) {
      say(`✗ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setTesting(false);
    }
  }

  async function saveTime() {
    if (!parseTime(time)) {
      say('時間格式請用 HH:MM，例如 21:00。');
      return;
    }
    const next = { ...settings!, reminderTime: time };
    await saveSettings(next);
    setSettings(next);
    say(`提醒時間改為 ${time}。如果已經加過 Google 日曆，記得也到日曆裡改時間。`);
  }

  function addToCalendar() {
    const appUrl = new URL(import.meta.env.BASE_URL, location.origin).href;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const url = googleCalendarUrl(settings!.reminderTime, appUrl, new Date(), tz);
    if (url) window.open(url, '_blank', 'noopener');
  }

  return (
    <div className="page">
      <TopBar title="設定" onBack={props.onExit} />
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`tab ${tab === t.id ? 'on' : ''}`}
            onClick={() => {
              setTab(t.id);
              setMessage('');
            }}
          >
            <Icon name={t.icon} size={18} /> {t.label}
          </button>
        ))}
      </div>
      {message && (
        <p className="banner" role="status">
          {message}
        </p>
      )}

      {tab === 'api' && (
        <>
          <div className="card">
            <h2>出題用的 AI 服務</h2>
            <div className="chips">
              {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
                <button key={p} className={`pick ${settings.provider === p ? 'on' : ''}`} onClick={() => chooseProvider(p)}>
                  {PROVIDERS[p].label}
                </button>
              ))}
            </div>
            {settings.provider === 'gemini' && (
              <p className="muted">Gemini 免費方案送出的內容（出題要求、已學單字）會被 Google 用來改善產品。</p>
            )}
          </div>
          <div className="card">
            <h2>{info.label} 的 API 金鑰</h2>
            <p className="muted">
              {hasKey ? '已設定 ✓（輸入新的會取代舊的）' : '尚未設定'}
              <br />
              {info.whereToGetKey}
            </p>
            <input
              type="password"
              autoComplete="off"
              placeholder={info.keyHint}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
            <Button onClick={saveKey} disabled={!keyInput.trim() && !hasKey}>
              {keyInput.trim() ? '儲存金鑰' : '刪除金鑰'}
            </Button>
            {hasKey && (
              <Button variant="secondary" onClick={runTest} disabled={testing}>
                {testing ? '測試中…' : '測試金鑰'}
              </Button>
            )}
            <p className="muted">金鑰只存在這支手機的瀏覽器裡，只會送給你選的 AI 服務，備份檔也不會包含它。</p>
          </div>
        </>
      )}

      {tab === 'reminder' && (
        <div className="card">
          <h2>每日提醒</h2>
          <p className="muted">
            過了提醒時間打開 App，如果今天還沒練習，首頁會提醒你。要準時收到通知，請加到 Google 日曆（日曆每天都會通知，練習過也會）。
          </p>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <Button variant="secondary" onClick={saveTime}>
            儲存提醒時間
          </Button>
          <Button onClick={addToCalendar}><Icon name="calendar" size={20} /> 加到 Google 日曆（每天 {settings.reminderTime}）</Button>
        </div>
      )}

      {tab === 'other' && (
        <>
          <div className="card">
            <h2>難度</h2>
            <div className="chips">
              {DIFFICULTY_NAMES.map((name, i) => (
                <button
                  key={name}
                  className={`pick ${settings.difficulty === i + 1 ? 'on' : ''}`}
                  onClick={() => update({ difficulty: i + 1, c1Ratio: C1_BY_DIFFICULTY[i] }, `難度改為 ${name}，下一份新題目開始套用。`)}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="muted">
              目標 {DIFFICULTY_NAMES[settings.difficulty - 1]}：每套單字{' '}
              {Object.entries(levelCounts(settings.wordsPerDay, settings.difficulty))
                .map(([lv, n]) => `${lv} ${n} 個`)
                .join('、')}
              ，文法也會跟著變難。（IELTS 5 約等於 CEFR B1、6–6.5 約 B2、7–8 約 C1、8.5 以上約 C2）
            </p>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.autoDifficulty}
                onChange={(e) => update({ autoDifficulty: e.target.checked }, e.target.checked ? '已開啟自動調整難度。' : '已關閉自動調整難度。')}
              />
              自動調整：一輪答對 85% 以上升一級，未滿 60% 降一級
            </label>
            <h2>每輪題數</h2>
            <p className="muted small">一輪練習出幾題。準備好的題目沒出完的，會留到下一輪先出。</p>
            <div className="chips">
              {ROUND_SIZES.map((v) => (
                <button
                  key={v}
                  className={`pick ${settings.roundSize === v ? 'on' : ''}`}
                  onClick={() => update({ roundSize: v }, `每輪改為 ${v} 題，下一輪開始套用。`)}
                >
                  {v}
                </button>
              ))}
            </div>
            <h2>每套單字數</h2>
            <p className="muted small">AI 每準備一套題目放幾個新單字。</p>
            <div className="chips">
              {WORD_OPTIONS.map((v) => (
                <button
                  key={v}
                  className={`pick ${settings.wordsPerDay === v ? 'on' : ''}`}
                  onClick={() => update({ wordsPerDay: v }, `每套改為 ${v} 個單字，下一份新題目開始套用。`)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>音效與震動</h2>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={async (e) => {
                  await update({ sound: e.target.checked }, e.target.checked ? '已開啟音效。' : '已關閉音效。');
                  if (e.target.checked) fx('right');
                }}
              />
              答對、答錯、提示時播放音效
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.vibrate}
                onChange={async (e) => {
                  await update({ vibrate: e.target.checked }, e.target.checked ? '已開啟震動。' : '已關閉震動。');
                  if (e.target.checked) fx('hint');
                }}
              />
              答題時震動{'vibrate' in navigator ? '' : '（這個瀏覽器不支援）'}
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.autoSpeak}
                onChange={(e) => update({ autoSpeak: e.target.checked }, e.target.checked ? '已開啟自動朗讀。' : '已關閉自動朗讀。')}
              />
              答完題自動念出單字和例句
            </label>
          </div>

          <div className="card">
            <h2>資料備份</h2>
            <p className="muted">學習紀錄只存在這個瀏覽器裡。換手機或清除瀏覽器資料前，先匯出備份檔，之後再匯入就能還原。</p>
            <Button variant="secondary" onClick={doExport}>
              <Icon name="download" size={20} /> 匯出備份
            </Button>
            <label className="btn secondary file-btn">
              <Icon name="upload" size={20} /> 從備份還原
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  void doImport(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <Button variant="coral" onClick={doClear}>
              <Icon name="trash" size={20} /> 清除所有學習紀錄
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
