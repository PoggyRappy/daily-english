import { useEffect, useState } from 'react';
import type { InstallPromptEvent, Screen } from '../App';
import { PROVIDERS } from '../ai/providers';
import { todayKey } from '../dates';
import { dueWords, getApiKey, getSession, loadSettings, type AppSettings } from '../db';
import { shouldRemindNow } from '../reminder';
import { Button, Header } from '../ui';

interface Status {
  completed: boolean;
  started: boolean;
  score: number | null;
  due: number;
  hasKey: boolean;
  settings: AppSettings;
}

export function HomeScreen(props: {
  onNavigate: (s: Screen) => void;
  installEvent: InstallPromptEvent | null;
  onInstalled: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    (async () => {
      const today = todayKey();
      const settings = await loadSettings();
      const [session, due, key] = await Promise.all([getSession(today), dueWords(today), getApiKey(settings.provider)]);
      setStatus({
        completed: !!session?.completed,
        started: !!session?.content,
        score: session?.score ?? null,
        due: due.length,
        hasKey: !!key,
        settings,
      });
    })();
  }, []);

  if (!status) return null;
  const remind = shouldRemindNow(new Date(), status.settings.reminderTime, status.completed);

  return (
    <>
      <Header title="每日英文" />
      <section className="content">
        {remind && (
          <div className="banner warn">⏰ 已經過了 {status.settings.reminderTime}，今天還沒學喔！花 15 分鐘完成吧。</div>
        )}
        {!status.hasKey && (
          <div className="banner warn">
            還沒設定 {PROVIDERS[status.settings.provider].label} 的 API 金鑰，請先到「設定」輸入。
          </div>
        )}
        <div className="card">
          <p className="muted">{todayKey()}</p>
          {status.completed ? (
            <h2>今天已完成 ✓　答對 {status.score} / 5</h2>
          ) : (
            <h2>{status.started ? '今天的內容已準備好，繼續學習吧' : '今天還沒開始'}</h2>
          )}
          {status.due > 0 && <p>有 {status.due} 個單字要複習，會排在今天學習的開頭。</p>}
        </div>
        <Button onClick={() => props.onNavigate('study')} disabled={!status.hasKey && !status.started}>
          {status.completed ? '查看今天的結果' : '開始今日學習'}
        </Button>
        <Button variant="secondary" onClick={() => props.onNavigate('weekly')}>
          週報與難度設定
        </Button>
        <Button variant="secondary" onClick={() => props.onNavigate('settings')}>
          設定（AI 服務、金鑰、提醒）
        </Button>
        {props.installEvent && (
          <Button
            variant="secondary"
            onClick={async () => {
              await props.installEvent!.prompt();
              props.onInstalled();
            }}
          >
            📲 安裝到主畫面
          </Button>
        )}
      </section>
    </>
  );
}
