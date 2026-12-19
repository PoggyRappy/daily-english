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

/** 原創的小探險家角色（背包、帽子），跑步時腳會擺動。 */
function Explorer() {
  return (
    <svg viewBox="0 0 64 80" width="56" height="70">
      <ellipse cx="32" cy="76" rx="16" ry="4" fill="rgba(0,0,0,0.18)" className="shadow" />
      <g className="body">
        <rect className="leg l" x="22" y="56" width="8" height="16" rx="4" fill="#23324a" />
        <rect className="leg r" x="34" y="56" width="8" height="16" rx="4" fill="#23324a" />
        <rect x="12" y="34" width="12" height="20" rx="5" fill="#e0a400" />
        <rect x="18" y="32" width="28" height="28" rx="10" fill="#ff7a59" />
        <rect className="arm" x="42" y="36" width="7" height="16" rx="3.5" fill="#ffd8b5" />
        <circle cx="32" cy="22" r="14" fill="#ffd8b5" />
        <path d="M17 20 a15 13 0 0 1 30 0 z" fill="#12b5a5" />
        <rect x="30" y="16" width="22" height="5" rx="2.5" fill="#0b8c80" />
        <circle cx="37" cy="24" r="2" fill="#23324a" />
        <path d="M34 30 q3 2 6 0" stroke="#23324a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
