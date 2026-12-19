import { useEffect, useState } from 'react';
import { fromDateKey, todayKey } from '../dates';
import { allSessions, listFlags, loadSettings, saveSettings, type AppSettings, type Flag } from '../db';
import { C1_BY_DIFFICULTY, DIFFICULTY_NAMES, streak } from '../game';
import { weeklyReport, type DayStat, type WeeklyReport } from '../stats';
import { Button, TopBar } from '../ui';

const WORD_OPTIONS = [5, 8, 10, 12, 15];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

const md = (key: string) => {
  const d = fromDateKey(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

export function WeeklyScreen(props: { onExit: () => void }) {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [streakDays, setStreakDays] = useState(0);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      const today = todayKey();
      const [sessions, s, f] = await Promise.all([allSessions(), loadSettings(), listFlags()]);
      setReport(weeklyReport(sessions, today));
      setStreakDays(streak(new Set(sessions.filter((x) => x.completed).map((x) => x.date)), today));
      setSettings(s);
      setFlags(f);
    })();
  }, []);

  if (!report || !settings) return null;
  const update = (patch: Partial<AppSettings>) => {
    setSettings({ ...settings, ...patch });
    setSaved(false);
  };

  return (
    <div className="page">
      <TopBar title="本週冒險報告" onBack={props.onExit} />

      <div className="hero">
        <div className="range">
          {md(report.from)} – {md(report.to)}
        </div>
        <div className="big">{report.weekXp} XP</div>
        <div className="sub">本週獲得的經驗值</div>
        <div className="week-dots" aria-label={`本週學習 ${report.studyDays} 天`}>
          {report.days.map((d) => (
            <div key={d.date}>
              <i className={d.completed ? 'on' : ''}>{d.completed ? '★' : ''}</i>
              {WEEKDAY[fromDateKey(d.date).getDay()]}
            </div>
          ))}
        </div>
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="k">📅 學習天數</div>
          <div className="v">
            {report.studyDays}
            <span className="u">/ 7 天</span>
          </div>
        </div>
        <div className="tile">
          <div className="k">🎯 平均答對率</div>
          <div className="v">
            {report.averageAccuracy ?? '—'}
            {report.averageAccuracy !== null && <span className="u">%</span>}
          </div>
        </div>
        <div className="tile">
          <div className="k">📖 新收集單字</div>
          <div className="v">
            {report.newWords}
            <span className="u">個</span>
          </div>
        </div>
        <div className="tile">
          <div className="k">🔥 連續天數</div>
          <div className="v">
            {streakDays}
            <span className="u">天</span>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>每日經驗值</h2>
        <XpChart days={report.days} today={report.to} />
      </div>

      <div className="card">
        <h2>最常錯的文法點</h2>
        {report.topWrongTopics.length === 0 ? (
          <p className="muted">本週文法題全對，太強了！💪</p>
        ) : (
          report.topWrongTopics.map((t, i) => (
            <div key={t.topic} className="topic">
              <span className="rank">{i + 1}</span>
              <span className="name" lang="en">
                {t.topic}
              </span>
              <span className="chip">錯 {t.count} 次</span>
            </div>
          ))
        )}
        <p className="muted" style={{ marginTop: 8 }}>
          AI 出題時會針對這些文法點多出題。
        </p>
      </div>

      <div className="card">
        <h2>難度</h2>
        <div className="chips">
          {DIFFICULTY_NAMES.map((name, i) => (
            <button
              key={name}
              className={`pick ${settings.difficulty === i + 1 ? 'on' : ''}`}
              onClick={() => update({ difficulty: i + 1, c1Ratio: C1_BY_DIFFICULTY[i] })}
            >
              {i + 1} {name}
            </button>
          ))}
        </div>
        <p className="muted">
          難度 {settings.difficulty}：C1 單字約 {Math.round(C1_BY_DIFFICULTY[settings.difficulty - 1] * 100)}%，文法也會跟著變難。
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.autoDifficulty}
            onChange={(e) => update({ autoDifficulty: e.target.checked })}
          />
          自動調整：一關答對 85% 以上升一級，未滿 60% 降一級
        </label>
        <h2 style={{ marginTop: 14 }}>每關單字數</h2>
        <div className="chips" style={{ marginBottom: 14 }}>
          {WORD_OPTIONS.map((v) => (
            <button key={v} className={`pick ${settings.wordsPerDay === v ? 'on' : ''}`} onClick={() => update({ wordsPerDay: v })}>
              {v}
            </button>
          ))}
        </div>
        <Button
          onClick={async () => {
            await saveSettings(settings);
            setSaved(true);
          }}
        >
          {saved ? '已儲存 ✓（下一份新題目開始套用）' : '儲存'}
        </Button>
      </div>

      {flags.length > 0 && (
        <div className="card">
          <h2>回報有問題的內容（{flags.length}）</h2>
          {flags.map((f) => (
            <p key={f.id} className="flagrow">
              <span className="muted">
                {f.date}・{f.kind === 'word' ? '單字' : '文法'}
              </span>
              <br />
              <span lang="en">{f.snippet}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** 7 天的經驗值長條圖：單一序列，點一下長條看當天細節。 */
function XpChart(props: { days: DayStat[]; today: string }) {
  const [active, setActive] = useState<string | null>(null);
  const W = 320;
  const H = 170;
  const top = 22;
  const bottom = 26;
  const plotH = H - top - bottom;
  const max = Math.max(60, ...props.days.map((d) => d.xp));
  const niceMax = Math.ceil(max / 50) * 50;
  const band = W / 7;
  const barW = Math.min(24, band * 0.5);
  const best = props.days.reduce((a, d) => (d.xp > a.xp ? d : a), props.days[0]);
  const shown = props.days.find((d) => d.date === active);

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="本週每日經驗值長條圖">
        {[0, 0.5, 1].map((t) => {
          const y = top + plotH * (1 - t);
          return (
            <g key={t}>
              <line x1={0} x2={W} y1={y} y2={y} stroke="#e8edf3" strokeWidth={1} />
              <text x={0} y={y - 4} fontSize={10} fill="#6b7a90">
                {Math.round(niceMax * t)}
              </text>
            </g>
          );
        })}
        {props.days.map((d, i) => {
          const h = (d.xp / niceMax) * plotH;
          const x = band * i + band / 2 - barW / 2;
          const y = top + plotH - h;
          const r = Math.min(4, h / 2);
          const isToday = d.date === props.today;
          const label = d.xp > 0 && (d.date === best.date || isToday);
          return (
            <g key={d.date}>
              {h > 0 && (
                <path
                  d={`M ${x} ${top + plotH} V ${y + r} Q ${x} ${y} ${x + r} ${y} H ${x + barW - r} Q ${x + barW} ${y} ${x + barW} ${y + r} V ${top + plotH} Z`}
                  fill="#0b8c80"
                  opacity={active && active !== d.date ? 0.45 : 1}
                />
              )}
              {label && (
                <text x={x + barW / 2} y={y - 5} fontSize={11} fontWeight={800} fill="#23324a" textAnchor="middle">
                  {d.xp}
                </text>
              )}
              <text
                x={band * i + band / 2}
                y={H - 8}
                fontSize={11}
                fontWeight={isToday ? 900 : 700}
                fill={isToday ? '#23324a' : '#6b7a90'}
                textAnchor="middle"
              >
                {isToday ? '今天' : WEEKDAY[fromDateKey(d.date).getDay()]}
              </text>
              {/* 點擊範圍比長條大：整個欄位 */}
              <rect
                x={band * i}
                y={0}
                width={band}
                height={H}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onClick={() => setActive(active === d.date ? null : d.date)}
                onMouseEnter={() => setActive(d.date)}
                onMouseLeave={() => setActive(null)}
              >
                <title>{`${md(d.date)}：${d.xp} XP${d.accuracy !== null ? `，答對率 ${d.accuracy}%` : '，沒有學習'}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <p className="muted" style={{ minHeight: '1.4em', margin: '6px 0 0' }} aria-live="polite">
        {shown
          ? `${md(shown.date)}（${WEEKDAY[fromDateKey(shown.date).getDay()]}）：${shown.xp} XP${shown.accuracy !== null ? `・答對率 ${shown.accuracy}%` : '・沒有學習'}`
          : '點長條看每天的細節'}
      </p>
      <table className="sr-only">
        <caption>本週每日經驗值</caption>
        <thead>
          <tr>
            <th>日期</th>
            <th>經驗值</th>
            <th>答對率</th>
          </tr>
        </thead>
        <tbody>
          {props.days.map((d) => (
            <tr key={d.date}>
              <td>{md(d.date)}</td>
              <td>{d.xp}</td>
              <td>{d.accuracy !== null ? `${d.accuracy}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
