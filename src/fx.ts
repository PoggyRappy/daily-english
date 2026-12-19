// 音效與震動：用 Web Audio 即時合成短音，不需要音效檔。設定頁可以分別關掉。
export type FxKind = 'right' | 'wrong' | 'hint' | 'done';

let prefs = { sound: true, vibrate: true };
let ctx: AudioContext | null = null;

export function setFxPrefs(p: { sound: boolean; vibrate: boolean }): void {
  prefs = { ...p };
}

const NOTES: Record<FxKind, { f: number; t: number; d: number; type: OscillatorType }[]> = {
  right: [
    { f: 784, t: 0, d: 0.09, type: 'triangle' },
    { f: 1175, t: 0.08, d: 0.16, type: 'triangle' },
  ],
  wrong: [
    { f: 220, t: 0, d: 0.14, type: 'square' },
    { f: 175, t: 0.12, d: 0.2, type: 'square' },
  ],
  hint: [
    { f: 1319, t: 0, d: 0.07, type: 'sine' },
    { f: 1568, t: 0.06, d: 0.07, type: 'sine' },
    { f: 2093, t: 0.12, d: 0.14, type: 'sine' },
  ],
  done: [
    { f: 523, t: 0, d: 0.12, type: 'triangle' },
    { f: 659, t: 0.12, d: 0.12, type: 'triangle' },
    { f: 784, t: 0.24, d: 0.12, type: 'triangle' },
    { f: 1047, t: 0.36, d: 0.3, type: 'triangle' },
  ],
};

const VIBES: Record<FxKind, number | number[]> = { right: 30, wrong: [60, 40, 60], hint: 15, done: [40, 30, 40, 30, 90] };

export function fx(kind: FxKind): void {
  if (prefs.vibrate && 'vibrate' in navigator) {
    try {
      navigator.vibrate(VIBES[kind]);
    } catch {
      /* 有些瀏覽器不支援 */
    }
  }
  if (!prefs.sound) return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    for (const n of NOTES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.value = n.f;
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(kind === 'wrong' ? 0.06 : 0.12, now + n.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  } catch {
    /* 音效失敗不影響作答 */
  }
}
