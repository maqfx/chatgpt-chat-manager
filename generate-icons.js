// Zero-dependency icon generator: renders a deep evergreen rounded square with
// a lime chat bubble and two message lines, then writes the PNG sizes Chrome needs.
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

function sample(u, v) {
  // Returns premultiplied [r, g, b, a] in 0..1
  const bg = inRoundRect(u, v, 0, 0, 1, 1, 0.225);
  if (!bg) return [0, 0, 0, 0];

  // Deep evergreen backdrop with a soft top-left lift.
  let r = 0.098 + (0.043 - 0.098) * v;
  let g = 0.155 + (0.068 - 0.155) * v;
  let b = 0.128 + (0.056 - 0.128) * v;
  const glow = Math.max(0, 1 - Math.hypot(u - 0.1, v - 0.04) / 0.72) * 0.055;
  r += glow;
  g += glow * 1.15;
  b += glow * 0.9;

  const bubble =
    inRoundRect(u, v, 0.16, 0.19, 0.84, 0.68, 0.155) ||
    inTriangle(u, v, 0.31, 0.61, 0.275, 0.835, 0.51, 0.645);

  if (bubble) {
    // Lime speech bubble.
    const t = Math.min(1, Math.max(0, (v - 0.19) / 0.65));
    r = 0.82 + (0.565 - 0.82) * t;
    g = 0.965 + (0.875 - 0.965) * t;
    b = 0.47 + (0.335 - 0.47) * t;

    // Two crisp message lines inside the bubble.
    const lineOne = inRoundRect(u, v, 0.285, 0.295, 0.715, 0.375, 0.04);
    const lineTwo = inRoundRect(u, v, 0.285, 0.44, 0.585, 0.52, 0.04);
    if (lineOne || lineTwo) {
      r = 0.055;
      g = 0.098;
      b = 0.082;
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
