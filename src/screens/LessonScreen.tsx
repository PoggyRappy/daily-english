// 每日關卡：一次一題，答完馬上看對錯和中文解釋；答錯的題目會在最後再出現一次。
import { useEffect, useMemo, useState } from 'react';
import { addDays, todayKey } from '../dates';
import { allSessions, completeSession, dueWords, recordReview, saveLearnedWords } from '../db';
import { levelInfo, streak, xpForLesson } from '../game';
import { BLANK, buildLesson, checkAnswer, type Exercise, type Step } from '../lesson';
import { ensureContent } from '../prepare';
import type { DailyContent, ItemResult, Word } from '../schema';
import { accuracy } from '../stats';
import { Button, FlagButton, Loading, SpeakButton, speak } from '../ui';
import { findWordMatch } from '../validate';

interface Summary {
  xp: number;
  accuracy: number;
  streak: number;
  levelBefore: number;
  levelAfter: number;
  wrongWords: string[];
}

export function LessonScreen(props: { onExit: () => void }) {
  const today = todayKey();
  const [content, setContent] = useState<DailyContent | null>(null);
  const [queue, setQueue] = useState<Step[]>([]);
  const [pos, setPos] = useState(0);
  const [results, setResults] = useState<Map<string, ItemResult>>(new Map());
  const [choice, setChoice] = useState('');
  const [feedback, setFeedback] = useState<{ correct: boolean } | null>(null);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await ensureContent(today);
        const due = (await dueWords(today)).map((w) => w.word);
        if (cancelled) return;
        setContent(c);
        setQueue(buildLesson(c.words, c.grammar, due));
        setPos(0);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today, attempt]);

  const step = queue[pos];
  const total = queue.length;

  async function finish(final: Map<string, ItemResult>) {
    const list = [...final.values()];
    const xp = xpForLesson(list);
    const before = (await allSessions()).filter((s) => s.completed);
    const xpBefore = before.reduce((a, s) => a + s.xp, 0);
    await saveLearnedWords(content!.words, today, list);
    for (const r of list.filter((x) => x.kind === 'review')) await recordReview(r.ref, r.correct, today);
    await completeSession(today, list, xp);
    const done = new Set([...before.map((s) => s.date), today]);
    setSummary({
      xp,
      accuracy: accuracy(list) ?? 0,
      streak: streak(done, today),
      levelBefore: levelInfo(xpBefore).level,
      levelAfter: levelInfo(xpBefore + xp).level,
      wrongWords: list.filter((r) => !r.correct && r.kind !== 'grammar').map((r) => r.ref),
    });
    // 先把明天的題目準備好，明天打開就不用等
    ensureContent(addDays(today, 1)).catch(() => {});
  }

  function next() {
    setChoice('');
    setFeedback(null);
    window.scrollTo(0, 0);
    if (pos + 1 < queue.length) setPos(pos + 1);
    else void finish(results);
  }

  function check(ex: Exercise, value: string, retry: boolean) {
    const correct = checkAnswer(ex, value);
    setFeedback({ correct });
    if (correct) speakAnswer(ex);
    if (!retry && !results.has(ex.id)) {
      setResults(new Map(results).set(ex.id, { kind: ex.kind, ref: ex.ref, type: ex.type, correct }));
      // 答錯的題目排到最後再練一次（不影響分數）
      if (!correct) setQueue([...queue, { kind: 'exercise', exercise: { ...ex, id: `${ex.id}:retry` } }]);
    }
  }

  const exit = () => {
    if (summary || !content || window.confirm('確定要離開嗎？這一輪的進度不會保存。')) props.onExit();
  };

  if (error) {
    return (
      <div className="page">
        <div className="card">
          <p className="error">{error}</p>
          <div className="row">
            <Button
              onClick={() => {
                setError('');
                setAttempt((n) => n + 1);
              }}
            >
              再試一次
            </Button>
            <Button variant="secondary" onClick={props.onExit}>
              回首頁
            </Button>
          </div>
        </div>
      </div>
    );
  }
  if (summary) return <Done summary={summary} onExit={props.onExit} />;
  if (!content || !step) return <Loading message="AI 正在準備今天的題目…" />;

  const progress = Math.round((pos / total) * 100);
  const isRetry = step.kind === 'exercise' && step.exercise.id.endsWith(':retry');

  return (
    <div className="lesson">
      <div className="lesson-top">
        <button className="round-btn" onClick={exit} aria-label="離開">
          ✕
        </button>
        <div className="bar" aria-label={`進度 ${progress}%`}>
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="lesson-body">
        {step.kind === 'intro' ? (
          <Intro word={step.word} date={today} />
        ) : (
          <ExerciseView
            key={step.exercise.id}
            ex={step.exercise}
            retry={isRetry}
            choice={choice}
            locked={!!feedback}
            onChoice={setChoice}
            onSubmit={(v) => check(step.exercise, v, isRetry)}
          />
        )}
      </div>

      {step.kind === 'intro' ? (
        <div className="footer">
          <Button onClick={next}>記住了，來練習！</Button>
        </div>
      ) : feedback ? (
        <Feedback ex={step.exercise} correct={feedback.correct} date={today} onNext={next} />
      ) : (
        <div className="footer">
          <Button disabled={!choice.trim()} onClick={() => check(step.exercise, choice, isRetry)}>
            檢查
          </Button>
        </div>
      )}
    </div>
  );
}

