// 關卡：一次一題，答完馬上看對錯和中文解釋；答錯的題目會在最後改成拼字再練一次。
// 一天可以玩很多關，每完成一關都有經驗值。
import { useEffect, useMemo, useRef, useState } from 'react';
import { todayKey } from '../dates';
import {
  allSessions,
  loadSettings,
  saveSettings,
} from '../db';
import {
  completionBonus,
  DIFFICULTY_NAMES,
  levelInfo,
  nextDifficulty,
  rewardsBetween,
  streak,
  typoAllowance,
  xpForLesson,
  type Reward,
} from '../game';
import { Icon, THEME_ICON } from '../icons';
import { MyMascot, refreshPlayer, usePlayer } from '../player';
import {
  BLANK,
  checkAnswer,
  judgeSpelling,
  isTyped,
  hintState,
  isPractice,
  recallExercise,
  recallLimit,
  maxHints,
  retryExercise,
  sentenceWithAnswer,
  type Exercise,
  type HintState,
} from '../lesson';
import { fx, setFxPrefs } from '../fx';
import { fillBuffer } from '../prepare';
import { finishRound, nextRound } from '../round';
import type { ItemResult } from '../schema';
import { accuracy } from '../stats';
import { Button, FlagButton, Loading, speak, speakAll } from '../ui';

interface Summary {
  lessonNo: number;
  todayCount: number;
  xp: number;
  accuracy: number;
  streak: number;
  levelBefore: number;
  levelAfter: number;
  wrongWords: string[];
  difficulty: { from: number; to: number } | null; // 自動調整難度時才有
  bonus: number; // Lv15 加成的完成加碼
  rewards: Reward[]; // 這次升級解鎖的獎勵
}

