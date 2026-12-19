import { useEffect, useState } from 'react';
import { CollectionScreen } from './screens/CollectionScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LessonScreen } from './screens/LessonScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { WeeklyScreen } from './screens/WeeklyScreen';

export type Screen = 'home' | 'lesson' | 'weekly' | 'collection' | 'settings';

/** Android Chrome 的「安裝 App」事件（標準型別裡沒有）。 */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [lessonKey, setLessonKey] = useState(0);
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
    window.scrollTo(0, 0);
    if (s === 'home' && history.state?.screen) history.back();
    else setScreen(s);
  };

  return (
    <main className="app">
      {screen === 'home' && (
        <HomeScreen onNavigate={go} installEvent={installEvent} onInstalled={() => setInstallEvent(null)} />
      )}
      {screen === 'lesson' && (
        <LessonScreen key={lessonKey} onExit={() => go('home')} onAgain={() => setLessonKey((k) => k + 1)} />
      )}
      {screen === 'weekly' && <WeeklyScreen onExit={() => go('home')} />}
      {screen === 'collection' && <CollectionScreen onExit={() => go('home')} />}
      {screen === 'settings' && <SettingsScreen onExit={() => go('home')} />}
    </main>
  );
}
