// 자세 판정 결과를 영상 위에 그리기: 뼈대(초록·주황·빨강), 바른 자리(초록 점선)와 화살표
import { J, BONES, DEG } from './joints.js';
import { line, dot, COLOR, byLevel } from './draw.js';

export function indexAt(frames, t) {
  let [a, b] = [0, frames.length - 1];
  while (a < b) { const m = (a + b) >> 1; if (frames[m].t < t) a = m + 1; else b = m; }
  return a > 0 && t - frames[a - 1].t < frames[a].t - t ? a - 1 : a;
}
// 그 시각의 관절. 두 장 사이를 이어서 뼈대가 영상과 같이 부드럽게 움직이게
export function frameAt(frames, t) {
  if (!frames.length) return null;
  let b = indexAt(frames, t);
  if (frames[b].t < t && b < frames.length - 1) b++;
  const a = Math.max(0, b - 1);
  const [p, q] = [frames[a], frames[b]];
  if (q.t - p.t > 0.7 || t < p.t - 0.3 || t > q.t + 0.3) return Math.abs(p.t - t) < 0.2 ? p : Math.abs(q.t - t) < 0.2 ? q : null;
  const k = q.t === p.t ? 0 : Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t)));
  return { ...p, t, lm: p.lm.map((x, i) => ({ x: x.x + (q.lm[i].x - x.x) * k, y: x.y + (q.lm[i].y - x.y) * k, z: x.z, v: Math.min(x.v, q.lm[i].v) })) };
}

// 그 시각에 틀린 것들: { rep(몇 번째 횟수인지, 없으면 null), found }
export function wrongAt(res, t) {
  const n = res.reps.findIndex((x) => t >= x.t0 - 0.05 && t <= x.t1 + 0.05);
  if (n < 0) return { rep: null, found: [] };
  const i = indexAt(res.frames, t);
  const found = res.reps[n].found.filter((f) => (f.k
    ? f.dir * res.X.M[f.k][i] > f.dir * f.warn // 기준을 넘은 동안
    : Math.abs(res.frames[i].t - res.frames[f.i].t) < 0.4));
  return { rep: n, found: found.sort((a, b) => b.level - a.level) };
}

// ---------- 바른 자리 ----------
const P = (x, y) => ({ x, y });
const plus = (a, dx, dy) => P(a.x + dx, a.y + dy);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a, b, r) => { const n = gap(a, b) || 1; return P(a.x + ((b.x - a.x) / n) * r, a.y + ((b.y - a.y) / n) * r); };
const middle = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
const onLine = (a, b, x) => P(x, a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1e-6));

