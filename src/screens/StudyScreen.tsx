// 每日學習流程：複習 → 新單字卡 → 短文 → 5 題作答 → 批改結果。
import { useEffect, useState } from 'react';
import { createCaller } from '../ai/providers';
import { generateDaily, gradeAnswers } from '../daily';
import { todayKey } from '../dates';
import {
  allSessions,
  completeSession,
  dueWords,
  getApiKey,
  getSession,
  learnedWordList,
  loadSettings,
  recordReview,
  saveContent,
  saveNewWords,
  scheduleReview,
  type StoredWord,
} from '../db';
import type { Answers, Choice, DailyContent, GradeResult, Word } from '../schema';
import { weakPoints } from '../stats';
import { Button, FlagButton, Header, Loading } from '../ui';
import { containsWord } from '../validate';

type Phase = 'loading' | 'review' | 'words' | 'article' | 'quiz' | 'result' | 'error';
const LETTERS: Choice[] = ['A', 'B', 'C', 'D'];

export function StudyScreen(props: { onExit: () => void }) {
  const today = todayKey();
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [content, setContent] = useState<DailyContent | null>(null);
  const [due, setDue] = useState<StoredWord[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [unfamiliar, setUnfamiliar] = useState<Set<string>>(new Set());
  const [answers, setAnswers] = useState<Answers>({});
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [attempt, setAttempt] = useState(0); // 按「再試一次」時加 1，重新準備

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const existing = await getSession(today);
        if (existing?.completed && existing.content && existing.grade) {
          if (cancelled) return;
          setContent(existing.content);
          setAnswers(existing.answers ?? {});
          setGrade(existing.grade);
          setPhase('result');
          return;
        }
        let c = existing?.content ?? null;
        if (!c) {
          const [learned, sessions, settings] = await Promise.all([learnedWordList(), allSessions(), loadSettings()]);
          const key = await getApiKey(settings.provider);
          c = await generateDaily(createCaller(settings.provider, key), {
            learnedWords: learned,
            weakPoints: weakPoints(sessions, today),
            settings,
          });
          await saveContent(today, c);
          await saveNewWords(c.words, today);
        }
        const d = await dueWords(today);
        if (cancelled) return;
        setContent(c);
        setDue(d);
        setIndex(0);
        setFlipped(false);
        setPhase(d.length > 0 ? 'review' : 'words');
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today, attempt]);

  function retry() {
    setError('');
    setPhase('loading');
    setAttempt((n) => n + 1);
  }

  async function submit() {
    if (!content) return;
    try {
      const { grade: g, score } = gradeAnswers(content, answers); // 在本機批改，不呼叫 AI
      for (const w of g.review_words) await scheduleReview(w, today);
      await completeSession(today, answers, g, score);
      setGrade(g);
      setPhase('result');
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const goto = (p: Phase) => {
    setPhase(p);
    window.scrollTo(0, 0);
  };

  if (phase === 'loading') return <Loading message="AI 正在準備今天的內容…（約需 1 分鐘）" />;
  if (phase === 'error' || !content) {
    return (
      <>
        <Header title="今日學習" onBack={props.onExit} />
        <section className="content">
          <p className="error">{error || '發生錯誤'}</p>
          <Button onClick={retry}>再試一次</Button>
          <Button variant="secondary" onClick={props.onExit}>
            回首頁
          </Button>
        </section>
      </>
    );
  }

  // ---------- 複習 ----------
  if (phase === 'review') {
    const item = due[index];
    const next = async (remembered: boolean) => {
      await recordReview(item.key, remembered, today);
      setFlipped(false);
      if (index + 1 < due.length) setIndex(index + 1);
      else {
        setIndex(0);
        goto('words');
      }
    };
    return (
      <>
        <Header title={`複習 ${index + 1} / ${due.length}`} onBack={props.onExit} />
        <section className="content">
          <WordCard word={item.word} flipped={flipped} onFlip={() => setFlipped(!flipped)} />
          <div className="row">
            <Button onClick={() => next(true)}>記得</Button>
            <Button variant="secondary" onClick={() => next(false)}>
              不熟
            </Button>
          </div>
        </section>
      </>
    );
  }

  // ---------- 新單字 ----------
  if (phase === 'words') {
    const w = content.words[index];
    const marked = unfamiliar.has(w.word);
    return (
      <>
        <Header title={`今日單字 ${index + 1} / ${content.words.length}`} onBack={props.onExit} />
        <section className="content">
          <WordCard word={w} flipped={flipped} onFlip={() => setFlipped(!flipped)} />
          <FlagButton date={today} kind="word" refId={w.word} snippet={`${w.word}: ${w.example}`} />
          <Button
            variant="secondary"
            disabled={marked}
            onClick={async () => {
              await scheduleReview(w.word, today);
              setUnfamiliar(new Set(unfamiliar).add(w.word));
            }}
          >
            {marked ? '已排入複習 ✓' : '不熟，排入複習'}
          </Button>
          <div className="row">
            <Button
              variant="secondary"
              disabled={index === 0}
              onClick={() => {
                setIndex(index - 1);
                setFlipped(false);
              }}
            >
              上一個
            </Button>
            <Button
              onClick={() => {
                setFlipped(false);
                if (index + 1 < content.words.length) setIndex(index + 1);
                else goto('article');
              }}
            >
              {index + 1 < content.words.length ? '下一個' : '讀短文'}
            </Button>
          </div>
        </section>
      </>
    );
  }

  // ---------- 短文 ----------
  if (phase === 'article') {
    return (
      <>
        <Header title="短文" onBack={props.onExit} />
        <section className="content">
          <div className="card">
            <h2 lang="en">{content.article.title}</h2>
            <HighlightedText text={content.article.text} words={content.words.map((w) => w.word)} />
            <FlagButton date={today} kind="article" refId="article" snippet={content.article.title} />
          </div>
          <p className="muted">{content.article.word_count} 字・粗體為今日單字</p>
          <div className="row">
            <Button variant="secondary" onClick={() => goto('words')}>
              回單字卡
            </Button>
            <Button onClick={() => goto('quiz')}>開始作答</Button>
          </div>
        </section>
      </>
    );
  }

  // ---------- 作答 ----------
  if (phase === 'quiz') {
    const allAnswered = content.questions.every((q) => answers[q.id]);
    return (
      <>
        <Header title="練習題" onBack={props.onExit} />
        <section className="content">
          {content.questions.map((q, i) => (
            <div key={q.id} className="card">
              <p className="muted">
                {i + 1}. {q.type === 'grammar' ? '文法' : '閱讀'}
              </p>
              <p lang="en">{q.question}</p>
              {q.options.map((opt, oi) => {
                const letter = LETTERS[oi];
                return (
                  <button
                    key={letter}
                    lang="en"
                    className={`option ${answers[q.id] === letter ? 'selected' : ''}`}
                    onClick={() => setAnswers({ ...answers, [q.id]: letter })}
                  >
                    {opt}
                  </button>
                );
              })}
              <FlagButton date={today} kind="question" refId={q.id} snippet={q.question} />
            </div>
          ))}
          {error && <p className="error">{error}</p>}
          <div className="row">
            <Button variant="secondary" onClick={() => goto('article')}>
              回短文
            </Button>
            <Button disabled={!allAnswered} onClick={submit}>
              送出
            </Button>
          </div>
        </section>
      </>
    );
  }

  // ---------- 結果 ----------
  const correctCount = grade?.results.filter((r) => r.correct).length ?? 0;
  return (
    <>
      <Header title={`答對 ${correctCount} / ${content.questions.length}`} onBack={props.onExit} />
      <section className="content">
        {content.questions.map((q, i) => {
          const r = grade?.results.find((x) => x.id === q.id);
          return (
            <div key={q.id} className="card">
              <h2 className={r?.correct ? 'good' : 'bad'}>
                {i + 1}. {r?.correct ? '正確' : '錯誤'}
              </h2>
              <p lang="en">{q.question}</p>
              <p className="muted">
                你的答案：{answers[q.id] ?? '—'}　正確答案：{q.answer}
              </p>
              <p lang="en">{r?.feedback_en}</p>
              {r?.feedback_zh && <p className="muted">{r.feedback_zh}</p>}
              <FlagButton date={today} kind="question" refId={q.id} snippet={`${q.question} / ${r?.feedback_en ?? ''}`} />
            </div>
          );
        })}
        {grade && grade.review_words.length > 0 && (
          <div className="card">
            <h2>排入複習的單字</h2>
            <p lang="en">{grade.review_words.join(', ')}</p>
            <p className="muted">會在第 1、3、7 天出現在每日學習的開頭。</p>
          </div>
        )}
        <Button onClick={props.onExit}>回首頁</Button>
      </section>
    </>
  );
}

function WordCard(props: { word: Word; flipped: boolean; onFlip: () => void }) {
  const w = props.word;
  return (
    <button className="card wordcard" onClick={props.onFlip}>
      {!props.flipped ? (
        <div className="front">
          <div className="big" lang="en">
            {w.word}
          </div>
          <div className="muted">
            {w.pos}・{w.cefr}
          </div>
          <div className="muted hint">點一下翻面</div>
        </div>
      ) : (
        <div className="back-side">
          <h2 lang="en">
            {w.word} <span className="muted">{w.pos}</span>
          </h2>
          <p lang="en">{w.definition_en}</p>
          <p>{w.meaning_zh}</p>
          <p lang="en" className="example">
            {w.example}
          </p>
        </div>
      )}
    </button>
  );
}

function HighlightedText(props: { text: string; words: string[] }) {
  const parts = props.text.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/);
  return (
    <p lang="en" className="article">
      {parts.map((p, i) => (props.words.some((w) => !w.includes(' ') && containsWord(p, w)) ? <strong key={i}>{p}</strong> : p))}
    </p>
  );
}