function speakAnswer(ex: Exercise) {
  if (ex.word) speak(ex.word.word);
}

/** 例句裡把今日單字加粗。 */
function Highlight(props: { text: string; word: string }) {
  const m = findWordMatch(props.text, props.word);
  if (!m) return <>{props.text}</>;
  return (
    <>
      {props.text.slice(0, m.index)}
      <b>{m.form}</b>
      {props.text.slice(m.index + m.form.length)}
    </>
  );
}

function Intro(props: { word: Word; date: string }) {
  const w = props.word;
  useEffect(() => speak(w.word), [w.word]);
  return (
    <>
      <span className="tag">✨ 新單字</span>
      <div className="card">
        <div className="row" style={{ alignItems: 'center' }}>
          <div className="big-word" lang="en" style={{ flex: 1 }}>
            {w.word}
          </div>
          <SpeakButton text={w.word} />
        </div>
        <div className="chips" style={{ margin: '6px 0 12px' }}>
          <span className="chip">{w.pos}</span>
          <span className={`chip ${w.cefr === 'C1' ? 'c1' : 'b2'}`}>{w.cefr}</span>
        </div>
        <div className="zh-big">{w.meaning_zh}</div>
        <p className="muted" lang="en">
          {w.definition_en}
        </p>
        <div className="intro-ex">
          <p lang="en">
            <Highlight text={w.example} word={w.word} />
          </p>
          <p className="muted">{w.example_zh}</p>
        </div>
        <FlagButton date={props.date} kind="word" refId={w.word} snippet={`${w.word}: ${w.example}`} />
      </div>
    </>
  );
}

const TITLES: Record<Exercise['type'], string> = {
  cloze: '選出適合填入空格的字',
  zh2en: '這個中文是哪個英文字？',
  spell: '拼出空格裡的字',
  grammar: '選出正確的文法',
};

function Prompt(props: { text: string }) {
  const parts = props.text.split(BLANK);
  return (
    <div className="prompt" lang="en">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && <span className="blank">&nbsp;?&nbsp;</span>}
        </span>
      ))}
    </div>
  );
}

