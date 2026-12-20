// 和小芽同一種畫風的圖示：深藍描邊（#1b2a40）、圓角、柔和的填色加一點高光。取代原本的 emoji。
import type { ReactNode } from 'react';

const O = '#1b2a40';
const s = { stroke: O, strokeWidth: 1.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const hi = { stroke: '#fff', strokeWidth: 1.2, strokeLinecap: 'round' as const, fill: 'none', opacity: 0.75 };

/** 齒輪外形：8 個齒。 */
const gearPath = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a1 = (i / 16) * Math.PI * 2 - Math.PI / 16 / 1.4;
    const a2 = (i / 16) * Math.PI * 2 + Math.PI / 16 / 1.4;
    const r = i % 2 === 0 ? 9.5 : 7.4;
    pts.push(`${(12 + r * Math.cos(a1)).toFixed(2)} ${(12 + r * Math.sin(a1)).toFixed(2)}`, `${(12 + r * Math.cos(a2)).toFixed(2)} ${(12 + r * Math.sin(a2)).toFixed(2)}`);
  }
  return `M${pts.join(' L')}Z`;
})();

const star5 = (cx: number, cy: number, R: number, r: number) => {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    p.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `M${p.join(' L')}Z`;
};

const ICONS: Record<string, ReactNode> = {
  // ---- 導覽、頂部 ----
  book: (
    <>
      <path d="M3.5 5.5c2.8-1.2 5.8-1 8.5.8v13c-2.7-1.8-5.7-2-8.5-.8z" fill="#7fd4c4" {...s} />
      <path d="M20.5 5.5c-2.8-1.2-5.8-1-8.5.8v13c2.7-1.8 5.7-2 8.5-.8z" fill="#b8eee4" {...s} />
      <path d="M6 8.5c1.4-.4 2.8-.3 4 .3M14 8.8c1.2-.6 2.6-.7 4-.3" {...hi} />
    </>
  ),
  chart: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="4" fill="#fff" {...s} />
      <rect x="6.5" y="12" width="2.8" height="5.5" rx="1" fill="#ffc83d" {...s} strokeWidth={1.2} />
      <rect x="10.6" y="8" width="2.8" height="9.5" rx="1" fill="#12b5a5" {...s} strokeWidth={1.2} />
      <rect x="14.7" y="10" width="2.8" height="7.5" rx="1" fill="#ff8a7a" {...s} strokeWidth={1.2} />
    </>
  ),
  gear: (
    <>
      <path d={gearPath} fill="#c9d6e6" {...s} />
      <circle cx="12" cy="12" r="3" fill="#fff" {...s} />
      <path d="M7.5 9a5 5 0 0 1 2.5-2.4" {...hi} />
    </>
  ),
  flame: (
    <>
      <path d="M12 2.8c.8 3 5.6 5.4 5.6 10.6a5.6 5.6 0 0 1-11.2 0c0-2.6 1.4-4.2 2.6-5.2.2 1.6.9 2.6 1.9 3.1-.2-3.2.4-5.9 1.1-8.5z" fill="#ff9f43" {...s} />
      <path d="M12 12c.6 1.6 2.6 2.4 2.6 4.6a2.6 2.6 0 0 1-5.2 0c0-1.4.9-2.4 1.6-3 .1.7.4 1.1.8 1.3 0-1.1.1-2 .2-2.9z" fill="#ffd166" />
    </>
  ),
  lock: (
    <>
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" {...s} strokeWidth={2} />
      <rect x="5" y="10.5" width="14" height="10" rx="3" fill="#ffc83d" {...s} />
      <circle cx="12" cy="15" r="1.4" fill={O} />
      <path d="M12 16v2" {...s} />
    </>
  ),
  star: (
    <>
      <path d={star5(12, 12.6, 9.6, 4.4)} fill="#ffc83d" {...s} />
      <path d="M8.6 8.6l1.4-.2" {...hi} />
    </>
  ),
  bulb: (
    <>
      <path d="M12 3a6.2 6.2 0 0 0-3.7 11.2c.8.6 1.2 1.4 1.2 2.3h5c0-.9.4-1.7 1.2-2.3A6.2 6.2 0 0 0 12 3z" fill="#ffe28a" {...s} />
      <rect x="9.3" y="16.5" width="5.4" height="4" rx="1.4" fill="#c9d6e6" {...s} />
      <path d="M9.4 6.8a3.6 3.6 0 0 1 2.4-1.3" {...hi} />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#7fd4ff" {...s} />
      <path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" {...s} />
    </>
  ),
  sparkle: (
    <>
      <path d="M10 3.5c.7 3.6 2 4.9 5.6 5.6-3.6.7-4.9 2-5.6 5.6-.7-3.6-2-4.9-5.6-5.6 3.6-.7 4.9-2 5.6-5.6z" fill="#ffc83d" {...s} />
      <path d="M17 13.5c.4 2 1.1 2.7 3.1 3.1-2 .4-2.7 1.1-3.1 3.1-.4-2-1.1-2.7-3.1-3.1 2-.4 2.7-1.1 3.1-3.1z" fill="#7fe3d3" {...s} strokeWidth={1.2} />
    </>
  ),
  cycle: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#7fc8ff" {...s} />
      <path d="M7.6 11a4.6 4.6 0 0 1 7.9-2.6M16.4 13a4.6 4.6 0 0 1-7.9 2.6" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      <path d="M16 5.8l-.3 3-3-.4M8 18.2l.3-3 3 .4" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  ruler: (
    <>
      <path d="M3.5 20.5L20.5 3.5v17z" fill="#ffd166" {...s} />
      <path d="M15.5 15.5v5M12 17.5v3M9 19v1.5M20.5 10h-2.5M20.5 13.5h-1.5" {...s} strokeWidth={1.2} />
      <path d="M14.5 14.5h3v-3z" fill="#fff" {...s} strokeWidth={1.2} />
    </>
  ),
  bubble: (
    <>
      <path d="M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5h-7l-4.5 3.5V17H5a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 5 4.5z" fill="#cdb8ff" {...s} />
      <circle cx="8" cy="10.8" r="1.2" fill={O} />
      <circle cx="12" cy="10.8" r="1.2" fill={O} />
      <circle cx="16" cy="10.8" r="1.2" fill={O} />
    </>
  ),
  retry: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#b8eee4" {...s} />
      <path d="M16.5 10.2A4.8 4.8 0 1 0 16.7 13" fill="none" stroke={O} strokeWidth={1.9} strokeLinecap="round" />
      <path d="M17 6.8v3.6h-3.6" fill="none" stroke={O} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  trophy: (
    <>
      <path d="M7 3.5h10v5a5 5 0 0 1-10 0z" fill="#ffc83d" {...s} />
      <path d="M7 5H4.5c0 3 1.2 4.6 3 5M17 5h2.5c0 3-1.2 4.6-3 5" fill="none" {...s} />
      <path d="M12 13.5v3.5" {...s} strokeWidth={2} />
      <path d="M8 21v-1.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2V21z" fill="#ff9f43" {...s} />
      <path d="M9.4 5.4v3" {...hi} />
    </>
  ),
  flag: (
    <>
      <path d="M5.5 21V3.5" {...s} strokeWidth={1.8} />
      <path d="M5.5 4c3-1.6 5.5 1.6 8.5 0s4.5-.6 5 0v8c-.5-.6-2-1.6-5 0s-5.5-1.6-8.5 0z" fill="#ff8a7a" {...s} />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="12" r="4.8" fill="#ffc83d" {...s} />
      <circle cx="7" cy="12" r="1.5" fill="#fff" {...s} strokeWidth={1.2} />
      <path d="M12.6 12H21M17.5 12v3M20 12v2.4" fill="none" {...s} strokeWidth={2} />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12.5" r="8.5" fill="#fff" {...s} />
      <path d="M12 8v4.6l3 1.8" fill="none" {...s} strokeWidth={1.8} />
      <path d="M5 4.5l-2 2M19 4.5l2 2" {...s} strokeWidth={1.8} />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="#fff" {...s} />
      <path d="M3.5 8a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v2h-17z" fill="#ff8a7a" {...s} />
      <path d="M8 3v4M16 3v4" {...s} strokeWidth={1.8} />
      <circle cx="8.5" cy="14" r="1.1" fill={O} />
      <circle cx="12" cy="14" r="1.1" fill={O} />
      <circle cx="15.5" cy="14" r="1.1" fill="#12b5a5" />
      <circle cx="8.5" cy="17.3" r="1.1" fill={O} />
    </>
  ),
  download: (
    <>
      <path d="M4 14.5v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" fill="none" {...s} strokeWidth={1.8} />
      <path d="M12 3.5v11M7.8 10.5l4.2 4.2 4.2-4.2" fill="none" stroke="#0b8c80" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  upload: (
    <>
      <path d="M4 14.5v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3" fill="none" {...s} strokeWidth={1.8} />
      <path d="M12 15V4M7.8 8.2L12 4l4.2 4.2" fill="none" stroke="#2b8fd6" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  trash: (
    <>
      <path d="M5.5 7.5h13l-1.2 11.6a2 2 0 0 1-2 1.9H8.7a2 2 0 0 1-2-1.9z" fill="#c9d6e6" {...s} />
      <path d="M3.5 7.5h17M9.5 7.5V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2.5" fill="none" {...s} />
      <path d="M10 11v6M14 11v6" {...s} strokeWidth={1.2} />
    </>
  ),
  levelup: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#7ee08a" {...s} />
      <path d="M12 17V7.5M7.8 11.5L12 7.3l4.2 4.2" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  trendUp: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="4" fill="#e6f8ea" {...s} />
      <path d="M6.5 16l4-4 3 2.5 4-5.5" fill="none" stroke="#2e9b4a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.5 9h3v3" fill="none" stroke="#2e9b4a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  trendDown: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="4" fill="#fff0ec" {...s} />
      <path d="M6.5 8l4 4 3-2.5 4 5.5" fill="none" stroke="#e0604e" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.5 15h3v-3" fill="none" stroke="#e0604e" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  target: (
    <>
      <circle cx="11" cy="13" r="8.5" fill="#ff8a7a" {...s} />
      <circle cx="11" cy="13" r="5.5" fill="#fff" {...s} strokeWidth={1.2} />
      <circle cx="11" cy="13" r="2.4" fill="#ff8a7a" {...s} strokeWidth={1.2} />
      <path d="M11 13l9-9M17 4h3v3" fill="none" {...s} strokeWidth={1.8} />
    </>
  ),
  cap: (
    <>
      <path d="M12 4.5l10 4.5-10 4.5L2 9z" fill="#4a5d7a" {...s} />
      <path d="M6 11v4.5c0 1.6 2.7 3 6 3s6-1.4 6-3V11l-6 2.6z" fill="#6b7f9e" {...s} />
      <path d="M21 9.5v5" {...s} />
      <circle cx="21" cy="15.5" r="1.3" fill="#ffc83d" {...s} strokeWidth={1} />
    </>
  ),
  brain: (
    <>
      <path d="M12 5c-1-1.6-4.5-1.6-5.4.6C4.2 5.8 3 8 4 10c-1.6 1.4-1.2 4 .6 4.8-.2 2.4 2 4 4 3.2.8 1.6 2.6 1.6 3.4 0z" fill="#ffb3c1" {...s} />
      <path d="M12 5c1-1.6 4.5-1.6 5.4.6 2.4.2 3.6 2.4 2.6 4.4 1.6 1.4 1.2 4-.6 4.8.2 2.4-2 4-4 3.2-.8 1.6-2.6 1.6-3.4 0z" fill="#ffc8d3" {...s} />
      <path d="M12 5v13M7.5 9.5c1 0 1.8.6 2 1.5M16.5 9.5c-1 0-1.8.6-2 1.5M7.8 14.2c.8-.6 1.8-.6 2.5 0M16.2 14.2c-.8-.6-1.8-.6-2.5 0" fill="none" {...s} strokeWidth={1.1} />
    </>
  ),
  hundred: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#ff8a7a" {...s} />
      <text x="12" y="15.4" textAnchor="middle" fontSize="9" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">
        100
      </text>
      <path d="M7 18.4h10" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  books: (
    <>
      <rect x="3.5" y="15" width="17" height="4.5" rx="1.5" fill="#7fd4c4" {...s} />
      <rect x="5" y="10.5" width="14" height="4.5" rx="1.5" fill="#ffd166" {...s} />
      <rect x="4" y="6" width="15" height="4.5" rx="1.5" fill="#ff8a7a" {...s} />
      <path d="M6.5 8.2h5M7.5 12.7h5M6 17.2h6" {...hi} />
    </>
  ),
  shoe: (
    <>
      <path d="M3 15.5c0-3 1-6.5 2.5-8.5l3 1.5c1 2.5 3 3.5 5.5 4l5.5 1c1.5.3 2 1.4 2 2.5V17a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 17z" fill="#7fc8ff" {...s} />
      <path d="M3 15.5h18.5" {...s} />
      <path d="M9.5 10.5l1.5-1.5M11.5 12l1.5-1.5" {...s} strokeWidth={1.2} />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="3" fill="#fff" {...s} />
      <rect x="8.5" y="5" width="7" height="11" rx="1" fill="#b8eee4" />
      <path d="M12 8.5v5M9.8 11.5L12 13.7l2.2-2.2" fill="none" stroke="#0b8c80" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="18.6" r="1" fill={O} />
    </>
  ),
  hourglass: (
    <>
      <path d="M6.5 3.5h11M6.5 20.5h11" {...s} strokeWidth={1.8} />
      <path d="M7.5 3.5c0 4 4.5 5.5 4.5 8.5s-4.5 4.5-4.5 8.5h9c0-4-4.5-5.5-4.5-8.5s4.5-4.5 4.5-8.5z" fill="#fff" {...s} />
      <path d="M9.5 19.5c.5-2 2.5-2.8 2.5-4 0 1.2 2 2 2.5 4z" fill="#ffc83d" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z" fill="#7fc8ff" {...s} />
      <path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3.5c-5 0-9 3.6-9 8.2 0 4.4 3.6 7.8 8 7.8 1.4 0 1.9-1 1.4-2-.6-1.2.2-2.3 1.5-2.3H16c2.8 0 5-2 5-4.8 0-3.8-4-6.9-9-6.9z" fill="#fff3d6" {...s} />
      <circle cx="7.6" cy="11" r="1.5" fill="#ff8a7a" />
      <circle cx="10.4" cy="7.4" r="1.5" fill="#ffc83d" />
      <circle cx="14.8" cy="7.4" r="1.5" fill="#12b5a5" />
      <circle cx="17.4" cy="10.8" r="1.5" fill="#2b8fd6" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9.5" width="16" height="11" rx="2" fill="#ff8a7a" {...s} />
      <rect x="3" y="7" width="18" height="4" rx="1.5" fill="#ffb0a3" {...s} />
      <path d="M12 7v13.5" stroke="#ffc83d" strokeWidth={2.6} />
      <path d="M12 7c-1.5-3.5-5.5-3.5-5 0zM12 7c1.5-3.5 5.5-3.5 5 0z" fill="#ffc83d" {...s} strokeWidth={1.2} />
    </>
  ),

  // ---- 節日 ----
  firework: (
    <>
      <circle cx="12" cy="11" r="2" fill="#ffc83d" {...s} strokeWidth={1.2} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => (
        <path key={a} d="M12 7.2V3.5" transform={`rotate(${a} 12 11)`} stroke={['#ff8a7a', '#12b5a5', '#ffc83d', '#7fc8ff'][i % 4]} strokeWidth={2} strokeLinecap="round" />
      ))}
      <path d="M12 14v7" {...s} strokeDasharray="1.5 2" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20s-8-4.8-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.2 12 20 12 20z" fill="#ff8fa3" {...s} />
      <path d="M7 9.4a2.2 2.2 0 0 1 2-1.6" {...hi} />
    </>
  ),
  egg: (
    <>
      <path d="M12 3c3.6 0 6.5 6 6.5 10.2a6.5 6.5 0 0 1-13 0C5.5 9 8.4 3 12 3z" fill="#fff3b8" {...s} />
      <path d="M6 12.5l2.2-1.8 2 1.8 1.8-1.8 2 1.8 2-1.8 2 1.8" fill="none" stroke="#ff8fa3" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9" cy="16" r="1" fill="#12b5a5" />
      <circle cx="15" cy="16" r="1" fill="#7fc8ff" />
    </>
  ),
  sprig: (
    <>
      <path d="M12 21V8" {...s} />
      <path d="M12 9c-4.5 0-6.5-2.5-6.5-5.5 4 0 6.5 2 6.5 5.5zM12 13c4.5 0 6.5-2.5 6.5-5.5-4 0-6.5 2-6.5 5.5zM12 17c-4 0-6-2.2-6-4.8 3.6 0 6 1.8 6 4.8z" fill="#9be07a" {...s} />
    </>
  ),
  pumpkin: (
    <>
      <path d="M12 6.5c1-2 2.5-3 4-3" fill="none" stroke="#3d8b25" strokeWidth={2} strokeLinecap="round" />
      <ellipse cx="12" cy="13.5" rx="9" ry="7" fill="#ff9f43" {...s} />
      <path d="M12 6.5c-2.5 2-2.5 12 0 14M12 6.5c2.5 2 2.5 12 0 14" fill="none" {...s} strokeWidth={1.2} />
      <path d="M7 11.5l1.5 1.2M17 11.5l-1.5 1.2" {...s} strokeWidth={1.4} />
    </>
  ),
  pie: (
    <>
      <path d="M3 13.5h18l-1.5 5a2 2 0 0 1-2 1.5h-11a2 2 0 0 1-2-1.5z" fill="#ffc07a" {...s} />
      <path d="M3 13.5c0-4 4-7.5 9-7.5s9 3.5 9 7.5z" fill="#d9822b" {...s} />
      <path d="M7.5 10.5c1.2-1.2 2.6-1.8 4.5-2" {...hi} />
      <path d="M6 16.5h12" stroke="#d9822b" strokeWidth={1.2} strokeDasharray="1.5 1.5" />
    </>
  ),
  tree: (
    <>
      <path d="M12 2.5l4.5 6h-2l4 5.5h-2.5l4 5.5H4l4-5.5H5.5l4-5.5h-2z" fill="#4fbf6a" {...s} />
      <rect x="10.5" y="19.5" width="3" height="2.5" rx=".5" fill="#c07a3a" {...s} strokeWidth={1.2} />
      <circle cx="10" cy="11" r="1" fill="#ffc83d" />
      <circle cx="14" cy="15.5" r="1" fill="#ff8a7a" />
      <circle cx="9" cy="17" r="1" fill="#7fc8ff" />
    </>
  ),
  envelope: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.5" fill="#ff6b6b" {...s} />
      <path d="M5 7.5c3 2.5 11 2.5 14 0" fill="none" {...s} strokeWidth={1.2} />
      <circle cx="12" cy="13.5" r="3" fill="#ffc83d" {...s} strokeWidth={1.2} />
    </>
  ),
  lantern: (
    <>
      <path d="M12 2.5v2" {...s} />
      <rect x="8.5" y="4.5" width="7" height="2" rx="1" fill="#ffc83d" {...s} strokeWidth={1.2} />
      <ellipse cx="12" cy="12.5" rx="7" ry="6" fill="#ff6b6b" {...s} />
      <path d="M12 6.5c-2.5 1.5-2.5 10.5 0 12M12 6.5c2.5 1.5 2.5 10.5 0 12" fill="none" {...s} strokeWidth={1} />
      <rect x="8.5" y="18.3" width="7" height="2" rx="1" fill="#ffc83d" {...s} strokeWidth={1.2} />
      <path d="M12 20.3v2" stroke="#ffc83d" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  boat: (
    <>
      <path d="M2.5 13.5h19l-2.5 4.5a2 2 0 0 1-1.8 1H6.8a2 2 0 0 1-1.8-1z" fill="#12b5a5" {...s} />
      <path d="M2.5 13.5c-.8-1.5-.5-3 .5-4l1.5 1.5" fill="#12b5a5" {...s} />
      <circle cx="3.6" cy="10.2" r=".7" fill={O} />
      <path d="M7 13.5v-3M10.5 13.5v-3M14 13.5v-3M17.5 13.5v-3" {...s} strokeWidth={1.3} />
      <path d="M2 21.5c2-1 3-1 5 0s3 1 5 0 3-1 5 0 3 1 5 0" fill="none" stroke="#7fc8ff" strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  twinstars: (
    <>
      <path d={star5(7.5, 9, 5, 2.3)} fill="#ffc83d" {...s} strokeWidth={1.2} />
      <path d={star5(16.5, 15, 5, 2.3)} fill="#cdb8ff" {...s} strokeWidth={1.2} />
      <path d="M10.5 12.5c1 .5 2 1 3 .3" fill="none" stroke="#7fc8ff" strokeWidth={1.4} strokeLinecap="round" strokeDasharray="1 1.6" />
    </>
  ),
  mooncake: (
    <>
      <circle cx="12" cy="12" r="9" fill="#e0a052" {...s} />
      <circle cx="12" cy="12" r="5.8" fill="#f0bd73" {...s} strokeWidth={1.1} />
      <path d="M12 8.5v7M8.5 12h7M9.6 9.6l4.8 4.8M14.4 9.6l-4.8 4.8" stroke="#c07a3a" strokeWidth={1.1} strokeLinecap="round" />
    </>
  ),

  // ---- 季節 ----
  blossom: (
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="12" cy="6.8" rx="3.4" ry="4.4" fill="#ffc2d1" {...s} strokeWidth={1.2} transform={`rotate(${a} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="2.4" fill="#ffc83d" {...s} strokeWidth={1.2} />
    </>
  ),
  sun: (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M12 2.5v2.6" transform={`rotate(${a} 12 12)`} {...s} strokeWidth={1.8} />
      ))}
      <circle cx="12" cy="12" r="5.6" fill="#ffc83d" {...s} />
      <path d="M9.4 10a3 3 0 0 1 1.8-1.6" {...hi} />
    </>
  ),
  maple: (
    <>
      <path d="M12 2.5l1.6 4 2.4-1.2-.6 4.2 3.6-1.6-1 3 3 1-4.2 3 .8 2-4.4-.8.3 4.4h-3l.3-4.4-4.4.8.8-2-4.2-3 3-1-1-3 3.6 1.6L8 5.3l2.4 1.2z" fill="#ff8a4a" {...s} strokeWidth={1.2} />
      <path d="M12 21.5V11" {...s} strokeWidth={1.2} />
    </>
  ),
  snowflake: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#dff1ff" {...s} />
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 12 12)`}>
          <path d="M12 5v14M10 6.8l2 1.6 2-1.6M10 17.2l2-1.6 2 1.6" fill="none" stroke="#2b8fd6" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
    </>
  ),

  // ---- 生活情境 ----
  plane: (
    <>
      <path d="M21 3.5c-1-1-2.8-.5-4 .7l-3.5 3.5-8-2.2-1.8 1.8 6.5 3.6-3.4 3.4-2.6-.4-1.2 1.2 3.4 1.6 1.6 3.4 1.2-1.2-.4-2.6 3.4-3.4 3.6 6.5 1.8-1.8-2.2-8 3.5-3.5c1.2-1.2 1.7-3 .7-4z" fill="#7fc8ff" {...s} strokeWidth={1.3} />
    </>
  ),
  briefcase: (
    <>
      <rect x="3" y="7.5" width="18" height="12.5" rx="2.5" fill="#c07a3a" {...s} />
      <path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2" fill="none" {...s} />
      <path d="M3 12.5h18" {...s} strokeWidth={1.2} />
      <rect x="10.5" y="11.2" width="3" height="2.8" rx=".6" fill="#ffc83d" {...s} strokeWidth={1.1} />
    </>
  ),
  cutlery: (
    <>
      <circle cx="12" cy="12.5" r="7" fill="#fff" {...s} />
      <circle cx="12" cy="12.5" r="4.4" fill="#ffe7a0" {...s} strokeWidth={1.1} />
      <path d="M2.8 3.5v5.5M1.8 3.5v3.5a1 1 0 0 0 2 0V3.5M2.8 9v11.5" fill="none" {...s} strokeWidth={1.3} />
      <path d="M21.2 20.5V3.5c-1.4.8-2 2.6-2 4.5v5h2" fill="#c9d6e6" {...s} strokeWidth={1.3} />
    </>
  ),
  medkit: (
    <>
      <rect x="3" y="6.5" width="18" height="14" rx="3" fill="#fff" {...s} />
      <path d="M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5" fill="none" {...s} />
      <path d="M12 9.8v7.4M8.3 13.5h7.4" stroke="#ff6b6b" strokeWidth={2.6} strokeLinecap="round" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l-1 12.5H6z" fill="#ffb0a3" {...s} />
      <path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3" fill="none" {...s} />
      <path d="M7.5 17.5h9" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" opacity={0.8} />
    </>
  ),
  house: (
    <>
      <path d="M3.5 11L12 3.5l8.5 7.5" fill="none" {...s} strokeWidth={1.8} />
      <path d="M5.5 9.5v11h13v-11L12 4z" fill="#ffe7a0" {...s} />
      <rect x="10" y="14" width="4" height="6.5" rx="1" fill="#c07a3a" {...s} strokeWidth={1.2} />
      <rect x="7.3" y="11" width="2.6" height="2.6" rx=".5" fill="#7fc8ff" {...s} strokeWidth={1} />
    </>
  ),
  coin: (
    <>
      <ellipse cx="12" cy="17" rx="7.5" ry="3" fill="#e0a800" {...s} />
      <path d="M4.5 13v4M19.5 13v4" {...s} />
      <ellipse cx="12" cy="13" rx="7.5" ry="3" fill="#ffc83d" {...s} />
      <ellipse cx="12" cy="8" rx="7.5" ry="3" fill="#ffd966" {...s} />
      <path d="M4.5 8v5M19.5 8v5" {...s} />
      <path d="M9 7.5h3.5" {...hi} />
    </>
  ),
  train: (
    <>
      <rect x="5" y="3" width="14" height="15" rx="4" fill="#12b5a5" {...s} />
      <rect x="7.3" y="6" width="9.4" height="5" rx="1.5" fill="#dff1ff" {...s} strokeWidth={1.2} />
      <circle cx="8.8" cy="14.5" r="1.1" fill="#ffc83d" />
      <circle cx="15.2" cy="14.5" r="1.1" fill="#ffc83d" />
      <path d="M8 18l-2.5 3.5M16 18l2.5 3.5" {...s} />
    </>
  ),
};

/** 節日、季節、情境主題對應的圖示。 */
export const THEME_ICON: Record<string, string> = {
  'new-year': 'firework',
  valentine: 'heart',
  easter: 'egg',
  qingming: 'sprig',
  halloween: 'pumpkin',
  bonfire: 'flame',
  thanksgiving: 'pie',
  christmas: 'tree',
  'lunar-new-year': 'envelope',
  lantern: 'lantern',
  'dragon-boat': 'boat',
  qixi: 'twinstars',
  'mid-autumn': 'mooncake',
  spring: 'blossom',
  summer: 'sun',
  autumn: 'maple',
  winter: 'snowflake',
  travel: 'plane',
  work: 'briefcase',
  dining: 'cutlery',
  health: 'medkit',
  shopping: 'bag',
  housing: 'house',
  money: 'coin',
  transport: 'train',
};

export const ICON_NAMES = Object.keys(ICONS);

export function Icon(props: { name: string; size?: number; label?: string; className?: string }) {
  const size = props.size ?? 20;
  const body = ICONS[props.name];
  if (!body) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`icon ${props.className ?? ''}`}
      role={props.label ? 'img' : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : true}
    >
      {body}
    </svg>
  );
}
