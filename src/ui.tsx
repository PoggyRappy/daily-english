import { useState, type ReactNode } from 'react';
import { addFlag, type FlagKind } from './db';
import { Icon } from './icons';

export function Button(props: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'gold' | 'green' | 'coral';
  disabled?: boolean;
}) {
  const v = props.variant && props.variant !== 'primary' ? props.variant : '';
  return (
    <button className={`btn ${v}`} onClick={props.onClick} disabled={props.disabled}>
      {props.children}
    </button>
  );
}

export function Loading(props: { message: string }) {
  return (
    <div className="center">
      <div className="spinner" aria-hidden />
      <p className="muted">{props.message}</p>
    </div>
  );
}

/** 子頁面標題列：左邊返回鈕。 */
export function TopBar(props: { title: string; onBack: () => void }) {
  return (
    <div className="topbar">
      <button className="round-btn" onClick={props.onBack} aria-label="回首頁">
        ←
      </button>
      <h1>{props.title}</h1>
    </div>
  );
}

/** 「回報問題」按鈕：寫入 flags。 */
export function FlagButton(props: { date: string; kind: FlagKind; refId: string; snippet: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="flag"
      disabled={done}
      onClick={async () => {
        await addFlag(props.date, props.kind, props.refId, props.snippet);
        setDone(true);
      }}
    >
      {done ? '已回報 ✓' : <><Icon name="flag" size={15} /> 內容有問題</>}
    </button>
  );
}

/** 用瀏覽器內建的語音念出英文。 */
export function speak(text: string): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
}

/** 依序念出幾段英文（例如單字再念例句），中間稍微停一下。 */
export function speakAll(texts: string[]): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  texts.filter((t) => t.trim()).forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = i === 0 ? 0.85 : 0.9;
    window.speechSynthesis.speak(u);
  });
}

export function SpeakButton(props: { text: string }) {
  if (typeof window !== 'undefined' && !('speechSynthesis' in window)) return null;
  return (
    <button className="speak" onClick={() => speak(props.text)} aria-label="發音">
      <Icon name="speaker" size={22} />
    </button>
  );
}
