// 原創吉祥物「小芽」：圓滾滾的小精靈，頭上長一片葉子。用漸層和高光做出立體感。
// className 提供給動畫用：body（整隻上下跳）、leg l/r（小腳擺動）、tail（尾巴搖）。
// 升級會進化（stage 1–4：嫩芽 → 花苞 → 開花 → 金色花冠），也可以換顏色和配件。
import { useId } from 'react';

import { DEFAULT_LOOK, type MascotAccessory, type MascotColor, type MascotLook } from './look';
export { DEFAULT_LOOK, type MascotAccessory, type MascotColor, type MascotLook };

const PALETTES: Record<MascotColor, { body: [string, string, string]; ear: [string, string] }> = {
  mint: { body: ['#d6fff8', '#6fe3d3', '#139484'], ear: ['#3fbfae', '#7ae8da'] },
  sky: { body: ['#e3f5ff', '#7cc8ff', '#2a7fc4'], ear: ['#4aa3e6', '#a5d9ff'] },
  sakura: { body: ['#fff1f5', '#ffb3c8', '#d9668a'], ear: ['#e889a6', '#ffcadb'] },
  sunset: { body: ['#fff4e2', '#ffb870', '#e0732a'], ear: ['#f09a4e', '#ffd2a4'] },
  lavender: { body: ['#f5efff', '#c4a8ff', '#7a5cc4'], ear: ['#a387e6', '#dccbff'] },
};

