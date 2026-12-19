// 產生 PWA 圖示：天藍到青綠的漸層底、金黃色粗體「DE」加深藍描邊（與 public/icon.svg 同一個設計）。
// 用距離函數畫圖形，每個像素取 4×4 次樣本做反鋸齒。只需要在改圖示時執行一次：node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

// ---- 圖形（座標以 512 為基準） ----
const box = (x, y, x0, y0, x1, y1) => {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const dx = Math.abs(x - cx) - hw, dy = Math.abs(y - cy) - hh;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
};
const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
const roundRect = (x, y, x0, y0, x1, y1, r) => box(x, y, x0 + r, y0 + r, x1 - r, y1 - r) - r;

function letters(x, y) {
  const dOuter = Math.min(box(x, y, 96, 156, 156, 356), Math.max(circle(x, y, 156, 256, 100), 156 - x));
  const dHole = Math.min(box(x, y, 140, 200, 156, 312), Math.max(circle(x, y, 156, 256, 56), 156 - x));
  const D = Math.max(dOuter, -dHole);
  const E = Math.min(
    box(x, y, 268, 156, 312, 356),
    box(x, y, 268, 156, 416, 200),
    box(x, y, 268, 234, 400, 278),
    box(x, y, 268, 312, 416, 356),
  );
  return Math.min(D, E);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const SKY = [0x4f, 0xc3, 0xf7], TEAL = [0x12, 0xb5, 0xa5], NAVY = [0x23, 0x32, 0x4a];
const GOLD = [0xff, 0xc8, 0x3d], GOLD_LIGHT = [0xff, 0xe8, 0x9a], WHITE = [255, 255, 255];

/** 回傳 [r,g,b,a]（0–1 的 a）。full=true 時填滿整個方形並把內容縮小（maskable 圖示的安全區）。 */
function sample(X, Y, full) {
  let x = X, y = Y;
  if (full) { x = 256 + (X - 256) / 0.8; y = 256 + (Y - 256) / 0.8; }
  if (!full && roundRect(X, Y, 0, 0, 512, 512, 112) > 0) return [0, 0, 0, 0];
  let c = mix(SKY, TEAL, Math.min(1, Math.max(0, Y / 512)));
  // 雷達般的淡白色圓環
  const ring = Math.abs(circle(x, y, 256, 256, 206)) - 7;
  if (ring < 0) c = mix(c, WHITE, 0.35);
  const ring2 = Math.abs(circle(x, y, 256, 256, 236)) - 3;
  if (ring2 < 0) c = mix(c, WHITE, 0.2);
  if (letters(x, y - 16) < 16) c = mix(c, [0x12, 0x1c, 0x2c], 0.55); // 陰影
  const L = letters(x, y);
  if (L < 16) c = NAVY; // 描邊
  if (L < 0) c = mix(GOLD_LIGHT, GOLD, Math.min(1, Math.max(0, (y - 156) / 120))); // 字
  return [...c, 1];
}

function icon(size, full) {
  const s = size / 512, N = 4;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
        const [cr, cg, cb, ca] = sample((px + (sx + 0.5) / N) / s, (py + (sy + 0.5) / N) / s, full);
        r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
      }
      const o = py * (size * 4 + 1) + 1 + px * 4;
      if (a > 0) { raw[o] = Math.round(r / a); raw[o + 1] = Math.round(g / a); raw[o + 2] = Math.round(b / a); }
      raw[o + 3] = Math.round((a / (N * N)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = (name, buf) => writeFileSync(new URL(`../public/${name}`, import.meta.url), buf);
out('icon-192.png', icon(192, false));
out('icon-512.png', icon(512, false));
out('icon-maskable-512.png', icon(512, true));
out('apple-touch-icon.png', icon(180, true));
console.log('icons written');
