// 單字圖鑑：學過的字像收集品一樣排列，精熟的字會發光。
import { useEffect, useState } from 'react';
import { allWords, type StoredWord } from '../db';
import { mastery, type Mastery } from '../game';
import { SpeakButton, TopBar } from '../ui';

const LABEL: Record<Mastery, string> = { mastered: '精熟', learning: '複習中', new: '新收集' };
const BADGE: Record<Mastery, string> = { mastered: '🌟', learning: '🔄', new: '' };

export function CollectionScreen(props: { onExit: () => void }) {
  const [words, setWords] = useState<StoredWord[] | null>(null);
  const [filter, setFilter] = useState<Mastery | 'all'>('all');
  const [open, setOpen] = useState<StoredWord | null>(null);

  useEffect(() => {
    allWords().then((w) => setWords(w.reverse())); // 新的在前
  }, []);

  if (!words) return null;
  const counts = { mastered: 0, learning: 0, new: 0 } as Record<Mastery, number>;
  words.forEach((w) => counts[mastery(w)]++);
  const shown = words.filter((w) => filter === 'all' || mastery(w) === filter);

  return (
    <div className="page">
      <TopBar title="單字圖鑑" onBack={props.onExit} />
      <div className="dex-head">
        <div className="reward">
          <div className="v">{words.length}</div>
          <div className="k">已收集</div>
        </div>
        <div className="reward xp">
          <div className="v">{counts.mastered}</div>
          <div className="k">🌟 精熟</div>
        </div>
        <div className="reward">
          <div className="v" style={{ color: 'var(--sky-dark)' }}>
            {counts.learning}
          </div>
          <div className="k">🔄 複習中</div>
        </div>
      </div>
      <div className="chips">
        {(['all', 'mastered', 'learning', 'new'] as const).map((f) => (
          <button key={f} className={`pick ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? '全部' : LABEL[f]}
          </button>
        ))}
      </div>
      {words.length === 0 ? (
        <div className="card">
          <h2>還沒有收集到單字</h2>
          <p className="muted">完成每日冒險，學過的單字就會收進圖鑑。答對兩次以上，或完成三次複習，單字就會發光。</p>
        </div>
      ) : (
        <div className="dex-list">
          {shown.map((w) => {
            const m = mastery(w);
            return (
              <button key={w.key} className={`dex-row ${m}`} onClick={() => setOpen(w)}>
                <span className="w" lang="en">
                  {w.word.word}
                </span>
                <span className="pos">{w.word.pos}</span>
                <span className="z">{w.word.meaning_zh}</span>
                {BADGE[m] && (
                  <span className="badge" aria-label={LABEL[m]}>
                    {BADGE[m]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {open && (
        <div className="modal-bg" onClick={() => setOpen(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ alignItems: 'center' }}>
              <div className="big-word" lang="en" style={{ flex: 1 }}>
                {open.word.word}
              </div>
              <SpeakButton text={open.word.word} />
            </div>
            <div className="chips">
              <span className="chip">{open.word.pos}</span>
              <span className={`chip ${open.word.cefr === 'C1' ? 'c1' : 'b2'}`}>{open.word.cefr}</span>
              <span className="chip">
                {BADGE[mastery(open)]} {LABEL[mastery(open)]}
              </span>
            </div>
            <div className="zh-big">{open.word.meaning_zh}</div>
            <p className="muted" lang="en">
              {open.word.definition_en}
            </p>
            <div className="intro-ex">
              <p lang="en">{open.word.example}</p>
              <p className="muted">{open.word.example_zh}</p>
            </div>
            <p className="muted">
              {open.learnedDate} 收集・答對 {open.correct} 次・答錯 {open.wrong} 次
            </p>
            <button className="btn secondary" onClick={() => setOpen(null)}>
              關閉
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
