import { useEffect, useState } from 'react';
import { todayKey } from '../dates';
import { allSessions, listFlags, loadSettings, saveSettings, type AppSettings, type Flag } from '../db';
import { weeklyReport, type WeeklyReport } from '../stats';
import { Button, Header } from '../ui';

const C1_OPTIONS = [0, 0.3, 0.5, 0.7, 1];
const WORD_OPTIONS = [5, 8, 10, 12, 15];

export function WeeklyScreen(props: { onExit: () => void }) {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      const [sessions, s, f] = await Promise.all([allSessions(), loadSettings(), listFlags()]);
      setReport(weeklyReport(sessions, todayKey()));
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
    <>
      <Header title="週報" onBack={props.onExit} />
      <section className="content">
        <div className="card">
          <p className="muted">
            {report.from} ～ {report.to}
          </p>
          <div className="stats">
            <div>
              <div className="big">{report.studyDays}</div>
              <div className="muted">學習天數</div>
            </div>
            <div>
              <div className="big">{report.averageScore ?? '—'}</div>
              <div className="muted">平均分數（/5）</div>
            </div>
          </div>
          <h2>最常錯的文法點</h2>
          {report.topWrongTopics.length === 0 ? (
            <p className="muted">本週沒有答錯的文法題</p>
          ) : (
            <ol>
              {report.topWrongTopics.map((t) => (
                <li key={t.topic}>
                  <span lang="en">{t.topic}</span>（{t.count} 次）
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="card">
          <h2>調整難度：C1 單字比重</h2>
          <div className="chips">
            {C1_OPTIONS.map((v) => (
              <button key={v} className={`chip ${settings.c1Ratio === v ? 'on' : ''}`} onClick={() => update({ c1Ratio: v })}>
                {Math.round(v * 100)}%
              </button>
            ))}
          </div>
          <p className="muted">其餘為 B2。</p>
          <h2>每日單字數</h2>
          <div className="chips">
            {WORD_OPTIONS.map((v) => (
              <button key={v} className={`chip ${settings.wordsPerDay === v ? 'on' : ''}`} onClick={() => update({ wordsPerDay: v })}>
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
            {saved ? '已儲存 ✓（明天的內容開始套用）' : '儲存'}
          </Button>
        </div>

        <div className="card">
          <h2>標記有問題的內容（{flags.length}）</h2>
          {flags.length === 0 && <p className="muted">還沒有標記</p>}
          {flags.map((f) => (
            <p key={f.id} className="flagrow">
              <span className="muted">
                {f.date}・{{ word: '單字', article: '短文', question: '題目' }[f.kind]}
              </span>
              <br />
              <span lang="en">{f.snippet}</span>
            </p>
          ))}
        </div>
      </section>
    </>
  );
}
