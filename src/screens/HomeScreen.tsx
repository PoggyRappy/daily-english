import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { InstallPromptEvent, Screen } from '../App';
import { PROVIDERS } from '../ai/providers';
import { addDays, fromDateKey, todayKey } from '../dates';
import { allSessions, dueWords, getApiKey, loadSettings, type AppSettings, type Session } from '../db';
import { levelInfo, streak } from '../game';
import { BUFFER_SIZE, ensureNextLesson, fillBuffer, isPreparing, onPrepareChange } from '../prepare';
import { shouldRemindNow } from '../reminder';
import { Icon, THEME_ICON } from '../icons';
import { MyMascot, refreshPlayer, usePlayer } from '../player';
import { ProfileSheet } from './ProfileSheet';
import { daySummary, type SessionRecord } from '../stats';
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
  const [profile, setProfile] = useState(false);
  const player = usePlayer();

  const load = useCallback(async () => {
    const settings = await loadSettings();
    const [hasKey, sessions, due] = await Promise.all([
      getApiKey(settings.provider).then(Boolean),
      allSessions(),
      dueWords(today).then((d) => d.length),
    ]);
    setData({ settings, hasKey, sessions, due });
    void refreshPlayer();
    return { hasKey, sessions };
  }, [today]);

  const prepare = useCallback(() => {
    setError('');
    ensureNextLesson()
      .then(() => load())
      .then(() => fillBuffer())
      .catch(async (e) => {
        // 已經有準備好的題目就先不打擾，下一次補題時會再試
        const { sessions } = await load();
        if (!sessions.some((s) => !s.completed && s.content)) setError(e instanceof Error ? e.message : String(e));
      });
  }, [load]);

  useEffect(
    () =>
      onPrepareChange(() => {
        setPreparing(isPreparing());
        if (!isPreparing()) void load(); // 每產生完一套就更新「已準備幾套」
      }),
    [load],
  );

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
  const readyList = data.sessions.filter((s) => !s.completed && s.content);
  const next = readyList[0];
  const ready = !!next;
  // 上一輪沒出到、留到這一輪先出的題數
  const leftover = Math.min(data.settings.roundSize, readyList.reduce((a, s) => a + (s.queue?.length ?? 0), 0));
  const totalXp = done.reduce((a, s) => a + s.xp, 0);
  const lv = levelInfo(totalXp);
  // 連續保護蓋住的日子也算有練習
  const st = streak(new Set([...completed, ...player.freezes]), today);
  const remind = shouldRemindNow(new Date(), data.settings.reminderTime, doneToday);

  let goLabel = doneToday ? '再挑戰' : '開始';
  let goIcon = 'sparkle';
  let goDisabled = false;
  if (!data.hasKey) {
    goDisabled = true;
    goLabel = '未設定';
  } else if (!ready) {
    goDisabled = true;
    goIcon = 'hourglass';
    goLabel = preparing ? '準備中' : '未就緒';
  }

  return (
    <div className="page">
      <div className="hud">
        <button className="avatar" onClick={() => setProfile(true)} aria-label={`等級 ${lv.level}，打開冒險者面板`}>
          <span className="face">
            <MyMascot size={40} />
          </span>
          <span className="lv">Lv.{lv.level}</span>
        </button>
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
          <div className="n">
            <Icon name="flame" size={18} />
            {st}
          </div>
          <div className="muted" style={{ fontSize: '0.7rem' }}>
            連續
          </div>
        </div>
        <button className="round-btn" onClick={() => props.onNavigate('settings')} aria-label="設定">
          <Icon name="gear" size={24} />
        </button>
      </div>

      {remind && <p className="banner"><Icon name="clock" size={18} /> 已經過了 {data.settings.reminderTime}，今天還沒練習喔！</p>}
      {!data.hasKey && (
        <p className="banner">
          先到右上角 <Icon name="gear" size={16} /> 設定 {PROVIDERS[data.settings.provider].label} 的 API 金鑰，才能產生每日題目。
        </p>
      )}

      <Trail today={today} sessions={data.sessions} />

      <div className="card status-card">
        {doneToday && (
          <p className="today-score">
            今天完成 <b>{todayDone.length}</b> 輪・<b>+{todayDone.reduce((a, s) => a + s.xp, 0)}</b> XP <Icon name="sparkle" size={18} />
          </p>
        )}
        {error ? (
          <>
            <p className="error">{error}</p>
            <Button onClick={prepare}>重新產生題目</Button>
          </>
        ) : ready ? (
          <>
            <h2>{doneToday ? '下一輪題目準備好了，再挑戰一次！' : '今天的題目準備好了'}</h2>
            <p className="muted">
              {(next!.content!.themes ?? []).length > 0 && (
                <>
                  本輪主題{' '}
                  {next!.content!.themes!.map((t, i) => (
                    <span key={t.id} className="theme-chip">
                      {i > 0 && '、'}
                      {THEME_ICON[t.id] ? <Icon name={THEME_ICON[t.id]} size={18} /> : t.emoji} {t.zh}
                    </span>
                  ))}
                  <br />
                </>
              )}
              本輪 {data.settings.roundSize} 題{leftover > 0 ? `（先出上次留下的 ${leftover} 題）` : ''}
              {data.due > 0 ? `・${data.due} 個複習` : ''}・每答對一題 +10 XP
            </p>
            <p className="muted small ready-count">
              已準備 {readyList.length} 套題目{preparing && readyList.length < BUFFER_SIZE ? '，正在準備下一套…' : ''}
            </p>
          </>
        ) : data.hasKey ? (
          <>
            <h2>AI 正在準備{doneToday ? '下一輪' : '今天的'}題目…</h2>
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
              <Icon name="phone" size={18} /> 安裝到主畫面
            </Button>
          </div>
        )}
      </div>

      <nav className="dock">
        <button className="dock-side" onClick={() => props.onNavigate('collection')}>
          <span><Icon name="book" size={26} /></span>
          <span>圖鑑</span>
        </button>
        <button
          className="go"
          disabled={goDisabled}
          onClick={() => props.onNavigate('lesson')}
        >
          <span className="ic"><Icon name={goIcon} size={30} /></span>
          <span>{goLabel}</span>
        </button>
        <button className="dock-side" onClick={() => props.onNavigate('weekly')}>
          <span><Icon name="chart" size={26} /></span>
          <span>週報</span>
        </button>
      </nav>
      {profile && <ProfileSheet onClose={() => setProfile(false)} />}
    </div>
  );
}

