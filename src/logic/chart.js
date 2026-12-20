// Weekly chart as a hand-made SVG: bars are episodes logged, shaded by the week's worst severity.
import { raw } from '../utils/html.js';

const FILL = ['#d9d9d9', '#c7dcef', '#8fb8de', '#f2b24a', '#e0682f', '#b3261e'];

export function chartSvg(stats, { width = 680, height = 170 } = {}) {
  const b = stats.buckets;
  if (!b.length) return raw('');
  const padL = 26, padB = 30, padT = 12, padR = 6;
  const h = height - padT - padB;
  const maxN = Math.max(3, ...b.map((x) => x.n));
  const bw = (width - padL - padR) / b.length;
  const y = (v) => padT + h - (v / maxN) * h;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="Episodes per week">`];
  const step = maxN > 24 ? 10 : maxN > 12 ? 4 : maxN > 6 ? 2 : 1;
  for (let t = 0; t <= maxN; t += step) {
    out.push(`<line x1="${padL}" x2="${width - padR}" y1="${y(t)}" y2="${y(t)}" stroke="#e5e5e5"/><text x="${padL - 4}" y="${y(t) + 3}" font-size="9" text-anchor="end" fill="#555">${t}</text>`);
  }
  const every = Math.ceil(b.length / 14);
  b.forEach((x, i) => {
    const wide = Math.min(bw * 0.76, 60);
    const x0 = padL + i * bw + (bw - wide) / 2;
    if (x.n) out.push(`<rect x="${x0}" y="${y(x.n)}" width="${wide}" height="${y(0) - y(x.n)}" fill="${FILL[x.max || 0]}" stroke="#333" stroke-width=".5"/>`);
    if (x.n && bw > 14) out.push(`<text x="${x0 + wide / 2}" y="${y(x.n) - 2}" font-size="8" text-anchor="middle" fill="#222">${x.max}</text>`);
    if (i % every === 0) out.push(`<text x="${x0 + wide / 2}" y="${height - padB + 12}" font-size="9" text-anchor="middle" fill="#555">${Number(x.week.slice(5, 7))}/${Number(x.week.slice(8))}</text>`);
  });
  out.push(`<text x="${padL}" y="${height - 4}" font-size="9" fill="#555">Week starting (Mon). Bar = episodes logged; number on bar = worst severity that week.</text></svg>`);
  return raw(out.join(''));
}