function ExerciseView(props: {
  ex: Exercise;
  retry: boolean;
  choice: string;
  locked: boolean;
  onChoice: (v: string) => void;
  onSubmit: (v: string) => void;
}) {
  const { ex } = props;
  const tag = props.retry ? '🔁 再練一次' : ex.kind === 'review' ? '🔄 複習' : ex.kind === 'grammar' ? '📐 文法' : '✏️ 練習';
  const tagClass = ex.kind === 'review' ? 'review' : ex.kind === 'grammar' ? 'grammar' : '';
  return (
    <>
      <span className={`tag ${tagClass}`}>{tag}</span>
      <h2 className="q-title">{TITLES[ex.type]}</h2>
      <div className="card">
        {ex.type === 'zh2en' ? (
          <>
            <div className="zh-big">{ex.prompt}</div>
            <p className="muted">{ex.hint}</p>
          </>
        ) : (
          <>
            <Prompt text={ex.prompt} />
            {ex.hint && <p className="muted">{ex.hint}</p>}
          </>
        )}
      </div>
      {ex.type === 'spell' ? (
        <input
          className="spell-input"
          lang="en"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="輸入英文"
          value={props.choice}
          disabled={props.locked}
          onChange={(e) => props.onChoice(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && props.choice.trim() && !props.locked) props.onSubmit(props.choice);
          }}
        />
      ) : (
        <div className="options">
          {ex.options!.map((o) => {
            let cls = '';
            if (props.locked) {
              if (o === ex.answer) cls = 'right';
              else if (o === props.choice) cls = 'wrong';
            } else if (o === props.choice) cls = 'sel';
            return (
              <button key={o} lang="en" className={`opt ${cls}`} disabled={props.locked} onClick={() => props.onChoice(o)}>
                {o}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function Feedback(props: { ex: Exercise; correct: boolean; date: string; onNext: () => void }) {
  const { ex, correct } = props;
  const praise = useMemo(() => ['太棒了！', '答對了！', '好厲害！', '完全正確！'][Math.floor(Math.random() * 4)], []);
  return (
    <div className={`footer slide-up ${correct ? 'right' : 'wrong'}`} role="status">
      <h3>{correct ? `🎉 ${praise}` : '😵 差一點！'}</h3>
      {!correct && (
        <p>
          正確答案：<b lang="en">{ex.answer}</b>
        </p>
      )}
      {ex.word && (
        <>
          <p>
            <b lang="en">{ex.word.word}</b>（{ex.word.pos}）{ex.word.meaning_zh}
          </p>
          <p className="muted">
            <span lang="en">{ex.word.example}</span>
            <br />
            {ex.word.example_zh}
          </p>
        </>
      )}
      {ex.grammar && (
        <>
          <p>{ex.grammar.explanation_zh}</p>
          <p className="muted" lang="en">
            {ex.grammar.explanation_en}
          </p>
        </>
      )}
      <FlagButton
        date={props.date}
        kind={ex.grammar ? 'grammar' : 'word'}
        refId={ex.ref}
        snippet={ex.grammar ? ex.grammar.question : `${ex.ref}: ${ex.prompt}`}
      />
      <Button variant={correct ? 'green' : 'coral'} onClick={props.onNext}>
        繼續
      </Button>
    </div>
  );
}

function Done(props: { summary: Summary; onExit: () => void }) {
  const s = props.summary;
  return (
    <div className="page">
      <div className="center" style={{ minHeight: 'auto', paddingTop: 30 }}>
        <div className="trophy">🏆</div>
        <h1 className="q-title" style={{ fontSize: '1.6rem' }}>
          今日冒險完成！
        </h1>
        <div className="reward-grid">
          <div className="reward xp">
            <div className="v">+{s.xp}</div>
            <div className="k">經驗值</div>
          </div>
          <div className="reward acc">
            <div className="v">{s.accuracy}%</div>
            <div className="k">答對率</div>
          </div>
          <div className="reward st">
            <div className="v">🔥{s.streak}</div>
            <div className="k">連續天數</div>
          </div>
        </div>
        {s.levelAfter > s.levelBefore && <div className="levelup">⬆️ 升級了！現在是 Lv.{s.levelAfter}</div>}
        {s.wrongWords.length > 0 && (
          <div className="card" style={{ width: '100%', textAlign: 'left' }}>
            <h2>排入複習的單字</h2>
            <p lang="en" style={{ fontWeight: 800 }}>
              {s.wrongWords.join(', ')}
            </p>
            <p className="muted">會在第 1、3、7 天出現在關卡開頭。</p>
          </div>
        )}
        <div style={{ width: '100%' }}>
          <Button variant="gold" onClick={props.onExit}>
            回到地圖
          </Button>
        </div>
      </div>
    </div>
  );
}