export function LessonScreen(props: { onExit: () => void; onAgain: () => void }) {
  const today = todayKey();
  const [round, setRound] = useState<Exercise[] | null>(null); // 這一輪原本的題目（不含答錯重練）
  const [queue, setQueue] = useState<Exercise[]>([]);
  const [pos, setPos] = useState(0);
  const [results, setResults] = useState<Map<string, ItemResult>>(new Map());
  const [choice, setChoice] = useState('');
  const [feedback, setFeedback] = useState<{ correct: boolean; note?: string } | null>(null);
  const [tryNote, setTryNote] = useState<{ text: string; n: number } | null>(null); // 拼字題：近似字或拼錯一個字母的提醒
  const [typoCount, setTypoCount] = useState(0); // 這一題用了幾次「差一個字母」提醒
  const player = usePlayer();
  const [hints, setHints] = useState(0); // 這一題按了幾次提示
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [attempt, setAttempt] = useState(0);
  const autoSpeak = useRef(true); // 答完題自動朗讀（設定可關）

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await loadSettings();
        setFxPrefs(settings);
        autoSpeak.current = settings.autoSpeak;
        // 一輪的題數照設定；上一輪沒出到的題目會先出
        const exercises = await nextRound(settings.roundSize, today);
        if (cancelled) return;
        setRound(exercises);
        setQueue(exercises);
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
  // 打字題：手機鍵盤跳出時，底下的提示、檢查按鈕跟著移到鍵盤上方
  const keyboard = useKeyboardInset(!!step && isTyped(step) && !feedback);

  async function finish(final: Map<string, ItemResult>) {
    const list = [...final.values()];
    const before = (await allSessions()).filter((s) => s.completed);
    const xpBefore = before.reduce((a, s) => a + s.xp, 0);
    const bonus = completionBonus(levelInfo(xpBefore).level);
    const xp = xpForLesson(list) + bonus;
    const roundNo = await finishRound(round!, final, xp, today);
    // 自動調整難度：要在準備下一關之前存好，下一關才會套用
    const settings = await loadSettings();
    let difficulty: Summary['difficulty'] = null;
    if (settings.autoDifficulty) {
      const to = nextDifficulty(settings.difficulty, accuracy(list));
      if (to !== settings.difficulty) await saveSettings({ ...settings, difficulty: to });
      difficulty = { from: settings.difficulty, to };
    }
    const done = new Set([...before.map((s) => s.date), ...player.freezes, today]);
    const levelBefore = levelInfo(xpBefore).level;
    const levelAfter = levelInfo(xpBefore + xp).level;
    setSummary({
      lessonNo: roundNo,
      todayCount: before.filter((s) => s.date === today).length + 1,
      xp,
      accuracy: accuracy(list) ?? 0,
      streak: streak(done, today),
      levelBefore,
      levelAfter,
      wrongWords: list.filter((r) => !r.correct && r.kind !== 'grammar').map((r) => r.ref),
      difficulty,
      bonus,
      rewards: rewardsBetween(levelBefore, levelAfter),
    });
    void refreshPlayer();
    fx('done');
    // 玩完一套就在背景補題，手上保持 3 套
    fillBuffer().catch(() => {});
  }

  function next() {
    setChoice('');
    setFeedback(null);
    setTryNote(null);
    setTypoCount(0);
    setHints(0);
    window.scrollTo(0, 0);
    if (pos + 1 < queue.length) setPos(pos + 1);
    else void finish(results);
  }

  function check(ex: Exercise, value: string, retry: boolean) {
    let correct: boolean;
    let note: string | undefined;
    if (isTyped(ex)) {
      const r = judgeSpelling(ex, value, typoCount >= typoAllowance(player.level));
      if (r.verdict === 'near' || r.verdict === 'typo') {
        // 不算錯：說明為什麼不適合，讓使用者再想一次
        if (r.verdict === 'typo') setTypoCount((n) => n + 1);
        setTryNote({ text: r.note, n: (tryNote?.n ?? 0) + 1 });
        fx('hint');
        return;
      }
      correct = r.verdict !== 'wrong';
      note = r.verdict === 'wrong' ? undefined : r.note;
    } else correct = checkAnswer(ex, value);
    setTryNote(null);
    setFeedback({ correct, note });
    fx(correct ? 'right' : 'wrong');
    if (autoSpeak.current) speakAnswer(ex);
    if (!retry && !results.has(ex.id)) {
      setResults(new Map(results).set(ex.id, { kind: ex.kind, ref: ex.ref, type: ex.type, correct, hinted: hints > 0 }));
      // 答錯的題目排到最後再練一次（不影響分數）
      if (!correct) setQueue([...queue, retryExercise(ex)]);
      // 答對的新字：隔幾題換一種題型再考一次（不影響分數），一輪最多約三成的字
      else if (ex.kind === 'new' && queue.filter((q) => q.id.endsWith(':again')).length < recallLimit(round?.length ?? 10)) {
        const again = recallExercise(ex);
        if (again) {
          const at = Math.min(queue.length, pos + 4);
          setQueue([...queue.slice(0, at), again, ...queue.slice(at)]);
        }
      }
    }
  }

  function takeHint(ex: Exercise) {
    const level = Math.min(hints + 1, maxHints(ex));
    setHints(level);
    fx('hint');
    const h = hintState(ex, level);
    if (h.spellPrefix !== null) setChoice(h.spellPrefix);
    else if (h.hidden.includes(choice)) setChoice('');
  }

  const exit = () => {
    if (summary || !round || window.confirm('確定要離開嗎？這一輪的題目會留到下次再練。')) props.onExit();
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
  if (summary) return <Done summary={summary} onExit={props.onExit} onAgain={props.onAgain} />;
  if (!round || !step) return <Loading message="AI 正在準備新的題目…" />;

  const progress = Math.round((pos / total) * 100);
  const isRetry = isPractice(step);

  return (
    <div
      className={`lesson ${keyboard > 0 ? 'kb-open' : ''}`}
      style={keyboard > 0 ? ({ ['--kb' as string]: `${keyboard}px` } as React.CSSProperties) : undefined}
    >
      <div className="lesson-top">
        <button className="round-btn" onClick={exit} aria-label="離開">
          ✕
        </button>
        <div className="bar" aria-label={`進度 ${progress}%`}>
          <i style={{ width: `${progress}%` }} />
        </div>
        <span className="left-count" aria-live="polite">
          剩 <b>{total - pos}</b> 題
        </span>
      </div>

      <div className="lesson-body">
        <ExerciseView
          key={step.id}
          ex={step}
          retry={isRetry}
          choice={choice}
          locked={!!feedback}
          hint={hintState(step, hints)}
          hintCount={hints}
          tryNote={feedback ? null : tryNote}
          onChoice={setChoice}
          onSubmit={(v) => check(step, v, isRetry)}
        />
      </div>

      {feedback ? (
        <Feedback ex={step} correct={feedback.correct} note={feedback.note} date={today} onNext={next} />
      ) : (
        <div className="footer footer-row">
          <button
            key={`hint-${hints}`}
            className={`btn secondary hint-btn ${hints > 0 ? 'used' : ''}`}
            disabled={hints >= maxHints(step)}
            onClick={() => takeHint(step)}
            aria-label="提示"
          >
            <Icon name="bulb" size={20} /> 提示{hints > 0 ? ` ${hints}/${maxHints(step)}` : ''}
            {hints > 0 && <Sparkles />}
          </button>
          <Button disabled={!choice.trim()} onClick={() => check(step, choice, isRetry)}>
            檢查
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * 手機鍵盤蓋住畫面底部的高度（px）。固定在底部的按鈕是貼著版面底部，鍵盤跳出時會被遮住，
 * 用 visualViewport 算出鍵盤高度，把按鈕往上移。沒有鍵盤（或 enabled 為 false）時是 0。
 */
function useKeyboardInset(enabled: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!enabled || !vv) {
      setInset(0);
      return;
    }
    const update = () => {
      const h = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const open = h > 80; // 幾十 px 多半是網址列伸縮，不是鍵盤
      setInset(open ? h : 0);
      const el = document.activeElement;
      if (open && el instanceof HTMLInputElement) el.scrollIntoView({ block: 'center' });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [enabled]);
  return inset;
}

/** 按提示時從按鈕噴出的小星星。 */
function Sparkles() {
  return (
    <span className="sparkles" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ ['--a' as string]: `${i * 36}deg`, ['--d' as string]: `${(i % 3) * 40}ms` }}>
          <Icon name={i % 2 ? 'sparkle' : 'star'} size={14} />
        </i>
      ))}
    </span>
  );
}