// 돌려주는 값: { lines: [[점, 점], ...], arrow: [지금 자리, 바른 자리] } (없으면 null)
export function ghostOf(res, issue) {
  const { X, frames, reps, spec } = res;
  const { i, rep, v } = issue.worst;
  const [kind, arg] = issue.ghost || [];
  if (!kind) return null;
  const { d, T, s } = X;
  const leg = X.legs[i];
  const f = frames[i];
  const at = (n, side = s) => f.lm[J[n + side]];
  const [sh, el, wr, hip, kn, an, he, toe] = [at('shoulder'), at('elbow'), at('wrist'), at('hip'), at('knee', leg), at('ankle', leg), at('heel', leg), at('toe', leg)];
  const hipL = at('hip', leg);
  const [ua, fa, th, sn, tr] = [gap(sh, el), gap(el, wr), gap(hipL, kn), gap(kn, an), gap(sh, hip)];
  const val = (k) => X.M[k][i];
  const start = reps[rep]?.a ?? i;
  const trunk = (deg) => { const q = plus(hip, d * tr * Math.sin(deg / DEG), -tr * Math.cos(deg / DEG)); return { lines: [[hip, q]], arrow: [sh, q] }; };
  // 팔꿈치 각이 deg 일 때 어깨와 손 사이 거리
  const reach = (deg) => Math.sqrt(ua * ua + fa * fa - 2 * ua * fa * Math.cos(deg / DEG));
  const hand = (r) => { // 손이 붙어 있는 운동은 몸이, 아니면 손이 움직임
    if (spec.fixedHand) { const q = toward(wr, sh, r); return { lines: [[wr, q]], arrow: [sh, q] }; }
    const q = toward(sh, wr, r);
    return { lines: [[sh, q]], arrow: [wr, q] };
  };
  // 관절 b 를 중심으로 끝점 c 를 돌려서 a-b-c 각도가 deg 가 되게 (지금 굽힌 쪽으로)
  const bend = (a, b, c, deg) => {
    const base = Math.atan2(a.y - b.y, a.x - b.x);
    const now = Math.atan2(c.y - b.y, c.x - b.x);
    const sign = Math.sin(now - base) >= 0 ? 1 : -1;
    const q = plus(b, gap(b, c) * Math.cos(base + (sign * deg) / DEG), gap(b, c) * Math.sin(base + (sign * deg) / DEG));
    return { lines: [[b, q]], arrow: [c, q] };
  };
  const hipTo = (q) => { const up = P(q.x + sh.x - hipL.x, q.y + sh.y - hipL.y); return { lines: [[kn, q], [q, up]], arrow: [hipL, q] }; };
  const [l, r] = ['L', 'R'].map((side) => ({ sh: at('shoulder', side), el: at('elbow', side), wr: at('wrist', side), hip: at('hip', side), kn: at('knee', side), an: at('ankle', side) }));
  const kinds = {
    trunk: () => trunk(arg === 'base' ? val('trunk') - v : arg === 'start' ? X.M.trunk[start] : arg),
    sit: () => { const flat = Math.min(1, Math.abs(kn.x - hipL.x) / Math.max(0.02, Math.sqrt(Math.max(0, th * th - (kn.y - hipL.y) ** 2)))); return hipTo(plus(kn, -d * X.thigh * Math.max(0.6, flat), 0)); },
    sitF: () => { const y = (l.kn.y + r.kn.y) / 2; const m = middle(l.hip, r.hip); return { lines: [[P(Math.min(l.kn.x, r.kn.x) - T * 0.25, y), P(Math.max(l.kn.x, r.kn.x) + T * 0.25, y)]], arrow: [m, P(m.x, y)] }; },
    hipUp: () => hipTo(plus(kn, -d * th * 0.92, -th * 0.38)),
    heel: () => ({ lines: [[toe, P(he.x, toe.y)]], arrow: [he, P(he.x, toe.y)] }),
    knees: () => { const out = [l, r].map((q) => { const o = q === l ? r : l; const w = Math.sign(q.an.x - o.an.x) || 1; const x = Math.abs(q.kn.x - o.kn.x) < Math.abs(q.an.x - o.an.x) ? q.an.x + w * T * 0.04 : q.kn.x; return { q, g: P(x, q.kn.y), far: Math.abs(x - q.kn.x) }; }); const w = out[0].far > out[1].far ? out[0] : out[1]; return { lines: out.flatMap(({ q, g }) => [[q.hip, g], [g, q.an]]), arrow: [w.q.kn, w.g] }; },
    center: () => { const [a, h] = [middle(l.an, r.an), middle(l.hip, r.hip)]; return { lines: [[a, P(a.x, middle(l.sh, r.sh).y)]], arrow: [h, P(a.x, h.y)] }; },
    shin: () => { const q = plus(an, d * sn * Math.sin(arg / DEG), -sn * Math.cos(arg / DEG)); return { lines: [[an, q]], arrow: [kn, q] }; },
    knee: () => bend(hipL, kn, an, arg),
    stand: () => { const h = plus(an, 0, -(th + sn)); const q = plus(h, 0, -tr); return { lines: [[an, h], [h, q]], arrow: [sh, q] }; },
    rdl: () => { const k = plus(an, 0, -sn); const h = plus(k, -d * th * 0.5, -th * 0.86); return { lines: [[an, k], [k, h]], arrow: [kn, k] }; },
    bar: () => { const x = an.x + (toe.x - an.x) * 0.35 + d * T * 0.12; return { lines: [[P(x, sh.y), P(x, an.y)]], arrow: [wr, P(x, wr.y)] }; },
    long: () => { const q = toward(hip, an.v > 0.4 ? an : kn, -tr); return { lines: [[an.v > 0.4 ? an : kn, hip], [hip, q]], arrow: [sh, q] }; },
    bridge: () => { const q = onLine(sh, kn, hip.x); return { lines: [[sh, q], [q, kn]], arrow: [hip, q] }; },
    line: () => { const e = an.v > 0.4 ? an : kn; const q = onLine(sh, e, hip.x); return { lines: [[sh, q], [q, e]], arrow: [hip, q] }; },
    // 파이크: 손과 발은 그대로 두고 엉덩이가 더 높이 있는 자리
    hipHigh: () => { const q = P((sh.x + an.x) / 2 - d * T * 0.1, Math.min(sh.y, an.y) - T * 0.92); return { lines: [[sh, q], [q, an]], arrow: [hip, q] }; },
    // 엉덩이를 어깨와 버티는 발(더 뒤에 있는 쪽)을 잇는 선까지
    hipDown: () => { const e = Math.abs(l.an.x - sh.x) > Math.abs(r.an.x - sh.x) ? l.an : r.an; const q = onLine(sh, e, hip.x); return { lines: [[sh, q], [q, e]], arrow: [hip, q] }; },
    armPlumb: () => { const q = P(wr.x, sh.y); return { lines: [[wr, q]], arrow: [sh, q] }; },
    hipBack: () => { const q = P(hip.x, X.M.hipY[start] * T); return { lines: [[sh, q]], arrow: [hip, q] }; },
    armOut: () => hand(reach(172)),
    armIn: () => hand(reach(arg)),
    fore: () => bend(sh, el, wr, arg),
    upper: () => { const a = Math.atan2(hip.y - sh.y, d * (hip.x - sh.x)) - arg / DEG; const q = plus(sh, d * ua * Math.cos(a), ua * Math.sin(a)); return { lines: [[sh, q]], arrow: [el, q] }; },
    upperBack: () => { const g = frames[start].lm; const q = plus(sh, g[J[`elbow${s}`]].x - g[J[`shoulder${s}`]].x, g[J[`elbow${s}`]].y - g[J[`shoulder${s}`]].y); return { lines: [[sh, q]], arrow: [el, q] }; },
    level: () => { const [hi, lo] = l.wr.y < r.wr.y ? [l.wr, r.wr] : [r.wr, l.wr]; return { lines: [[P(Math.min(hi.x, lo.x) - T * 0.2, hi.y), P(Math.max(hi.x, lo.x) + T * 0.2, hi.y)]], arrow: [lo, P(lo.x, hi.y)] }; },
    chin: () => { const y = Math.max(l.wr.y, r.wr.y); const n = f.lm[J.nose]; return { lines: [[P(Math.min(l.wr.x, r.wr.x) - T * 0.2, y), P(Math.max(l.wr.x, r.wr.x) + T * 0.2, y)]], arrow: [P(n.x, n.y), P(n.x, y - T * 0.05)] }; },
    plumb: () => { const w = middle(l.wr, r.wr); return { lines: [[w, P(w.x, hip.y + T * 0.5)]], arrow: [hip, P(w.x, hip.y)] }; },
    handTo: () => { const q = P(wr.x, sh.y - arg * T); return { lines: [[P(sh.x - d * T * 0.3, q.y), P(wr.x + d * T * 0.3, q.y)]], arrow: [wr, q] }; },
    handNear: () => { const q = P(sh.x + d * T * 0.35, wr.y); return { lines: [[sh, q]], arrow: [wr, q] }; },
    raise: () => { const q = [l, r].map((a) => { const w = Math.sign(a.sh.x - (a === l ? r : l).sh.x) || 1; return { a, g: P(a.sh.x + w * gap(a.sh, a.wr), a.sh.y) }; }); const w = Math.abs(q[0].a.wr.y - q[0].g.y) > Math.abs(q[1].a.wr.y - q[1].g.y) ? q[0] : q[1]; return { lines: q.map(({ a, g }) => [a.sh, g]), arrow: [w.a.wr, w.g] }; },
    raiseF: () => { const q = plus(sh, d * gap(sh, wr), 0); return { lines: [[sh, q]], arrow: [wr, q] }; },
    thighUp: () => { const q = plus(hipL, d * th, 0); return { lines: [[hipL, q]], arrow: [kn, q] }; },
    // 등: 윤곽의 양 끝을 이은 곧은 선. 가장 많이 솟은 데서 그 선으로 화살표
    back: () => {
      const q = res.backs?.length && [...res.backs].sort((a, b) => Math.abs(a.t - issue.worst.t) - Math.abs(b.t - issue.worst.t))[0];
      if (!q) return null;
      const [a, b] = q.chord;
      const n = gap(a, b);
      const off = (p) => ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / n;
      const top = [...q.pts].sort((x, y) => Math.abs(off(y)) - Math.abs(off(x)))[0];
      const k = ((top.x - a.x) * (b.x - a.x) + (top.y - a.y) * (b.y - a.y)) / (n * n);
      return { lines: [[a, b]], arrow: [top, P(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k)], shape: q.pts };
    },
    legLong: () => { const q = middle(hipL, an); return { lines: [[hipL, an]], arrow: [kn, q] }; },
  };
  return kinds[kind]();
}

