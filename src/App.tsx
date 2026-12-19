import { useEffect, useState } from 'react';
import { HomeScreen } from './screens/HomeScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StudyScreen } from './screens/StudyScreen';
import { WeeklyScreen } from './screens/WeeklyScreen';

export type Screen = 'home' | 'study' | 'weekly' | 'settings';

/** Android Chrome 的「安裝 App」事件（標準型別裡沒有）。 */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  // 手機的「返回」鍵回首頁，而不是離開 App
  useEffect(() => {
    if (screen === 'home') return;
    history.pushState({ screen }, '');
    const onPop = () => setScreen('home');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [screen]);

  const go = (s: Screen) => {
    if (s === 'home' && history.state?.screen) history.back();
    else setScreen(s);
  };

  return (
    <main className="app">
      {screen === 'home' && (
        <HomeScreen
          onNavigate={go}
          installEvent={installEvent}
          onInstalled={() => setInstallEvent(null)}
        />
      )}
      {screen === 'study' && <StudyScreen onExit={() => go('home')} />}
      {screen === 'weekly' && <WeeklyScreen onExit={() => go('home')} />}
      {screen === 'settings' && <SettingsScreen onExit={() => go('home')} />}
    </main>
  );
}
