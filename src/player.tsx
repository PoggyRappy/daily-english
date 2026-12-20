// 玩家狀態（等級、小芽外觀、連續保護）：各畫面共用，換裝或完成一輪後呼叫 refreshPlayer() 更新。
import { useEffect, useState } from 'react';
import { todayKey } from './dates';
import { addFreeze, allSessions, loadFreezes, loadLook, saveLook } from './db';
import { freezeToApply, levelInfo, stageFor } from './game';
import { DEFAULT_LOOK, type MascotLook } from './look';
import { Mascot } from './Mascot';

export interface Player {
  totalXp: number;
  level: number;
  look: MascotLook;
  freezes: string[];
}

let state: Player = { totalXp: 0, level: 1, look: DEFAULT_LOOK, freezes: [] };
const listeners = new Set<(p: Player) => void>();
let loading: Promise<Player> | null = null;

export function refreshPlayer(): Promise<Player> {
  loading = (async () => {
    const [sessions, look, freezes0] = await Promise.all([allSessions(), loadLook(), loadFreezes()]);
    const done = sessions.filter((s) => s.completed);
    const totalXp = done.reduce((a, s) => a + s.xp, 0);
    const level = levelInfo(totalXp).level;
    let freezes = freezes0;
    const f = freezeToApply(new Set(done.map((s) => s.date)), freezes, todayKey(), level);
    if (f) {
      await addFreeze(f);
      freezes = [...freezes, f];
    }
    state = { totalXp, level, look, freezes };
    listeners.forEach((fn) => fn(state));
    return state;
  })();
  return loading;
}

export async function updateLook(look: MascotLook): Promise<void> {
  await saveLook(look);
  state = { ...state, look };
  listeners.forEach((fn) => fn(state));
}

export function usePlayer(): Player {
  const [p, setP] = useState(state);
  useEffect(() => {
    listeners.add(setP);
    if (!loading) void refreshPlayer();
    else setP(state);
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}

/** 照玩家目前的外觀與進化階段畫出小芽。 */
export function MyMascot(props: { size?: number; mood?: 'happy' | 'cheer' | 'sad' }) {
  const p = usePlayer();
  return <Mascot {...props} look={p.look} stage={stageFor(p.level)} />;
}