// ---------- 그리기 ----------
const GROUP = (a) => { const n = a.replace(/[LR]$/, ''); return n; };
const partOf = (a, b) => {
  const k = [GROUP(a), GROUP(b)].sort().join('-');
  return { 'elbow-shoulder': 'upper', 'elbow-wrist': 'fore', 'hip-knee': 'thigh', 'ankle-knee': 'shin', 'hip-shoulder': 'trunk', 'shoulder-shoulder': 'trunk', 'hip-hip': 'trunk' }[k] || 'foot';
};
// found: 지금 틀린 것들 [{ id, level }], parts: id → 칠할 곳
export function drawBody(ctx, f, to, { u = 1, found = [], issues = [], X = null, alpha = 1, calm = false } = {}) {
  const lv = {};
  for (const w of found) for (const p of issues.find((x) => x.id === w.id)?.part || []) lv[p] = Math.max(lv[p] || 0, w.level);
  const side = X?.view === 'side';
  const near = X?.s;
  // 런지: 지금 앞에 나간 다리만 칠함
  const ahead = X?.legOnly && (X.d * (f.lm[J.ankleL].x - f.lm[J.ankleR].x) > 0 ? 'L' : 'R');
  for (const pass of [0, 1]) { // 카메라에서 먼 쪽을 먼저, 흐리게
    for (const [a, b] of BONES) {
      const [p, q] = [f.lm[J[a]], f.lm[J[b]]];
      const far = side && !(a.endsWith(near) || b.endsWith(near));
      if ((far ? 0 : 1) !== pass || Math.min(p.v, q.v) < 0.35) continue;
      const part = partOf(a, b);
      const one = X && (part === 'thigh' || part === 'shin' || part === 'foot') ? ahead : X?.armOnly;
      const level = one && !a.endsWith(one) ? 0 : lv[part] || 0;
      ctx.globalAlpha = alpha * (far ? 0.4 : 1);
      line(ctx, to(p), to(q), level ? byLevel(level) : calm ? COLOR.white : COLOR.ok, (level ? 7 : 4.5) * u);
    }
  }
  ctx.globalAlpha = alpha;
  for (const n of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) for (const s of ['L', 'R']) { const p = f.lm[J[n + s]]; if (p.v >= 0.35 && (!side || s === near)) dot(ctx, to(p), 4.2 * u, '#fff'); }
  ctx.globalAlpha = 1;
}
export function drawGhost(ctx, g, to, u = 1) {
  if (!g) return;
  g.shape?.forEach((p, i, l) => { if (i) line(ctx, to(l[i - 1]), to(p), COLOR.bad, 4 * u); });
  for (const [a, b] of g.lines) { line(ctx, to(a), to(b), 'rgba(0,0,0,.4)', 7 * u, [11 * u, 9 * u]); line(ctx, to(a), to(b), COLOR.ok, 4 * u, [11 * u, 9 * u]); }
  const [a, b] = g.arrow.map(to);
  const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (n < 12 * u) return;
  const [cx, cy] = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
  const head = Math.min(16 * u, n * 0.5);
  const tip = [b[0], b[1]];
  line(ctx, [a[0] + cx * 7 * u, a[1] + cy * 7 * u], [tip[0] - cx * head * 0.7, tip[1] - cy * head * 0.7], '#fff', 3.6 * u);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.lineWidth = 1.5 * u;
  ctx.beginPath();
  ctx.moveTo(...tip);
  ctx.lineTo(tip[0] - cx * head - cy * head * 0.55, tip[1] - cy * head + cx * head * 0.55);
  ctx.lineTo(tip[0] - cx * head + cy * head * 0.55, tip[1] - cy * head - cx * head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
