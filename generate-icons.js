// Zero-dependency icon generator: renders a green rounded square with a white
// speech bubble and three dots, then writes PNGs at the sizes Chrome needs.
// Run: node generate-icons.js
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([len, name, data, crc]);
}

function encodePNG(w, h, rgba) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundRect(u, v, x0, y0, x1, y1, r) {
  if (u < x0 || u > x1 || v < y0 || v > y1) return false;
  const dx = Math.max(x0 + r - u, 0, u - (x1 - r));
  const dy = Math.max(y0 + r - v, 0, v - (y1 - r));
  return dx * dx + dy * dy <= r * r;
}

function inTriangle(u, v, ax, ay, bx, by, cx, cy) {
  const d1 = (u - bx) * (ay - by) - (ax - bx) * (v - by);
  const d2 = (u - cx) * (by - cy) - (bx - cx) * (v - cy);
  const d3 = (u - ax) * (cy - ay) - (cx - ax) * (v - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function inCircle(u, v, cx, cy, r) {
  return (u - cx) * (u - cx) + (v - cy) * (v - cy) <= r * r;
}

function sample(u, v) {
  // Returns premultiplied [r, g, b, a] in 0..1
  const bg = inRoundRect(u, v, 0.02, 0.02, 0.98, 0.98, 0.23);
  if (!bg) return [0, 0, 0, 0];

  // Background vertical gradient (#1fc08f -> #0a7a5c)
  const t = Math.min(1, Math.max(0, (v - 0.02) / 0.96));
  let r = 0.12 + (0.055 - 0.12) * t;
  let g = 0.75 + (0.48 - 0.75) * t;
  let b = 0.56 + (0.36 - 0.56) * t;

  // White speech bubble with a little tail.
  const bubble =
    inRoundRect(u, v, 0.18, 0.22, 0.82, 0.64, 0.13) ||
    inTriangle(u, v, 0.32, 0.60, 0.27, 0.80, 0.48, 0.62);
  if (bubble) {
    r = 1;
    g = 1;
    b = 1;
  }

  // Three brand-green dots inside the bubble.
  const dotColor = [0.04, 0.48, 0.36];
  for (const cx of [0.345, 0.5, 0.655]) {
    if (inCircle(u, v, cx, 0.43, 0.048)) {
      [r, g, b] = dotColor;
      break;
    }
  }

  return [r, g, b, 1];
}

function render(size) {
  const S = 4;
  const W = size * S;
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const u = (x * S + sx + 0.5) / W;
          const v = (y * S + sy + 0.5) / W;
          const [r, g, b, a] = sample(u, v);
          ar += r * a;
          ag += g * a;
          ab += b * a;
          aa += a;
        }
      }
      const n = S * S;
      const alpha = aa / n;
      const i = (y * size + x) * 4;
      if (alpha > 0) {
        out[i] = Math.round((ar / aa) * 255);
        out[i + 1] = Math.round((ag / aa) * 255);
        out[i + 2] = Math.round((ab / aa) * 255);
        out[i + 3] = Math.round(alpha * 255);
      }
    }
  }
  return encodePNG(size, size, out);
}

const dir = path.join(__dirname, 'icons');
fs.mkdirSync(dir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(dir, `icon${size}.png`), render(size));
  console.log(`icons/icon${size}.png`);
}
