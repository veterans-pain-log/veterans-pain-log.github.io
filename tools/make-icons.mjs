// Draws the PNG icons from the same shapes as icons/icon.svg. Run: node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const NAVY = [31, 58, 95], WHITE = [255, 255, 255], RED = [200, 68, 58];
const SHAPES = [[96, 112, 320, 300, 24, WHITE], [96, 112, 320, 64, 24, RED], [96, 150, 320, 26, 0, RED],
  [136, 330, 40, 50, 6, NAVY], [196, 290, 40, 90, 6, NAVY], [256, 250, 40, 130, 6, NAVY], [316, 214, 40, 166, 6, NAVY]];
const inside = (x, y, [l, t, w, h, r]) => {
  if (x < l || y < t || x >= l + w || y >= t + h) return false;
  const dx = Math.max(l + r - x, x - (l + w - r), 0), dy = Math.max(t + r - y, y - (t + h - r), 0);
  return dx * dx + dy * dy <= r * r;
};
function png(size, { round, scale }) {
  const S = 4, rows = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let px = 0; px < size; px++) {
      const c = [0, 0, 0, 0];
      for (let i = 0; i < S * S; i++) {
        const X = ((px + ((i % S) + 0.5) / S) / size) * 512, Y = ((py + (Math.floor(i / S) + 0.5) / S) / size) * 512;
        if (!inside(X, Y, [0, 0, 512, 512, round])) continue;
        const x = (X - 256) / scale + 256, y = (Y - 262 + 6) / scale + 262 - 6 / scale;
        const hit = SHAPES.findLast((s) => inside(x, y, s));
        const col = hit ? hit[5] : NAVY;
        for (let k = 0; k < 3; k++) c[k] += col[k];
        c[3] += 1;
      }
      for (let k = 0; k < 3; k++) row[1 + px * 4 + k] = c[3] ? Math.round(c[k] / c[3]) : 0;
      row[1 + px * 4 + 3] = Math.round((c[3] / (S * S)) * 255);
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const dir = new URL('../icons/', import.meta.url);
writeFileSync(new URL('icon-192.png', dir), png(192, { round: 96, scale: 1 }));
writeFileSync(new URL('icon-512.png', dir), png(512, { round: 96, scale: 1 }));
writeFileSync(new URL('maskable-512.png', dir), png(512, { round: 0, scale: 0.8 }));
writeFileSync(new URL('apple-180.png', dir), png(180, { round: 0, scale: 1 }));
