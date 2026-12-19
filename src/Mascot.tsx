// 原創吉祥物「小芽」：圓滾滾的薄荷色小精靈，頭上長一片葉子。用漸層和高光做出立體感。
// className 提供給動畫用：body（整隻上下跳）、leg l/r（小腳擺動）、tail（尾巴搖）。

export function Mascot(props: { size?: number; mood?: 'happy' | 'cheer' }) {
  const size = props.size ?? 76;
  const line = '#1b2a40';
  return (
    <svg viewBox="0 0 80 84" width={size} height={(size * 84) / 80} aria-hidden>
      <defs>
        <radialGradient id="mc-body" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#d6fff8" />
          <stop offset="0.45" stopColor="#6fe3d3" />
          <stop offset="1" stopColor="#139484" />
        </radialGradient>
        <radialGradient id="mc-belly" cx="0.45" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fff1cf" />
        </radialGradient>
        <linearGradient id="mc-ear" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3fbfae" />
          <stop offset="1" stopColor="#7ae8da" />
        </linearGradient>
        <linearGradient id="mc-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9f27a" />
          <stop offset="1" stopColor="#4fae2e" />
        </linearGradient>
        <radialGradient id="mc-tail" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff3b8" />
          <stop offset="1" stopColor="#f0b400" />
        </radialGradient>
        <radialGradient id="mc-eye" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#3b4f74" />
          <stop offset="1" stopColor="#141f33" />
        </radialGradient>
      </defs>
      <ellipse cx="40" cy="80" rx="20" ry="4" fill="rgba(0,0,0,0.22)" />
      <g className="body">
        {/* 尾巴 */}
        <g className="tail">
          <path d="M60 58 q16 -2 13 -16 q-2 -8 -9 -5 q6 3 2 9 q-4 6 -10 4z" fill="url(#mc-tail)" stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="68.5" cy="41" r="1.6" fill="#fff" opacity="0.8" />
        </g>
        {/* 小腳 */}
        <ellipse className="leg l" cx="29" cy="72.5" rx="7" ry="4.6" fill="url(#mc-body)" stroke={line} strokeWidth="1.4" />
        <ellipse className="leg r" cx="51" cy="72.5" rx="7" ry="4.6" fill="url(#mc-body)" stroke={line} strokeWidth="1.4" />
        {/* 耳朵 */}
        <path d="M17 34 q-6 -20 8 -22 q6 6 7 14z" fill="url(#mc-ear)" stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M20 29 q-3 -11 4 -13 q3 4 4 9z" fill="#ffb3c1" />
        <path d="M63 34 q6 -20 -8 -22 q-6 6 -7 14z" fill="url(#mc-ear)" stroke={line} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M60 29 q3 -11 -4 -13 q-3 4 -4 9z" fill="#ffb3c1" />
        {/* 身體 */}
        <ellipse cx="40" cy="47" rx="27" ry="25" fill="url(#mc-body)" stroke={line} strokeWidth="1.4" />
        <ellipse cx="40" cy="56" rx="15" ry="11.5" fill="url(#mc-belly)" opacity="0.95" />
        <path d="M22 36 q4 -10 14 -12" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.55" />
        {/* 頭上的葉子 */}
        <path d="M40 23 q-1 -6 2 -10" stroke="#3d8b25" strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M42 13 q10 -8 16 -2 q-6 9 -16 2z" fill="url(#mc-leaf)" stroke={line} strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M44 12.5 q6 -2 11 -1.5" stroke="#fff" strokeWidth="1" opacity="0.6" fill="none" />
        {/* 小手 */}
        <ellipse cx="15.5" cy="52" rx="4.2" ry="6" fill="url(#mc-body)" stroke={line} strokeWidth="1.4" transform="rotate(20 15.5 52)" />
        <ellipse cx="64.5" cy="52" rx="4.2" ry="6" fill="url(#mc-body)" stroke={line} strokeWidth="1.4" transform="rotate(-20 64.5 52)" />
        {/* 臉 */}
        {props.mood === 'cheer' ? (
          <>
            <path d="M27 41 q4 -5 8 0" stroke={line} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M45 41 q4 -5 8 0" stroke={line} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <ellipse cx="31" cy="41" rx="4.6" ry="5.8" fill="url(#mc-eye)" />
            <ellipse cx="49" cy="41" rx="4.6" ry="5.8" fill="url(#mc-eye)" />
            <circle cx="32.6" cy="38.6" r="1.8" fill="#fff" />
            <circle cx="50.6" cy="38.6" r="1.8" fill="#fff" />
            <circle cx="29.8" cy="43.6" r="0.9" fill="#fff" opacity="0.8" />
            <circle cx="47.8" cy="43.6" r="0.9" fill="#fff" opacity="0.8" />
          </>
        )}
        <ellipse cx="24" cy="49" rx="4" ry="2.4" fill="#ff8fa3" opacity="0.6" />
        <ellipse cx="56" cy="49" rx="4" ry="2.4" fill="#ff8fa3" opacity="0.6" />
        <path d="M36 48.5 q4 4 8 0" stroke={line} strokeWidth="1.8" strokeLinecap="round" fill={props.mood === 'cheer' ? '#ff7a8a' : 'none'} />
      </g>
    </svg>
  );
}
