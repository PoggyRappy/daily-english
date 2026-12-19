import { useEffect, useState } from 'react';
import { keyFormatError, normalizeKey, PROVIDERS, testKey, type Provider } from '../ai/providers';
import { getApiKey, loadSettings, saveSettings, setApiKey, type AppSettings } from '../db';
import { googleCalendarUrl, parseTime } from '../reminder';
import { Button, Header } from '../ui';

export function SettingsScreen(props: { onExit: () => void }) {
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
    <>
      <Header title="設定" onBack={props.onExit} />
      <section className="content">
        {message && <p className="banner" role="status">{message}</p>}
        <div className="card">
          <h2>出題用的 AI 服務</h2>
          <div className="chips">
            {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
              <button key={p} className={`chip ${settings.provider === p ? 'on' : ''}`} onClick={() => chooseProvider(p)}>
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
          <p className="muted">金鑰只存在這支手機的瀏覽器裡，只會送給你選的 AI 服務。</p>
        </div>

        <div className="card">
          <h2>每日提醒</h2>
          <p className="muted">
            過了提醒時間打開 App，如果今天還沒學，首頁會提醒你。要準時收到通知，請加到 Google 日曆（日曆每天都會通知，學完了也會）。
          </p>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <Button variant="secondary" onClick={saveTime}>
            儲存提醒時間
          </Button>
          <Button onClick={addToCalendar}>📅 加到 Google 日曆（每天 {settings.reminderTime}）</Button>
        </div>

        <p className="muted">學習紀錄只存在這個瀏覽器裡；清除瀏覽器資料或解除安裝會一起刪除。</p>
      </section>
    </>
  );
}
