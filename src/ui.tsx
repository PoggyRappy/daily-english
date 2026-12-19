import { useState, type ReactNode } from 'react';
import { addFlag, type FlagKind } from './db';

export function Button(props: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  return (
    <button className={`btn ${props.variant ?? 'primary'}`} onClick={props.onClick} disabled={props.disabled}>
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

/** 「標記有問題」按鈕：寫入 flags。 */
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
      {done ? '已標記 ✓' : '⚑ 標記有問題'}
    </button>
  );
}

export function Header(props: { title: string; onBack?: () => void }) {
  return (
    <header className="header">
      {props.onBack && (
        <button className="back" onClick={props.onBack} aria-label="回首頁">
          ‹
        </button>
      )}
      <h1>{props.title}</h1>
    </header>
  );
}
