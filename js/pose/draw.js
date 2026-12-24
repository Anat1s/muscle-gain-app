// 사진·영상 위에 뼈대와 자세 선 그리기. to(점) → [x, y] 화면 위치, u: 선 굵기 기준
import { BONES, get, midOf, mid } from './joints.js';

export const COLOR = { ok: '#4fd18b', warn: '#ffb020', bad: '#ff4d52', white: 'rgba(255,255,255,.92)', dim: 'rgba(255,255,255,.45)' };
export const byLevel = (n) => [COLOR.ok, COLOR.warn, COLOR.bad][n] || COLOR.ok;

export function line(ctx, a, b, color, w, dash = null) {
  ctx.setLineDash(dash || []);
  // 밝은 옷이나 배경 위에서도 보이게 어두운 테두리를 먼저
  for (const [c, k] of dash ? [[color, 1]] : [['rgba(0,0,0,.45)', 1.9], [color, 1]]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w * k;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}
export function dot(ctx, p, r, color) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = r * 0.45;
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.stroke();
}
export function tag(ctx, x, y, text, color, u, align = 'left') {
  ctx.font = `700 ${Math.round(15 * u)}px Pretendard, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 14 * u;
  const h = 24 * u;
  const max = ctx.canvas.width / (ctx.getTransform().a || 1);
  const left = Math.max(4 * u, Math.min(max - w - 4 * u, align === 'right' ? x - w : align === 'center' ? x - w / 2 : x));
  ctx.fillStyle = 'rgba(10,11,14,.82)';
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, left + 7 * u, y + u);
}

// colorOf(뼈 이름) → 색 (없으면 그리지 않음)
export function skeleton(ctx, f, to, { u = 1, colorOf = () => COLOR.ok, alpha = 1, dots = true, dash = null } = {}) {
  ctx.globalAlpha = alpha;
  for (const [a, b] of BONES) {
    const [p, q] = [get(f, a), get(f, b)];
    if (Math.min(p.v, q.v) < 0.35) continue;
    const c = colorOf(a, b);
    if (c) line(ctx, to(p), to(q), c, 4.5 * u, dash);
  }
  if (dots) {
    for (const n of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) for (const s of ['L', 'R']) { const p = get(f, n + s); if (p.v >= 0.35) dot(ctx, to(p), 4.2 * u, '#fff'); }
  }
  ctx.globalAlpha = 1;
}

// 체형 분석 결과 선: 정면·뒤(어깨선, 골반선, 다리), 옆(귀-어깨-골반-무릎-발목)
export function posture(ctx, f, view, items, to, u) {
  const it = (id) => items.find((x) => x.id === id);
  const col = (id) => byLevel(it(id)?.level ?? 0);
  const label = { L: '왼쪽', R: '오른쪽' };
  if (view === 'front' || view === 'back') {
    const [s, a] = [midOf(f, 'shoulder'), midOf(f, 'ankle')];
    const k = (0.06 - s.y) / (a.y - s.y);
    line(ctx, to(a), to({ x: s.x + (a.x - s.x) * k, y: 0.06 }), COLOR.dim, 1.6 * u, [6 * u, 6 * u]);
    const bar = (id, name, ext, text) => {
      if (!it(id)) return;
      const [l, r] = [get(f, `${name}L`), get(f, `${name}R`)];
      const [p, q] = l.x < r.x ? [l, r] : [r, l];
      const dx = (q.x - p.x) * ext;
      const dy = (q.y - p.y) * ext;
      const [e1, e2] = [{ x: p.x - dx, y: p.y - dy }, { x: q.x + dx, y: q.y + dy }];
      line(ctx, to(e1), to(e2), col(id), 3.6 * u);
      dot(ctx, to(p), 4.6 * u, '#fff'); dot(ctx, to(q), 4.6 * u, '#fff');
      if (it(id).level) { const [x, y] = to(e2); tag(ctx, x + 4 * u, y, `${text} ${label[it(id).value > 0 ? 'L' : 'R']} 높음`, col(id), u); }
    };
    for (const sd of ['L', 'R']) {
      const [h, n, k2] = ['hip', 'knee', 'ankle'].map((x) => to(get(f, x + sd)));
      line(ctx, h, n, col('knees'), 3.2 * u); line(ctx, n, k2, col('knees'), 3.2 * u);
      dot(ctx, n, 4.6 * u, '#fff'); dot(ctx, k2, 4 * u, '#fff');
    }
    if (it('knees')?.level) { const [x, y] = to(mid(get(f, 'kneeL'), get(f, 'kneeR'))); tag(ctx, x, y + 26 * u, it('knees').value > 0 ? 'X자' : 'O자', col('knees'), u, 'center'); }
    bar('shoulder', 'shoulder', 0.28, '어깨');
    bar('pelvis', 'hip', 0.6, '골반');
    if (view === 'front') bar('head', 'ear', 0.35, '머리');
    return;
  }
  const sd = view === 'left' ? 'L' : 'R';
  const p = Object.fromEntries(['ear', 'shoulder', 'hip', 'knee', 'ankle'].map((n) => [n, get(f, n + sd)]));
  line(ctx, to(p.ankle), to({ x: p.ankle.x, y: 0.04 }), COLOR.dim, 1.6 * u, [6 * u, 6 * u]);
  // 바르게 섰을 때 귀가 있을 자리
  if (it('neck')?.level) line(ctx, to(p.shoulder), to({ x: p.shoulder.x, y: p.ear.y }), COLOR.white, 2 * u, [4 * u, 5 * u]);
  line(ctx, to(p.shoulder), to(p.ear), col('neck'), 4 * u);
  line(ctx, to(p.hip), to(p.shoulder), col('trunk'), 4 * u);
  line(ctx, to(p.hip), to(p.knee), col('kneeBack'), 4 * u);
  line(ctx, to(p.knee), to(p.ankle), col('kneeBack'), 4 * u);
  Object.values(p).forEach((q) => dot(ctx, to(q), 4.8 * u, '#fff'));
  const d = view === 'left' ? -1 : 1;
  const put = (id, q, text) => { if (it(id)?.level) { const [x, y] = to(q); tag(ctx, x + d * 14 * u, y, text, col(id), u, d < 0 ? 'right' : 'left'); } };
  put('neck', p.ear, `거북목 ${Math.round(it('neck')?.value)}°`);
  put('trunk', mid(p.shoulder, p.hip), it('trunk')?.value < 0 ? '뒤로 기댐' : '앞으로 숙음');
  put('kneeBack', p.knee, '무릎 뒤로 밀림');
  const l = it('lumbar');
  if (l?.at) {
    const [a, b] = [to({ x: l.at.x, y: l.at.y }), to({ x: l.at.wall, y: l.at.y })];
    line(ctx, a, b, col('lumbar'), 3 * u);
    if (l.level) tag(ctx, b[0] - d * 6 * u, b[1], `허리 틈 ${l.value}cm`, col('lumbar'), u, d < 0 ? 'left' : 'right');
  }
}