export function Mascot(props: { size?: number; mood?: 'happy' | 'cheer' | 'sad'; look?: MascotLook; stage?: number }) {
  const size = props.size ?? 76;
  const line = '#1b2a40';
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (n: string) => `${n}${raw}`;
  const u = (n: string) => `url(#${id(n)})`;
  const look = props.look ?? DEFAULT_LOOK;
  const pal = PALETTES[look.color] ?? PALETTES.mint;
  const stage = Math.min(4, Math.max(1, props.stage ?? 1));
  const hat = look.accessory === 'hat';
  const lift = hat ? -9 : 0; // 戴帽子時，頭上的植物長在帽子上

  return (
    <svg viewBox="0 0 80 84" width={size} height={(size * 84) / 80} aria-hidden overflow="visible">
      <defs>
        <radialGradient id={id('b')} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor={pal.body[0]} />
          <stop offset="0.45" stopColor={pal.body[1]} />
          <stop offset="1" stopColor={pal.body[2]} />
        </radialGradient>
        <radialGradient id={id('y')} cx="0.45" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fff1cf" />
        </radialGradient>
        <linearGradient id={id('e')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal.ear[0]} />
          <stop offset="1" stopColor={pal.ear[1]} />
        </linearGradient>
        <linearGradient id={id('l')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9f27a" />
          <stop offset="1" stopColor="#4fae2e" />
        </linearGradient>
        <radialGradient id={id('t')} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff3b8" />
          <stop offset="1" stopColor="#f0b400" />
        </radialGradient>
        <radialGradient id={id('i')} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#3b4f74" />
          <stop offset="1" stopColor="#141f33" />
        </radialGradient>
        <radialGradient id={id('f')} cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor={stage === 4 ? '#fff6c2' : '#ffe1ea'} />
          <stop offset="1" stopColor={stage === 4 ? '#f0b400' : '#ff7fa0'} />
        </radialGradient>
      </defs>
      <ellipse cx="40" cy="80" rx="20" ry="4" fill="rgba(0,0,0,0.22)" />
      <g className="body">
        {/* 尾巴 */}
        <g className="tail">
          <path d="M60 58 q16 -2 13 -16 q-2 -8 -9 -5 q6 3 2 9 q-4 6 -10 4z" fill={u('t')} stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="68.5" cy="41" r="1.6" fill="#fff" opacity="0.8" />
        </g>
        {/* 小腳 */}
        <ellipse className="leg l" cx="29" cy="72.5" rx="7" ry="4.6" fill={u('b')} stroke={line} strokeWidth="1.4" />
        <ellipse className="leg r" cx="51" cy="72.5" rx="7" ry="4.6" fill={u('b')} stroke={line} strokeWidth="1.4" />
        {/* 耳朵 */}
        <path d="M17 34 q-6 -20 8 -22 q6 6 7 14z" fill={u('e')} stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M20 29 q-3 -11 4 -13 q3 4 4 9z" fill="#ffb3c1" />
        <path d="M63 34 q6 -20 -8 -22 q-6 6 -7 14z" fill={u('e')} stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M60 29 q3 -11 -4 -13 q-3 4 -4 9z" fill="#ffb3c1" />
        {/* 身體 */}
        <ellipse cx="40" cy="47" rx="27" ry="25" fill={u('b')} stroke={line} strokeWidth="1.4" />
        <ellipse cx="40" cy="56" rx="15" ry="11.5" fill={u('y')} opacity="0.95" />
        <path d="M22 36 q4 -10 14 -12" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.55" />
        {/* 圍巾 */}
        {look.accessory === 'scarf' && (
          <>
            <path d="M17 55 q23 10 46 0 l1 6 q-24 11 -48 0z" fill="#ff6b6b" stroke={line} strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M50 59 l3 13 l6 -2 l-3 -12z" fill="#ff6b6b" stroke={line} strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M22 58 q18 7 36 0" stroke="#ffd0d0" strokeWidth="1.2" fill="none" strokeDasharray="2 3" />
          </>
        )}
        {/* 冒險帽 */}
        {hat && (
          <>
            <ellipse cx="40" cy="24.5" rx="22" ry="5" fill="#c07a3a" stroke={line} strokeWidth="1.3" />
            <path d="M28 24 q0 -12 12 -12 q12 0 12 12z" fill="#d9924a" stroke={line} strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M28.5 20.5 q11.5 3 23 0" stroke="#ffc83d" strokeWidth="2.4" fill="none" />
          </>
        )}
        {/* 頭上的植物：依進化階段 */}
        <g transform={`translate(0 ${lift})`}>
          <path d="M40 23 q-1 -6 2 -10" stroke="#3d8b25" strokeWidth="2" strokeLinecap="round" fill="none" />
          {stage <= 2 && (
            <>
              <path d="M42 13 q10 -8 16 -2 q-6 9 -16 2z" fill={u('l')} stroke={line} strokeWidth="1.2" strokeLinejoin="round" />
              <path d="M44 12.5 q6 -2 11 -1.5" stroke="#fff" strokeWidth="1" opacity="0.6" fill="none" />
            </>
          )}
          {stage === 2 && <path d="M42 13 q-5 -3 -3 -8 q2 -3 5 -1 q3 4 -2 9z" fill={u('f')} stroke={line} strokeWidth="1.2" strokeLinejoin="round" />}
          {stage >= 3 && (
            <>
              <path d="M41 18 q-9 -3 -11 3 q6 3 11 -3z" fill={u('l')} stroke={line} strokeWidth="1.1" strokeLinejoin="round" />
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx="42" cy="6.5" rx="3.3" ry="4.6" fill={u('f')} stroke={line} strokeWidth="1.1" transform={`rotate(${a} 42 11)`} />
              ))}
              <circle cx="42" cy="11" r="2.6" fill={stage === 4 ? '#fff' : '#ffc83d'} stroke={line} strokeWidth="1.1" />
            </>
          )}
          {stage === 4 && (
            <g fill="#ffc83d" stroke={line} strokeWidth="0.8">
              <path d="M27 6 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2z" />
              <path d="M57 3 l.9 2 2 .9 -2 .9 -.9 2 -.9 -2 -2 -.9 2 -.9z" />
            </g>
          )}
        </g>
        {/* 小皇冠 */}
        {look.accessory === 'crown' && (
          <path d="M19 22 l2 -9 4 5 3 -7 3 7 4 -5 1 9z" fill="#ffc83d" stroke={line} strokeWidth="1.2" strokeLinejoin="round" transform="rotate(-14 27 18)" />
        )}
        {/* 小手 */}
        <ellipse cx="15.5" cy="52" rx="4.2" ry="6" fill={u('b')} stroke={line} strokeWidth="1.4" transform="rotate(20 15.5 52)" />
        <ellipse cx="64.5" cy="52" rx="4.2" ry="6" fill={u('b')} stroke={line} strokeWidth="1.4" transform="rotate(-20 64.5 52)" />
        {/* 臉 */}
        {props.mood === 'cheer' ? (
          <>
            <path d="M27 41 q4 -5 8 0" stroke={line} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M45 41 q4 -5 8 0" stroke={line} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        ) : props.mood === 'sad' ? (
          <>
            <path d="M27 39 q4 4 8 1" stroke={line} strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path d="M45 40 q4 3 8 -1" stroke={line} strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path d="M60 30 q2.5 4 0 5.5 q-2.5 -1.5 0 -5.5z" fill="#9fd6ff" stroke={line} strokeWidth="1" />
          </>
        ) : (
          <>
            <ellipse cx="31" cy="41" rx="4.6" ry="5.8" fill={u('i')} />
            <ellipse cx="49" cy="41" rx="4.6" ry="5.8" fill={u('i')} />
            <circle cx="32.6" cy="38.6" r="1.8" fill="#fff" />
            <circle cx="50.6" cy="38.6" r="1.8" fill="#fff" />
            <circle cx="29.8" cy="43.6" r="0.9" fill="#fff" opacity="0.8" />
            <circle cx="47.8" cy="43.6" r="0.9" fill="#fff" opacity="0.8" />
          </>
        )}
        {look.accessory === 'glasses' && (
          <g fill="rgba(255,255,255,0.25)" stroke={line} strokeWidth="1.6">
            <circle cx="31" cy="41" r="7" />
            <circle cx="49" cy="41" r="7" />
            <path d="M38 41 q2 -2 4 0" fill="none" />
          </g>
        )}
        <ellipse cx="24" cy="49" rx="4" ry="2.4" fill="#ff8fa3" opacity="0.6" />
        <ellipse cx="56" cy="49" rx="4" ry="2.4" fill="#ff8fa3" opacity="0.6" />
        {props.mood === 'sad' ? (
          <path d="M36 51 q4 -3 8 0" stroke={line} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M36 48.5 q4 4 8 0" stroke={line} strokeWidth="1.8" strokeLinecap="round" fill={props.mood === 'cheer' ? '#ff7a8a' : 'none'} />
        )}
      </g>
    </svg>
  );
}