/** 答完題念出來：單字題先念單字再念完整例句，文法題念填好答案的句子（片語題念原句）。 */
function speakAnswer(ex: Exercise) {
  if (ex.word) speakAll([ex.word.word, sentenceWithAnswer(ex)]);
  else if (ex.grammar) speakAll([sentenceWithAnswer(ex)]);
}

const TITLES: Record<Exercise['type'], string> = {
  cloze: '選出適合填入空格的字',
  zh2en: '這個中文是哪個英文字？',
  spell: '拼出空格裡的字',
  grammar: '選出正確的文法',
  error: '找出句子裡錯誤的部分',
  errsent: '哪一句有文法錯誤？',
  rightsent: '哪一句的文法完全正確？',
  errfix: '把標出來的錯誤改正',
  verb: '寫出括號裡動詞的正確形式',
  idiom: '這個片語在句子裡是什麼意思？',
};

const MARKS = ['①', '②', '③', '④'];

/** 找錯誤題：在句子裡依序標出 4 個選項的位置。 */
function ErrorSentence(props: { text: string; parts: string[]; locked: boolean; answer: string; choice: string }) {
  const nodes: import('react').ReactNode[] = [];
  let from = 0;
  props.parts.forEach((p, i) => {
    const at = props.text.indexOf(p, from);
    if (at < 0) return;
    nodes.push(props.text.slice(from, at));
    let cls = 'seg';
    if (props.locked && p === props.answer) cls += ' bad';
    else if (!props.locked && p === props.choice) cls += ' sel';
    nodes.push(
      <span key={i} className={cls}>
        <sup>{MARKS[i]}</sup>
        {p}
      </span>,
    );
    from = at + p.length;
  });
  nodes.push(props.text.slice(from));
  return (
    <div className="prompt" lang="en">
      {nodes}
    </div>
  );
}