const SEEN_DATE = 'de:seenDate';
const SEEN_ROUNDS = 'de:seenRounds';
const XS = [30, 68, 34, 64, 30, 66, 36];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

const label = (date: string) => {
  const d = fromDateKey(date);
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAY[d.getDay()]}）`;
};

/**
 * 日期路線：前 3 天 → 今天 → 後 3 天，由下往上走。小芽站在今天。
 * 新的一天第一次打開，小芽會從上次來的那天跑過來；剛做完一輪回到首頁，牠會開心地跳一跳。
 * 點過去的日期（或今天）可以看那天做過的題目摘要。
 */
function Trail(props: { today: string; sessions: SessionRecord[] }) {
  const H = 430;
  const points = XS.map((x, i) => ({ date: addDays(props.today, i - 3), x, y: H - 40 - i * ((H - 80) / 6) }));
  const at = (date: string) => points.find((p) => p.date === date) ?? points[0];
  const done = props.sessions.filter((s) => s.completed);
  const rounds = (date: string) => done.filter((s) => s.date === date).length;

  const seenDate = localStorage.getItem(SEEN_DATE);
  const seenRounds = Number(localStorage.getItem(SEEN_ROUNDS) ?? done.length);
  const shouldRun = !!seenDate && seenDate < props.today;
  const shouldCheer = !shouldRun && done.length > seenRounds;
  const [pos, setPos] = useState(() => (shouldRun ? at(seenDate!) : at(props.today)));
  const [mode, setMode] = useState<'' | 'running' | 'cheer'>('');
  const [open, setOpen] = useState<string | null>(null);

  useLayoutEffect(() => {
    localStorage.setItem(SEEN_DATE, props.today);
    localStorage.setItem(SEEN_ROUNDS, String(done.length));
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (shouldRun) {
      timers.push(setTimeout(() => {
        setMode('running');
        setPos(at(props.today));
      }, 450));
      timers.push(setTimeout(() => setMode(''), 450 + 1300));
    } else if (shouldCheer) {
      timers.push(setTimeout(() => setMode('cheer'), 300));
      timers.push(setTimeout(() => setMode(''), 300 + 1600));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.today, done.length]);

  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const facingLeft = mode === 'running' && seenDate !== null && at(props.today).x < at(seenDate).x;
  return (
    <div className="trail" aria-label="本週路線，點日期可以看當天練習的摘要">
      <svg className="road" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden>
        <path d={d} fill="none" stroke="rgba(255,255,255,0.9)" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 26 }} />
        <path d={d} fill="none" stroke="#f3d9a4" strokeDasharray="2 14" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 6 }} />
      </svg>
      {points.map((p) => {
        const isToday = p.date === props.today;
        const future = p.date > props.today;
        const n = rounds(p.date);
        return (
          <button
            key={p.date}
            className={`node ${isToday ? 'today' : ''} ${n > 0 ? 'done' : ''} ${future ? 'locked' : ''}`}
            style={{ left: `${p.x}%`, top: p.y }}
            disabled={future}
            onClick={() => setOpen(p.date)}
            aria-label={`${label(p.date)}${n > 0 ? `，完成 ${n} 輪` : ''}`}
          >
            {future ? <Icon name="lock" size={16} /> : isToday ? '' : n > 0 ? <Icon name="star" size={20} /> : '·'}
            {n > 1 && <span className="count">×{n}</span>}
            <small>{isToday ? '今天' : label(p.date)}</small>
          </button>
        );
      })}
      <div className={`runner ${mode} ${facingLeft ? 'left' : ''}`} style={{ left: `${pos.x}%`, top: pos.y }} aria-hidden>
        <MyMascot mood={mode === 'cheer' ? 'cheer' : 'happy'} />
      </div>
      {open && <DaySheet summary={daySummary(props.sessions, open)} isToday={open === props.today} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** 某一天的練習摘要。 */
function DaySheet(props: { summary: ReturnType<typeof daySummary>; isToday: boolean; onClose: () => void }) {
  const s = props.summary;
  const mark = (c: boolean | null) => (c === null ? '－' : c ? '✓' : '✗');
  return (
    <div className="modal-bg" onClick={props.onClose}>
      <div className="modal day-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${label(s.date)} 的練習摘要`}>
        <h2>{props.isToday ? '今天' : label(s.date)} 的練習</h2>
        {s.rounds.length === 0 ? (
          <p className="muted">{props.isToday ? '今天還沒完成任何一輪，按「開始」來挑戰吧！' : '這天沒有練習。'}</p>
        ) : (
          <>
            <div className="day-stats">
              <span>完成 <b>{s.rounds.length}</b> 輪</span>
              <span>+<b>{s.xp}</b> XP</span>
              <span>答對率 <b>{s.accuracy ?? '—'}%</b></span>
            </div>
            {s.rounds.map((r, i) => (
              <section key={r.id} className="round">
                <h3>
                  第 {i + 1} 輪 <span className="muted">+{r.xp} XP・答對率 {r.accuracy ?? '—'}%</span>
                </h3>
                <ul>
                  {r.words.map((w) => (
                    <li key={w.word} className={w.correct === false ? 'bad' : ''}>
                      <span className="mk">{mark(w.correct)}</span>
                      <b lang="en">{w.word}</b>
                      <span className="muted">{w.meaning}</span>
                      {w.hinted && <span className="tiny"><Icon name="bulb" size={14} label="用了提示" /></span>}
                    </li>
                  ))}
                  {r.reviews.map((w) => (
                    <li key={`r-${w.word}`} className={w.correct ? '' : 'bad'}>
                      <span className="mk">{mark(w.correct)}</span>
                      <b lang="en">{w.word}</b>
                      <span className="muted">複習</span>
                    </li>
                  ))}
                  {r.grammar.map((g, gi) => (
                    <li key={`g-${gi}`} className={g.correct === false ? 'bad' : ''}>
                      <span className="mk">{mark(g.correct)}</span>
                      <span lang="en">{g.topic}</span>
                      <span className="muted">文法</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
        <button className="btn secondary" onClick={props.onClose}>
          關閉
        </button>
      </div>
    </div>
  );
}
