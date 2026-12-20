import { useEffect, useState } from 'react';
import { fromDateKey, todayKey } from '../dates';
import { allSessions, listFlags, loadFreezes, loadSettings, type Flag } from '../db';
import { DIFFICULTY_NAMES, streak } from '../game';
import { Icon } from '../icons';
import { MyMascot } from '../player';
import { CEFR } from '../schema';
import { weekCompare, weeklyBadges, weeklyNote, type DayStat, type WeekCompare } from '../stats';
import { TopBar } from '../ui';

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

const md = (key: string) => {
  const d = fromDateKey(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

/** 和上週比較的箭頭。 */
function Delta(props: { now: number | null; last: number | null; unit?: string }) {
  if (props.now === null || props.last === null) return <span className="delta flat">上週沒有資料</span>;
  const d = props.now - props.last;
  if (d === 0) return <span className="delta flat">和上週持平</span>;
  return (
    <span className={`delta ${d > 0 ? 'up' : 'down'}`}>
      {d > 0 ? '▲' : '▼'} {Math.abs(d)}
      {props.unit ?? ''}
    </span>
  );
}

export function WeeklyScreen(props: { onExit: () => void }) {
  const [data, setData] = useState<{ c: WeekCompare; streakDays: number; level: number } | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);

  useEffect(() => {
    (async () => {
      const today = todayKey();
      const [sessions, f, settings, freezes] = await Promise.all([allSessions(), listFlags(), loadSettings(), loadFreezes()]);
      setData({
        c: weekCompare(sessions, today),
        streakDays: streak(new Set([...sessions.filter((x) => x.completed).map((x) => x.date), ...freezes]), today),
        level: settings.difficulty,
      });
      setFlags(f);
    })();
  }, []);

  if (!data) return null;
  const { now, last } = data.c;
  const badges = weeklyBadges(now, data.streakDays);
  const earned = badges.filter((b) => b.earned).length;
  const cefrTotal = CEFR.reduce((a, k) => a + (now.cefr[k] ?? 0), 0);
  const level = now.difficulty ?? { from: data.level, to: data.level };

  return (
    <div className="page">
      <TopBar title="本週冒險報告" onBack={props.onExit} />

      <div className="hero">
        <div className="range">
          {md(now.from)} – {md(now.to)}
        </div>
        <div className="big">{now.weekXp} XP</div>
        <div className="sub">本週獲得的經驗值</div>
        <div className="week-dots" aria-label={`本週學習 ${now.studyDays} 天`}>
          {now.days.map((d) => (
            <div key={d.date}>
              <i className={d.completed ? 'on' : ''}>{d.completed ? <Icon name="star" size={16} /> : ''}</i>
              {WEEKDAY[fromDateKey(d.date).getDay()]}
            </div>
          ))}
        </div>
      </div>

      <div className="card note-card">
        <MyMascot size={64} mood={earned > 0 || now.rounds > last.rounds ? 'cheer' : 'happy'} />
        <p className="bubble">{weeklyNote(data.c, earned)}</p>
      </div>

      <div className="card">
        <h2>和上週比較</h2>
        <div className="tiles">
          <div className="tile">
            <div className="k">完成輪數</div>
            <div className="v">
              {now.rounds}
              <span className="u">輪</span>
            </div>
            <Delta now={now.rounds} last={last.rounds} />
          </div>
          <div className="tile">
            <div className="k">經驗值</div>
            <div className="v">
              {now.weekXp}
              <span className="u">XP</span>
            </div>
            <Delta now={now.weekXp} last={last.weekXp} />
          </div>
          <div className="tile">
            <div className="k">平均答對率</div>
            <div className="v">
              {now.averageAccuracy ?? '—'}
              {now.averageAccuracy !== null && <span className="u">%</span>}
            </div>
            <Delta now={now.averageAccuracy} last={last.averageAccuracy} unit="%" />
          </div>
          <div className="tile">
            <div className="k">學習天數</div>
            <div className="v">
              {now.studyDays}
              <span className="u">/ 7 天</span>
            </div>
            <Delta now={now.studyDays} last={last.studyDays} unit=" 天" />
          </div>
        </div>
        <h2 style={{ marginTop: 16 }}>每日答對率</h2>
        <AccuracyChart now={now.days} last={last.days} today={now.to} />
      </div>

      <div className="card">
        <h2>學習統計</h2>
        <div className="tiles">
          <div className="tile">
            <div className="k"><Icon name="book" size={16} /> 新單字</div>
            <div className="v">
              {now.newWords}
              <span className="u">個</span>
            </div>
          </div>
          <div className="tile">
            <div className="k"><Icon name="cycle" size={16} /> 複習</div>
            <div className="v">
              {now.reviews}
              <span className="u">次</span>
            </div>
          </div>
          <div className="tile">
            <div className="k"><Icon name="flame" size={16} /> 連續天數</div>
            <div className="v">
              {data.streakDays}
              <span className="u">天</span>
            </div>
          </div>
          <div className="tile">
            <div className="k"><Icon name="cap" size={16} /> 難度</div>
            <div className="v small">
              {level.from === level.to ? DIFFICULTY_NAMES[level.to - 1] : `${DIFFICULTY_NAMES[level.from - 1]} → ${DIFFICULTY_NAMES[level.to - 1].replace('IELTS ', '')}`}
            </div>
          </div>
        </div>
        <h2 style={{ marginTop: 16 }}>新單字的程度</h2>
        {cefrTotal === 0 ? (
          <p className="muted">這週還沒有新單字。</p>
        ) : (
          <>
            <div className="cefr-bar" role="img" aria-label={CEFR.filter((k) => now.cefr[k]).map((k) => `${k} ${now.cefr[k]} 個`).join('，')}>
              {CEFR.filter((k) => now.cefr[k]).map((k) => (
                <i key={k} className={`lv-${k}`} style={{ flexGrow: now.cefr[k] }} title={`${k}：${now.cefr[k]} 個`} />
              ))}
            </div>
            <div className="cefr-legend">
              {CEFR.filter((k) => now.cefr[k]).map((k) => (
                <span key={k}>
                  <i className={`lv-${k}`} />
                  {k} <b>{now.cefr[k]}</b>
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2>
          本週徽章 <span className="muted">{earned} / {badges.length}</span>
        </h2>
        <div className="badges">
          {badges.map((b) => (
            <div key={b.id} className={`badge-item ${b.earned ? 'on' : ''}`}>
              <div className="b-icon"><Icon name={b.icon} size={34} /></div>
              <div className="b-name">{b.name}</div>
              <div className="b-how">{b.how}</div>
            </div>
          ))}
        </div>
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

const C_NOW = '#0b8c80';
const C_LAST = '#8a98ab';

/** 本週與上週的每日答對率折線圖（同一個 0–100% 軸）；沒學習的日子斷開。 */
function AccuracyChart(props: { now: DayStat[]; last: DayStat[]; today: string }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320;
  const H = 180;
  const left = 30;
  const right = 12;
  const top = 14;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const x = (i: number) => left + (plotW / 6) * i;
  const y = (v: number) => top + plotH * (1 - v / 100);
  const segments = (days: DayStat[]) => {
    const out: string[] = [];
    let cur: string[] = [];
    days.forEach((d, i) => {
      if (d.accuracy === null) {
        if (cur.length) out.push(cur.join(' '));
        cur = [];
      } else cur.push(`${cur.length ? 'L' : 'M'} ${x(i)} ${y(d.accuracy)}`);
    });
    if (cur.length) out.push(cur.join(' '));
    return out;
  };
  const series = [
    { key: 'last', name: '上週', color: C_LAST, days: props.last, dash: '5 4' },
    { key: 'now', name: '本週', color: C_NOW, days: props.now, dash: undefined },
  ];
  const any = [...props.now, ...props.last].some((d) => d.accuracy !== null);
  const fmt = (v: number | null) => (v === null ? '沒有學習' : `${v}%`);

  return (
    <div>
      <div className="chart-legend">
        <span>
          <i style={{ background: C_NOW }} />
          本週
        </span>
        <span>
          <i className="dashed" style={{ borderColor: C_LAST }} />
          上週同一天
        </span>
      </div>
      {!any ? (
        <p className="muted">這兩週還沒有完成的練習。</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="本週與上週每日答對率折線圖">
          {[0, 50, 100].map((t) => (
            <g key={t}>
              <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} stroke="#e8edf3" strokeWidth={1} />
              <text x={left - 6} y={y(t) + 3} fontSize={10} fill="#6b7a90" textAnchor="end">
                {t}%
              </text>
            </g>
          ))}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={top} y2={top + plotH} stroke="#c9d3df" strokeWidth={1} />}
          {series.map((s) =>
            segments(s.days).map((d, k) => (
              <path key={`${s.key}${k}`} d={d} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
            )),
          )}
          {series.map((s) =>
            s.days.map((d, i) =>
              d.accuracy === null ? null : (
                <circle
                  key={`${s.key}-${i}`}
                  cx={x(i)}
                  cy={y(d.accuracy)}
                  r={active === i ? 5.5 : 4}
                  fill={s.key === 'now' ? s.color : '#fff'}
                  stroke={s.key === 'now' ? '#fff' : s.color}
                  strokeWidth={2}
                />
              ),
            ),
          )}
          {props.now.map((d, i) => (
            <g key={d.date}>
              <text
                x={x(i)}
                y={H - 8}
                fontSize={11}
                fontWeight={d.date === props.today ? 900 : 700}
                fill={d.date === props.today ? '#23324a' : '#6b7a90'}
                textAnchor="middle"
              >
                {d.date === props.today ? '今天' : WEEKDAY[fromDateKey(d.date).getDay()]}
              </text>
              <rect
                x={x(i) - plotW / 12}
                y={0}
                width={plotW / 6}
                height={H}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onClick={() => setActive(active === i ? null : i)}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
              />
            </g>
          ))}
        </svg>
      )}
      <p className="muted" style={{ minHeight: '1.4em', margin: '6px 0 0' }} aria-live="polite">
        {active !== null
          ? `${md(props.now[active].date)}（${WEEKDAY[fromDateKey(props.now[active].date).getDay()]}）本週 ${fmt(props.now[active].accuracy)}・上週 ${fmt(props.last[active].accuracy)}`
          : any
            ? '點圖表看每天的數字'
            : ''}
      </p>
      <table className="sr-only">
        <caption>本週與上週每日答對率</caption>
        <thead>
          <tr>
            <th>星期</th>
            <th>本週</th>
            <th>上週</th>
          </tr>
        </thead>
        <tbody>
          {props.now.map((d, i) => (
            <tr key={d.date}>
              <td>{WEEKDAY[fromDateKey(d.date).getDay()]}</td>
              <td>{fmt(d.accuracy)}</td>
              <td>{fmt(props.last[i].accuracy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