/** 改正錯誤題：把 [ ] 標出的錯誤部分畫上記號。 */
function FixSentence(props: { text: string }) {
  const m = props.text.match(/\[([^\]]+)\]/);
  if (!m || m.index === undefined) return <div className="prompt" lang="en">{props.text}</div>;
  return (
    <div className="prompt" lang="en">
      {props.text.slice(0, m.index)}
      <span className="seg bad">{m[1]}</span>
      {props.text.slice(m.index + m[0].length)}
    </div>
  );
}

/** 片語題：把句子裡的片語標出來。 */
function IdiomSentence(props: { text: string; idiom: string }) {
  const at = props.text.toLowerCase().indexOf(props.idiom.toLowerCase());
  if (at < 0) return <div className="prompt" lang="en">{props.text}</div>;
  return (
    <div className="prompt" lang="en">
      {props.text.slice(0, at)}
      <mark className="idiom">{props.text.slice(at, at + props.idiom.length)}</mark>
      {props.text.slice(at + props.idiom.length)}
    </div>
  );
}

function Prompt(props: { text: string; firstLetter?: string | null }) {
  const parts = props.text.split(BLANK);
  const fill = props.firstLetter ? `${props.firstLetter}…` : '?';
  return (
    <div className="prompt" lang="en">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && <span className="blank">&nbsp;{fill}&nbsp;</span>}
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
  hint: HintState;
  hintCount: number;
  tryNote: { text: string; n: number } | null;
  onChoice: (v: string) => void;
  onSubmit: (v: string) => void;
}) {
  const { ex } = props;
  const [tagIcon, tagText] = ex.id.endsWith(':again')
    ? ['sparkle', '再記一次']
    : props.retry
      ? ['retry', '再練一次']
    : ex.kind === 'review'
      ? ['cycle', '複習']
      : ex.type === 'idiom'
        ? ['bubble', '片語']
        : ex.kind === 'grammar'
          ? ['ruler', '文法']
          : ['sparkle', '新單字'];
  const tagClass = ex.kind === 'review' ? 'review' : ex.kind === 'grammar' ? 'grammar' : '';
  return (
    <>
      <div className="tag-row">
        <span className={`tag ${tagClass}`}>
          <Icon name={tagIcon} size={16} /> {tagText}
        </span>
        {ex.theme && (
          <span className="tag theme">
            {ex.themeId && THEME_ICON[ex.themeId] ? (
              <>
                <Icon name={THEME_ICON[ex.themeId]} size={16} /> {ex.themeZh}
              </>
            ) : (
              ex.theme
            )}
          </span>
        )}
      </div>
      <h2 className="q-title">{TITLES[ex.type]}</h2>
      <div className="card">
        {ex.type === 'zh2en' ? (
          <>
            <div className="zh-big">{ex.prompt}</div>
            <p className="muted">{ex.hint}</p>
          </>
        ) : ex.type === 'error' ? (
          <ErrorSentence text={ex.prompt} parts={ex.options!} locked={props.locked} answer={ex.answer} choice={props.choice} />
        ) : ex.type === 'errsent' || ex.type === 'rightsent' ? (
          <p className="muted sent-note">
            {ex.type === 'errsent' ? '四句裡只有一句有錯，其他三句都正確。' : '四句裡只有一句正確，其他三句各有一個錯誤。'}
          </p>
        ) : ex.type === 'errfix' ? (
          <FixSentence text={ex.prompt} />
        ) : ex.type === 'idiom' ? (
          <IdiomSentence text={ex.prompt} idiom={ex.idiom ?? ''} />
        ) : (
          <>
            <Prompt text={ex.prompt} firstLetter={props.hint.firstLetter} />
            {ex.hint && <p className="muted">{ex.hint}</p>}
          </>
        )}
        {props.hint.text && !props.locked && (
          <p key={props.hintCount} className="hint-text">
            <Icon name="bulb" size={18} /> {props.hint.text}
          </p>
        )}
        {props.tryNote && (
          <p key={`t${props.tryNote.n}`} className="try-note" role="status">
            <MyMascot size={30} /> <span>{props.tryNote.text}</span>
          </p>
        )}
      </div>
      {isTyped(ex) ? (
        <input
          className="spell-input"
          lang="en"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder={ex.type === 'errfix' ? '輸入改正後的寫法' : '輸入英文'}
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
            const gone = !props.locked && props.hint.hidden.includes(o);
            return (
              <button
                key={o}
                lang={ex.type === 'idiom' ? 'zh-Hant' : 'en'}
                className={`opt ${cls} ${gone ? 'gone' : ''} ${ex.type === 'errsent' || ex.type === 'rightsent' ? 'sentence-opt' : ''}`}
                disabled={props.locked || gone}
                onClick={() => props.onChoice(o)}
              >
                {ex.type === 'error' && <b className="mark">{MARKS[ex.options!.indexOf(o)]}</b>}
                {o}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function Feedback(props: { ex: Exercise; correct: boolean; note?: string; date: string; onNext: () => void }) {
  const { ex, correct } = props;
  const praise = useMemo(() => ['太棒了！', '答對了！', '好厲害！', '完全正確！'][Math.floor(Math.random() * 4)], []);
  return (
    <div className={`footer slide-up ${correct ? 'right' : 'wrong'}`} role="status">
      <div className="fb-head">
        <h3 className="fb-title">
          <MyMascot size={38} mood={correct ? 'cheer' : 'sad'} />
          {correct ? praise : '差一點！'}
        </h3>
        <div className="replay">
          {ex.word && (
            <button className="speak" onClick={() => speak(ex.word!.word)} aria-label="再聽一次單字">
              <Icon name="speaker" size={22} />
            </button>
          )}
          <button className="speak wide" onClick={() => speak(sentenceWithAnswer(ex))} aria-label="再聽一次句子">
            <Icon name="speaker" size={20} /> 句子
          </button>
        </div>
      </div>
      {props.note && <p className="fb-note">{props.note}</p>}
      {ex.type === 'error' && ex.correction && (
        <p>
          錯在 <b lang="en">{ex.answer}</b>，應改成 <b lang="en">{ex.correction}</b>
        </p>
      )}
      {ex.type === 'errfix' && (
        <p>
          <b lang="en">{ex.wrong}</b> 應改成 <b lang="en">{ex.answer}</b>
        </p>
      )}
      {ex.type === 'errsent' && ex.correction && (
        <p>
          {correct ? '這句' : '錯的是這句'}應改成：<b lang="en">{ex.correction}</b>
        </p>
      )}
      {!correct && ex.type !== 'error' && ex.type !== 'errfix' && ex.type !== 'errsent' && (
        <p>
          正確答案：<b lang="en">{ex.answer}</b>
        </p>
      )}
      {ex.word && (
        <>
          <p>
            {ex.word.emoji && <span className="word-emoji">{ex.word.emoji}</span>}
            <b lang="en">{ex.word.word}</b>（{ex.word.pos}）{ex.word.meaning_zh}
          </p>
          {ex.word.memory_zh && (
            <p className="memory-tip">
              <Icon name="bulb" size={16} /> 記法：{ex.word.memory_zh}
            </p>
          )}
          <p className="muted">
            <span lang="en">{ex.sentence ?? ex.word.example}</span>
            <br />
            {ex.sentenceZh ?? ex.word.example_zh}
          </p>
          {ex.type === 'spell' && (ex.alts?.length ?? 0) > 0 && (
            <p className="muted">
              也可以用：<span lang="en">{ex.alts!.join('、')}</span>
            </p>
          )}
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

function Done(props: { summary: Summary; onExit: () => void; onAgain: () => void }) {
  const s = props.summary;
  return (
    <div className="page">
      <div className="center" style={{ minHeight: 'auto', paddingTop: 30 }}>
        <div className="trophy">
          <Icon name="trophy" size={76} />
        </div>
        <h1 className="q-title" style={{ fontSize: '1.6rem' }}>
          今日第 {s.todayCount} 輪完成！
        </h1>
        <p className="muted" style={{ margin: 0 }}>每天都可以無限挑戰，每一輪都有經驗值</p>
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
            <div className="v">
              <Icon name="flame" size={22} />
              {s.streak}
            </div>
            <div className="k">連續天數</div>
          </div>
        </div>
        {s.bonus > 0 && <p className="muted small" style={{ margin: 0 }}>含 Lv.15「完成加碼」+{s.bonus} XP</p>}
        {s.levelAfter > s.levelBefore && (
          <div className="levelup">
            <div className="lu-head">
              <MyMascot size={56} mood="cheer" />
              <span>
                <Icon name="levelup" size={20} /> 升級了！現在是 Lv.{s.levelAfter}
              </span>
            </div>
            {s.rewards.length > 0 && (
              <ul className="lu-rewards">
                {s.rewards.map((r) => (
                  <li key={`${r.kind}${r.id}`}>
                    <Icon name={{ evolve: 'sparkle', color: 'palette', accessory: 'gift', perk: 'shield' }[r.kind]} size={18} />
                    <b>{r.name}</b> {r.desc}
                  </li>
                ))}
              </ul>
            )}
            {s.rewards.some((r) => r.kind === 'color' || r.kind === 'accessory') && (
              <p className="small" style={{ margin: '4px 0 0' }}>點首頁左上角的頭像就能換裝</p>
            )}
          </div>
        )}
        {s.difficulty && (
          <div className={`difficulty-note ${s.difficulty.to > s.difficulty.from ? 'up' : s.difficulty.to < s.difficulty.from ? 'down' : ''}`}>
            {s.difficulty.to > s.difficulty.from
              ? <><Icon name="trendUp" size={18} /> 表現很好！下一輪難度提升到 {s.difficulty.to}（{DIFFICULTY_NAMES[s.difficulty.to - 1]}）</>
              : s.difficulty.to < s.difficulty.from
                ? <><Icon name="trendDown" size={18} /> 下一輪難度調整為 {s.difficulty.to}（{DIFFICULTY_NAMES[s.difficulty.to - 1]}），先打穩基礎</>
                : <><Icon name="target" size={18} /> 下一輪維持難度 {s.difficulty.to}（{DIFFICULTY_NAMES[s.difficulty.to - 1]}）</>}
          </div>
        )}
        {s.wrongWords.length > 0 && (
          <div className="card" style={{ width: '100%', textAlign: 'left' }}>
            <h2>排入複習的單字</h2>
            <p lang="en" style={{ fontWeight: 800 }}>
              {s.wrongWords.join(', ')}
            </p>
            <p className="muted">會在第 1、3、7 天穿插在關卡裡複習。</p>
          </div>
        )}
        <div style={{ width: '100%', display: 'grid', gap: 10 }}>
          <Button variant="gold" onClick={props.onExit}>
            回到地圖
          </Button>
          <Button variant="secondary" onClick={props.onAgain}>
            <Icon name="retry" size={20} /> 再挑戰一輪
          </Button>
        </div>
      </div>
    </div>
  );
}
