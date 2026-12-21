// 單字圖鑑：學過的字依字母 A–Z 分區，用顏色標出精熟、複習中、新收集。
import { useEffect, useState } from 'react';
import { allWords, type StoredWord } from '../db';
import { mastery, type Mastery } from '../game';
import { SpeakButton, TopBar } from '../ui';

const LABEL: Record<Mastery, string> = { mastered: '精熟', learning: '複習中', new: '新收集' };

/** 圖鑑上的狀態圖示：精熟是金色星章，複習中是藍色循環箭頭章。 */
export function MasteryIcon(props: { m: Mastery; size?: number }) {
  const s = props.size ?? 26;
  if (props.m === 'new') return null;
  if (props.m === 'mastered')
    return (
      <svg width={s} height={s} viewBox="0 0 32 32" aria-label={LABEL.mastered} role="img">
        <defs>
          <radialGradient id="mi-gold" cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="#fff3b8" />
            <stop offset="0.55" stopColor="#ffc83d" />
            <stop offset="1" stopColor="#d99a00" />
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="14" fill="url(#mi-gold)" stroke="#b07b00" strokeWidth="1.5" />
        <path d="M16 7.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L16 20.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#fff" stroke="#b07b00" strokeWidth="1" strokeLinejoin="round" />
        <path d="M8 9.5a10 10 0 0 1 6-4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.8" />
      </svg>
    );
  return (
    <svg width={s} height={s} viewBox="0 0 32 32" aria-label={LABEL.learning} role="img">
      <defs>
        <linearGradient id="mi-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7fd4ff" />
          <stop offset="1" stopColor="#2b8fd6" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill="url(#mi-sky)" stroke="#1f6fa8" strokeWidth="1.5" />
      <path d="M10.5 14.5a6 6 0 0 1 10.3-3.4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M21.6 7.6l-.3 4.4-4.3-.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21.5 17.5a6 6 0 0 1-10.3 3.4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10.4 24.4l.3-4.4 4.3.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const letterOf = (w: StoredWord) => {
  const c = w.word.word.trim()[0]?.toUpperCase() ?? '#';
  return c >= 'A' && c <= 'Z' ? c : '#';
};
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function CollectionScreen(props: { onExit: () => void }) {
  const [words, setWords] = useState<StoredWord[] | null>(null);
  const [open, setOpen] = useState<StoredWord | null>(null);

  useEffect(() => {
    allWords().then((w) => setWords(w.sort((a, b) => a.word.word.localeCompare(b.word.word, 'en', { sensitivity: 'base' }))));
  }, []);

  if (!words) return null;
  const groups = new Map<string, StoredWord[]>();
  for (const w of words) {
    const k = letterOf(w);
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  const keys = [...ALPHABET, '#'].filter((k) => groups.has(k));
  const jump = (k: string) => document.getElementById(`dex-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="page">
      <TopBar title={`單字圖鑑・${words.length} 個`} onBack={props.onExit} />
      {words.length === 0 ? (
        <div className="card">
          <h2>還沒有收集到單字</h2>
          <p className="muted">完成每日冒險，學過的單字就會依字母收進圖鑑。答對兩次以上，或完成三次複習，單字就會變成金色。</p>
        </div>
      ) : (
        <>
          <nav className="az" aria-label="依字母跳轉">
            {ALPHABET.map((k) => (
              <button key={k} disabled={!groups.has(k)} onClick={() => jump(k)}>
                {k}
              </button>
            ))}
          </nav>
          {keys.map((k) => (
            <section key={k} id={`dex-${k}`} className="dex-section">
              <h2 className="dex-letter">
                {k}
                <span>{groups.get(k)!.length}</span>
              </h2>
              <div className="dex-list">
                {groups.get(k)!.map((w) => {
                  const m = mastery(w);
                  return (
                    <button key={w.key} className={`dex-row ${m}`} onClick={() => setOpen(w)} aria-label={`${w.word.word}，${LABEL[m]}`}>
                      <span className="w" lang="en">
                        {w.word.word}
                      </span>
                      <span className="pos">{w.word.pos}</span>
                      <span className="z">{w.word.meaning_zh}</span>
                      <MasteryIcon m={m} size={22} />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="dex-legend">
            <span className="mastered">精熟</span>
            <span className="learning">複習中</span>
            <span className="new">新收集</span>
          </p>
        </>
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
              <span className={`chip ${open.word.cefr === 'C1' || open.word.cefr === 'C2' ? 'c1' : 'b2'}`}>{open.word.cefr}</span>
              <span className={`chip m-${mastery(open)}`}>
                <MasteryIcon m={mastery(open)} size={16} /> {LABEL[mastery(open)]}
              </span>
            </div>
            <div className="zh-big">
              {open.word.emoji && <span className="word-emoji">{open.word.emoji}</span>}
              {open.word.meaning_zh}
            </div>
            {open.word.memory_zh && <p className="memory-tip">記法：{open.word.memory_zh}</p>}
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
