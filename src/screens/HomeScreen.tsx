import { useCallback, useEffect, useState } from 'react';
import type { InstallPromptEvent, Screen } from '../App';
import { PROVIDERS } from '../ai/providers';
import { addDays, fromDateKey, todayKey } from '../dates';
import { allSessions, dueWords, getApiKey, loadSettings, type AppSettings, type Session } from '../db';
import { levelInfo, streak } from '../game';
import { ensureContent, isPreparing, onPrepareChange } from '../prepare';
import { shouldRemindNow } from '../reminder';
import { Button } from '../ui';

interface HomeData {
  settings: AppSettings;
  hasKey: boolean;
  sessions: Session[];
  due: number;
}

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

export function HomeScreen(props: {
  onNavigate: (s: Screen) => void;
  installEvent: InstallPromptEvent | null;
  onInstalled: () => void;
}) {
  const today = todayKey();
  const [data, setData] = useState<HomeData | null>(null);
  const [preparing, setPreparing] = useState(isPreparing(today));
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const settings = await loadSettings();
    const [hasKey, sessions, due] = await Promise.all([
      getApiKey(settings.provider).then(Boolean),
      allSessions(),
      dueWords(today).then((d) => d.length),
    ]);
    setData({ settings, hasKey, sessions, due });
    return { hasKey, sessions };
  }, [today]);

  const prepare = useCallback(
    (date: string, silent: boolean) => {
      setError('');
      ensureContent(date)
        .then(() => load())
        .catch((e) => {
          if (!silent) setError(e instanceof Error ? e.message : String(e));
        });
    },
    [load],
  );

  useEffect(() => onPrepareChange(() => setPreparing(isPreparing(today))), [today]);

  useEffect(() => {
    (async () => {
      const { hasKey, sessions } = await load();
      if (!hasKey) return;
      const t = sessions.find((s) => s.date === today);
      // 一打開就開始準備今天的題目；今天做完了就先準備明天的
      if (!t?.completed && !t?.content) prepare(today, false);
      else if (t?.completed && !sessions.some((s) => s.date === addDays(today, 1) && s.content)) {
        prepare(addDays(today, 1), true);
      }
    })();
  }, [load, prepare, today]);

  if (!data) return null;

  const todaySession = data.sessions.find((s) => s.date === today);
  const completed = new Set(data.sessions.filter((s) => s.completed).map((s) => s.date));
  const doneToday = completed.has(today);
  const ready = !!todaySession?.content;
  const totalXp = data.sessions.reduce((a, s) => a + (s.completed ? s.xp : 0), 0);
  const lv = levelInfo(totalXp);
  const st = streak(completed, today);
  const remind = shouldRemindNow(new Date(), data.settings.reminderTime, doneToday);

  let goLabel = '開始';
  let goIcon = '✦';
  let goDisabled = false;
  if (doneToday) {
    goLabel = '完成';
    goIcon = '★';
  } else if (!data.hasKey) {
    goDisabled = true;
    goLabel = '未設定';
  } else if (!ready) {
    goDisabled = true;
    goIcon = '⏳';
    goLabel = preparing ? '準備中' : '未就緒';
  }

  return (
    <div className="page">
      <div className="hud">
        <div className="avatar" aria-label={`等級 ${lv.level}`}>
          🧭<span className="lv">Lv.{lv.level}</span>
        </div>
        <div className="xpbox">
          <div className="top">
            <span>經驗值</span>
            <span>
              {lv.into} / {lv.need} XP
            </span>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.min(100, (lv.into / lv.need) * 100)}%` }} />
          </div>
        </div>
        <div className={`streak ${st === 0 ? 'off' : ''}`} title="連續天數">
          <div className="n">🔥{st}</div>
          <div className="muted" style={{ fontSize: '0.7rem' }}>
            連續
          </div>
        </div>
        <button className="round-btn" onClick={() => props.onNavigate('settings')} aria-label="設定">
          ⚙️
        </button>
      </div>

      {remind && <p className="banner">⏰ 已經過了 {data.settings.reminderTime}，今天的冒險還沒完成！</p>}
      {!data.hasKey && (
        <p className="banner">
          先到右上角 ⚙️ 設定 {PROVIDERS[data.settings.provider].label} 的 API 金鑰，才能產生每日題目。
        </p>
      )}

      <Trail today={today} completed={completed} />

      <div className="card status-card">
        {doneToday ? (
          <>
            <h2>今天的冒險完成了！🎉</h2>
            <p className="muted">獲得 {todaySession?.xp ?? 0} XP。明天的題目會先幫你準備好。</p>
          </>
        ) : error ? (
          <>
            <p className="error">{error}</p>
            <Button onClick={() => prepare(today, false)}>重新產生題目</Button>
          </>
        ) : ready ? (
          <>
            <h2>今日題目準備好了</h2>
            <p className="muted">
              {todaySession!.content!.words.length} 個新單字・2 題文法
              {data.due > 0 ? `・${data.due} 個複習` : ''}・約 10 分鐘
            </p>
          </>
        ) : data.hasKey ? (
          <>
            <h2>AI 正在準備今天的題目…</h2>
            <p className="muted">大約 20–40 秒，可以先逛逛圖鑑。</p>
          </>
        ) : (
          <h2>設定好金鑰就能開始冒險</h2>
        )}
        {props.installEvent && (
          <div style={{ marginTop: 12 }}>
            <Button
              variant="secondary"
              onClick={async () => {
                await props.installEvent!.prompt();
                props.onInstalled();
              }}
            >
              📲 安裝到主畫面
            </Button>
          </div>
        )}
      </div>

      <nav className="dock">
        <button className="dock-side" onClick={() => props.onNavigate('collection')}>
          <span>📖</span>
          <span>圖鑑</span>
        </button>
        <button
          className={`go ${doneToday ? 'done' : ''}`}
          disabled={goDisabled}
          onClick={() => props.onNavigate(doneToday ? 'weekly' : 'lesson')}
        >
          <span className="ic">{goIcon}</span>
          <span>{goLabel}</span>
        </button>
        <button className="dock-side" onClick={() => props.onNavigate('weekly')}>
          <span>📊</span>
          <span>週報</span>
        </button>
      </nav>
    </div>
  );
}

/** 本週路線：前 3 天 → 今天 → 後 3 天，由下往上走。 */
function Trail(props: { today: string; completed: Set<string> }) {
  const H = 430;
  const xs = [30, 68, 34, 50, 70, 32, 66];
  const points = xs.map((x, i) => ({
    date: addDays(props.today, i - 3),
    x,
    y: H - 40 - i * ((H - 80) / 6),
  }));
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  return (
    <div className="trail" aria-label="本週路線">
      <svg className="road" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden>
        <path d={d} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 26 }} />
        <path d={d} fill="none" stroke="#f3d9a4" strokeWidth="4" strokeDasharray="2 14" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 6 }} />
      </svg>
      {points.map((p) => {
        const isToday = p.date === props.today;
        const done = props.completed.has(p.date);
        const day = fromDateKey(p.date);
        return (
          <div
            key={p.date}
            className={`node ${isToday ? 'today' : ''} ${done ? 'done' : ''}`}
            style={{ left: `${p.x}%`, top: p.y }}
          >
            {done ? '★' : isToday ? '✦' : p.date > props.today ? '🔒' : '·'}
            <small>{isToday ? '今天' : `${day.getMonth() + 1}/${day.getDate()}（${WEEKDAY[day.getDay()]}）`}</small>
          </div>
        );
      })}
    </div>
  );
}
