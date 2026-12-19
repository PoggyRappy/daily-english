import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { InstallPromptEvent, Screen } from '../App';
import { PROVIDERS } from '../ai/providers';
import { todayKey } from '../dates';
import { allSessions, dueWords, getApiKey, loadSettings, type AppSettings, type Session } from '../db';
import { levelInfo, streak } from '../game';
import { ensureNextLesson, isPreparing, onPrepareChange } from '../prepare';
import { shouldRemindNow } from '../reminder';
import { Button } from '../ui';

interface HomeData {
  settings: AppSettings;
  hasKey: boolean;
  sessions: Session[];
  due: number;
}

export function HomeScreen(props: {
  onNavigate: (s: Screen) => void;
  installEvent: InstallPromptEvent | null;
  onInstalled: () => void;
}) {
  const today = todayKey();
  const [data, setData] = useState<HomeData | null>(null);
  const [preparing, setPreparing] = useState(isPreparing());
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

  const prepare = useCallback(() => {
    setError('');
    ensureNextLesson()
      .then(() => load())
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [load]);

  useEffect(() => onPrepareChange(() => setPreparing(isPreparing())), []);

  useEffect(() => {
    (async () => {
      const { hasKey } = await load();
      // 一打開就開始準備下一關（已經準備好的話會直接沿用）
      if (hasKey) prepare();
    })();
  }, [load, prepare]);

  if (!data) return null;

  const done = data.sessions.filter((s) => s.completed);
  const todayDone = done.filter((s) => s.date === today);
  const completed = new Set(done.map((s) => s.date));
  const doneToday = todayDone.length > 0;
  const next = data.sessions.find((s) => !s.completed && s.content);
  const ready = !!next;
  const nextNo = done.length + 1;
  const totalXp = done.reduce((a, s) => a + s.xp, 0);
  const lv = levelInfo(totalXp);
  const st = streak(completed, today);
  const remind = shouldRemindNow(new Date(), data.settings.reminderTime, doneToday);

  let goLabel = doneToday ? '下一關' : '開始';
  let goIcon = '✦';
  let goDisabled = false;
  if (!data.hasKey) {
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

      {remind && <p className="banner">⏰ 已經過了 {data.settings.reminderTime}，今天還沒玩任何一關！</p>}
      {!data.hasKey && (
        <p className="banner">
          先到右上角 ⚙️ 設定 {PROVIDERS[data.settings.provider].label} 的 API 金鑰，才能產生每日題目。
        </p>
      )}

      <Trail doneCount={done.length} />

      <div className="card status-card">
        {doneToday && (
          <p className="today-score">
            今天完成 <b>{todayDone.length}</b> 關・<b>+{todayDone.reduce((a, s) => a + s.xp, 0)}</b> XP 🎉
          </p>
        )}
        {error ? (
          <>
            <p className="error">{error}</p>
            <Button onClick={prepare}>重新產生題目</Button>
          </>
        ) : ready ? (
          <>
            <h2>第 {nextNo} 關準備好了</h2>
            <p className="muted">
              {next!.content!.words.length} 個新單字・{next!.content!.grammar.length} 題文法
              {data.due > 0 ? `・${data.due} 個複習` : ''}・每答對一題 +10 XP
            </p>
          </>
        ) : data.hasKey ? (
          <>
            <h2>AI 正在準備第 {nextNo} 關…</h2>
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
          className="go"
          disabled={goDisabled}
          onClick={() => props.onNavigate('lesson')}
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

const SEEN_KEY = 'de:seenLessons';
const XS = [30, 68, 34, 64, 30, 66, 36];

/**
 * 關卡路線：最近完成的 3 關 → 下一關 → 之後的 3 關，由下往上走。
 * 角色站在下一關；剛完成一關回到首頁時，角色會從上一關跑過來。
 */
function Trail(props: { doneCount: number }) {
  const H = 430;
  const current = props.doneCount + 1; // 下一關的編號
  const first = Math.max(1, current - 3);
  const points = XS.map((x, i) => ({ no: first + i, x, y: H - 40 - i * ((H - 80) / 6) }));
  const at = (no: number) => points.find((p) => p.no === no)!;
  const seen = Number(localStorage.getItem(SEEN_KEY) ?? props.doneCount);
  const shouldRun = props.doneCount > seen && current > 1;
  const [pos, setPos] = useState(() => (shouldRun ? at(current - 1) : at(current)));
  const [running, setRunning] = useState(false);

  useLayoutEffect(() => {
    localStorage.setItem(SEEN_KEY, String(props.doneCount));
    if (!shouldRun) {
      setPos(at(current));
      return;
    }
    const start = setTimeout(() => {
      setRunning(true);
      setPos(at(current));
    }, 450);
    const stop = setTimeout(() => setRunning(false), 450 + 1300);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.doneCount]);

  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const facingLeft = shouldRun && at(current).x < at(current - 1).x;
  return (
    <div className="trail" aria-label={`關卡路線，下一關是第 ${current} 關`}>
      <svg className="road" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden>
        <path d={d} fill="none" stroke="rgba(255,255,255,0.9)" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 26 }} />
        <path d={d} fill="none" stroke="#f3d9a4" strokeDasharray="2 14" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 6 }} />
      </svg>
      {points.map((p) => {
        const isNext = p.no === current;
        const isDone = p.no < current;
        return (
          <div key={p.no} className={`node ${isNext ? 'today' : ''} ${isDone ? 'done' : ''}`} style={{ left: `${p.x}%`, top: p.y }}>
            {isDone ? '★' : isNext ? '' : '🔒'}
            <small>{isNext ? `第 ${p.no} 關` : p.no}</small>
          </div>
        );
      })}
      <div
        className={`runner ${running ? 'running' : ''} ${facingLeft ? 'left' : ''}`}
        style={{ left: `${pos.x}%`, top: pos.y }}
        aria-hidden
      >
        <Explorer />
      </div>
    </div>
  );
}

/** 原創的小探險家角色（帽子、背包），用漸層和高光做出立體感；跑步時腳和手會擺動。 */
function Explorer() {
  const line = '#1b2a40';
  return (
    <svg viewBox="0 0 64 84" width="74" height="97">
      <defs>
        <radialGradient id="ex-skin" cx="0.38" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#ffeedd" />
          <stop offset="0.6" stopColor="#ffd2ad" />
          <stop offset="1" stopColor="#e9a57c" />
        </radialGradient>
        <radialGradient id="ex-shirt" cx="0.35" cy="0.25" r="0.85">
          <stop offset="0" stopColor="#ffb199" />
          <stop offset="0.55" stopColor="#ff7a59" />
          <stop offset="1" stopColor="#d8502f" />
        </radialGradient>
        <radialGradient id="ex-cap" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#7cf0e2" />
          <stop offset="0.55" stopColor="#12b5a5" />
          <stop offset="1" stopColor="#08776d" />
        </radialGradient>
        <linearGradient id="ex-brim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#13a596" />
          <stop offset="1" stopColor="#065e56" />
        </linearGradient>
        <linearGradient id="ex-pack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="0.5" stopColor="#ffc83d" />
          <stop offset="1" stopColor="#c98f00" />
        </linearGradient>
        <linearGradient id="ex-pants" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3d5378" />
          <stop offset="0.5" stopColor="#2a3c5c" />
          <stop offset="1" stopColor="#1b2a40" />
        </linearGradient>
        <linearGradient id="ex-shoe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c9d3e0" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="80" rx="17" ry="4" fill="rgba(0,0,0,0.22)" />
      <g className="body">
        {/* 腳 */}
        <g className="leg l">
          <rect x="21.5" y="58" width="9" height="15" rx="4.5" fill="url(#ex-pants)" stroke={line} strokeWidth="1.2" />
          <path d="M19 71.5 h12 a3.5 3.5 0 0 1 0 7 h-9 a4 4 0 0 1 -3 -7z" fill="url(#ex-shoe)" stroke={line} strokeWidth="1.2" />
        </g>
        <g className="leg r">
          <rect x="33.5" y="58" width="9" height="15" rx="4.5" fill="url(#ex-pants)" stroke={line} strokeWidth="1.2" />
          <path d="M33 71.5 h12 a3.5 3.5 0 0 1 0 7 h-9 a4 4 0 0 1 -3 -7z" fill="url(#ex-shoe)" stroke={line} strokeWidth="1.2" />
        </g>
        {/* 背包 */}
        <rect x="9" y="35" width="15" height="22" rx="6" fill="url(#ex-pack)" stroke={line} strokeWidth="1.2" />
        <rect x="11" y="44" width="10" height="7" rx="3" fill="#e0a400" stroke={line} strokeWidth="1" />
        <ellipse cx="14" cy="39" rx="3" ry="1.8" fill="#fff" opacity="0.6" />
        {/* 身體 */}
        <path d="M18 44 q0 -12 14 -12 q14 0 14 12 v10 q0 7 -7 7 h-14 q-7 0 -7 -7z" fill="url(#ex-shirt)" stroke={line} strokeWidth="1.2" />
        <path d="M26 33 l6 6 l6 -6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
        <path d="M21 41 q1 -5 5 -7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.45" />
        <path d="M24 33.5 L17 52" stroke="#9c6b00" strokeWidth="2.4" strokeLinecap="round" />
        {/* 手 */}
        <g className="arm">
          <rect x="42" y="37" width="7.5" height="15" rx="3.75" fill="url(#ex-shirt)" stroke={line} strokeWidth="1.2" />
          <circle cx="45.8" cy="53" r="3.6" fill="url(#ex-skin)" stroke={line} strokeWidth="1.2" />
        </g>
        {/* 頭 */}
        <circle cx="21.5" cy="24" r="3.4" fill="url(#ex-skin)" stroke={line} strokeWidth="1.2" />
        <circle cx="33" cy="22" r="13.5" fill="url(#ex-skin)" stroke={line} strokeWidth="1.2" />
        <ellipse cx="40" cy="29" rx="3" ry="1.8" fill="#ff8f8f" opacity="0.55" />
        <ellipse cx="37.5" cy="24.2" rx="2.1" ry="2.7" fill={line} />
        <circle cx="38.3" cy="23.2" r="0.9" fill="#fff" />
        <path d="M36 31 q2.6 1.8 5.2 -0.3" stroke={line} strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {/* 帽子 */}
        <path d="M19.2 19.5 a14 12.5 0 0 1 27.6 0 q0 1.5 -1.5 1.5 h-24.6 q-1.5 0 -1.5 -1.5z" fill="url(#ex-cap)" stroke={line} strokeWidth="1.2" />
        <path d="M38 15.8 h14 a2.5 2.5 0 0 1 0 5 h-14z" fill="url(#ex-brim)" stroke={line} strokeWidth="1.2" />
        <path d="M24 13 q4 -4.5 10 -4.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.6" />
        <circle cx="33" cy="7.6" r="2" fill="#ffc83d" stroke={line} strokeWidth="1" />
        <rect x="21" y="17" width="5" height="3" rx="1.5" fill="#ffc83d" opacity="0.9" />
      </g>
    </svg>
  );
}
