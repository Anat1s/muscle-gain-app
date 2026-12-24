// 간단한 SVG 차트 (외부 라이브러리 없이)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function niceRange(min, max, pad = 0.1) {
  if (min === max) { min -= 1; max += 1; }
  const p = (max - min) * pad;
  return [min - p, max + p];
}

// 선 그래프: series [{points:[{x(0..1), y}], color, width, dots, dash}]
export function lineChart({ series, labels = [], yFmt = (v) => v.toFixed(1), height = 180, band = null }) {
  const W = 340;
  const H = height;
  const L = 36;
  const R = 8;
  const T = 10;
  const B = 22;
  const all = series.flatMap((s) => s.points.map((p) => p.y));
  if (band) all.push(band[0], band[1]);
  if (!all.length) return '<div class="chart-empty">기록이 없어요</div>';
  const [y0, y1] = niceRange(Math.min(...all), Math.max(...all));
  const X = (x) => L + x * (W - L - R);
  const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 3; i++) {
    const v = y0 + ((y1 - y0) * i) / 3;
    g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 6}" y="${Y(v) + 3}" class="axis" text-anchor="end">${esc(yFmt(v))}</text>`;
  }
  if (band) g += `<rect x="${L}" width="${W - L - R}" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" class="band"/>`;
  // 양 끝 글자는 그래프 밖으로 잘리지 않게 안쪽으로 붙임
  const anchor = (x) => (x > 0.97 ? 'end' : x < 0.03 ? 'start' : 'middle');
  labels.forEach((l) => { g += `<text x="${X(l.x)}" y="${H - 6}" class="axis" text-anchor="${anchor(l.x)}">${esc(l.text)}</text>`; });
  for (const s of series) {
    if (!s.points.length) continue;
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
    if (s.dots) s.points.forEach((p) => { g += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="2.6" fill="${s.color}"/>`; });
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">${g}</svg>`;
}

// 막대 그래프: bars [{label, value, sub?}], target(선)
export function barChart({ bars, target = null, height = 170, fmt = (v) => Math.round(v), color = 'var(--red)' }) {
  const W = 340;
  const H = height;
  const L = 36;
  const R = 8;
  const T = 12;
  const B = 22;
  const max = Math.max(1, target || 0, ...bars.map((b) => b.value)) * 1.1;
  const bw = (W - L - R) / bars.length;
  const Y = (v) => T + (1 - v / max) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 3; i++) {
    const v = (max * i) / 3;
    g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 6}" y="${Y(v) + 3}" class="axis" text-anchor="end">${esc(fmt(v))}</text>`;
  }
  bars.forEach((b, i) => {
    const x = L + i * bw + bw * 0.18;
    const w = bw * 0.64;
    const y = Y(b.value);
    g += `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(0, H - B - y)}" rx="2" fill="${b.color || color}" opacity="${b.value ? 1 : 0.25}"/>`;
    if (b.label) g += `<text x="${x + w / 2}" y="${H - 6}" class="axis" text-anchor="middle">${esc(b.label)}</text>`;
  });
  if (target) g += `<line x1="${L}" x2="${W - R}" y1="${Y(target)}" y2="${Y(target)}" class="target"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">${g}</svg>`;
}
