// 운동 영상에서 횟수를 세고 자세를 판정 (화면과 무관한 순수 계산)
// 프레임: { t(초), aspect, lm: [{x, y, z, v}] (화면 높이 = 1, y 는 아래로), world?: [{x, y, z}] }
import { J, DEG, angle, midOf } from './joints.js';
import { facing } from './posture.js';
import { CHECKS, SPECS, wordsOf } from './form-rules.js';
import { backSeries } from './back.js';

const NEED = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
const median = (a) => { const s = a.filter((v) => !Number.isNaN(v)).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const quant = (a, q) => { const s = a.filter((v) => !Number.isNaN(v)).sort((x, y) => x - y); return s.length ? s[Math.round((s.length - 1) * q)] : NaN; };
export const specOf = (exId) => SPECS[exId] || null;

// 떨림 줄이기: 앞뒤 0.12초를 가중 평균 (멈춘 영상이라 앞뒤를 다 쓸 수 있음)
function smooth(t, v, sigma = 0.07) {
  const out = new Array(v.length).fill(NaN);
  for (let i = 0; i < v.length; i++) {
    let [s, w] = [0, 0];
    for (let j = i; j >= 0 && t[i] - t[j] < sigma * 2.6; j--) if (!Number.isNaN(v[j])) { const k = Math.exp(-(((t[i] - t[j]) / sigma) ** 2) / 2); s += v[j] * k; w += k; }
    for (let j = i + 1; j < v.length && t[j] - t[i] < sigma * 2.6; j++) if (!Number.isNaN(v[j])) { const k = Math.exp(-(((t[j] - t[i]) / sigma) ** 2) / 2); s += v[j] * k; w += k; }
    if (w > 0.5) out[i] = s / w;
  }
  return out;
}
export function clean(frames) {
  const list = frames.filter((f) => f?.lm).sort((a, b) => a.t - b.t).filter((f, i, a) => !i || f.t - a[i - 1].t > 0.001);
  const t = list.map((f) => f.t);
  const lm = list.map((f) => f.lm.map((p) => ({ ...p })));
  for (const k of Object.values(J)) {
    for (const c of ['x', 'y']) {
      const raw = list.map((f) => f.lm[k][c]);
      // 한 장만 크게 튄 것은 버림
      const med = raw.map((v, i) => median(raw.slice(Math.max(0, i - 1), i + 2)));
      smooth(t, med).forEach((v, i) => { lm[i][k][c] = v; });
    }
  }
  return list.map((f, i) => ({ ...f, lm: lm[i] }));
}

// ---------- 장면마다 재는 값 ----------
const deg = (y, x) => Math.atan2(y, x) * DEG;
const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const torsoOf = (f) => len(midOf(f, 'shoulder'), midOf(f, 'hip')) || 1;
const shoulderSpan = (f) => f.lm[J.shoulderL].x - f.lm[J.shoulderR].x;
function angle3(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const n = Math.hypot(...u) * Math.hypot(...v);
  return n ? Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / n))) * DEG : NaN;
}
// 옆에서 보이는 쪽(s)과 바라보는 방향(d: 화면 오른쪽 +1), 몸통 길이(T)를 정하고 값을 모두 계산
function measure(frames, spec) {
  // 어깨와 골반이 얼마나 넓게 보이는지: 정면이면 0.65쯤, 옆이면 0
  const shoulders = median(frames.map((f) => Math.abs(shoulderSpan(f)) / torsoOf(f)));
  const hips = median(frames.map((f) => (Math.abs(f.lm[J.hipL].x - f.lm[J.hipR].x) * 1.9) / torsoOf(f)));
  // 상체가 화면 옆으로 크게 숙여지면 옆에서 찍은 것. 이때는 원판에 가려 넓게 잡히기 쉬운 엉덩이 폭은 보지 않음
  const bends = quant(frames.map((f) => Math.abs(midOf(f, 'shoulder').x - midOf(f, 'hip').x) / torsoOf(f)), 0.88) > 0.5;
  const lean = bends && spec.view === 'side' ? shoulders : Math.max(shoulders, hips);
  // 권하는 방향 쪽으로 조금 너그럽게: 비스듬히 찍어도 볼 수 있는 것은 봄
  const side = lean < (spec.view === 'side' ? 0.54 : 0.42);
  const back = frames.filter((f) => shoulderSpan(f) < 0).length * 2 > frames.length;
  const view = spec.only || (side ? 'side' : back ? 'back' : 'front');
  const vis = (s) => frames.reduce((a, f) => a + NEED.reduce((b, n) => b + f.lm[J[n + s]].v, 0), 0);
  let s = vis('L') >= vis('R') ? 'L' : 'R';
  const at = (f, n, sd = s) => f.lm[J[n + sd]];
  const armAt = (f, sd) => ['shoulder', 'elbow', 'wrist'].map((n) => at(f, n, sd));
  const spread = (a) => quant(a, 0.92) - quant(a, 0.08);
  // 손이 어깨~엉덩이 선에서 떨어진 거리 (몸통 길이 = 1). 노를 젓듯 당기는 동작에서 팔꿈치 각도보다 잘 잡힘
  const offLine = (f, sd) => { const [a, h, q] = [at(f, 'shoulder', sd), at(f, 'hip', sd), at(f, 'wrist', sd)]; const l = len(a, h) || 1; return Math.abs((h.x - a.x) * (q.y - a.y) - (h.y - a.y) * (q.x - a.x)) / l / l; };
  if (spec.oneArm) {
    const move = (sd) => spread(frames.map((f) => (spec.signal[0] === 'handOff' ? offLine(f, sd) : angle(...armAt(f, sd)))));
    s = move('L') >= move('R') ? 'L' : 'R';
  }
  const d = median(frames.map(facing)) < 0 ? -1 : 1;
  // 몸통 길이. 누워서 발쪽에서 찍으면 몸통이 짧게 보이므로 어깨너비로도 어림
  const T = Math.max(quant(frames.map((f) => len(at(f, 'shoulder'), at(f, 'hip'))), 0.8), quant(frames.map((f) => Math.abs(shoulderSpan(f))), 0.8) * 1.25);
  // 런지는 앞다리를 봄. 좌우를 번갈아 하면 앞다리도 바뀌므로, 발이 앞뒤로 벌어질 때마다 다시 정함
  const legs = spec.frontLeg ? frontLegs(frames.map((f) => (d * (at(f, 'ankle', 'L').x - at(f, 'ankle', 'R').x)) / T), s) : frames.map(() => s);
  const leg = legs.filter((k) => k === 'L').length * 2 >= legs.length ? 'L' : 'R';
  // 팔이 옆모습 그대로 움직이는 운동(flat)에서 팔 마디가 갑자기 짧아 보이면, 몸에 겹쳐서 잘못 짚은 장면
  // 두 팔이 늘 같이 움직이는 운동('both')이면 그 순간만 반대쪽 팔을 보고, 아니면 버림
  const flat = side ? spec.flat : null;
  const usual = {};
  if (flat) for (const sd of ['L', 'R']) { const l = frames.map((f) => { const [a, e, q] = armAt(f, sd); return [len(a, e), len(e, q)]; }); usual[sd] = [0, 1].map((k) => quant(l.map((x) => x[k]), 0.9)); }
  const lost = (f, sd) => { const [a, e, q] = armAt(f, sd); return len(a, e) < usual[sd][0] * 0.62 || len(e, q) < usual[sd][1] * 0.45; };
  const armOf = (f) => {
    if (!flat || !lost(f, s)) return s;
    const other = s === 'L' ? 'R' : 'L';
    return flat === 'both' && !lost(f, other) ? other : null;
  };
  // 허벅지 기울기(0 = 바닥과 나란함)는 엉덩이와 무릎의 높이 차이로 잼. 비스듬히 찍거나 무릎을 벌려도 높이는 그대로임
  // 양쪽을 평균하면 카메라가 높거나 낮아서 생기는 차이도 줄어듦
  const thighLen = { L: 0, R: 0 };
  for (const k of ['L', 'R']) thighLen[k] = quant(frames.map((f) => len(at(f, 'hip', k), at(f, 'knee', k))), 0.95);
  // 서 있을 때보다 엉덩이가 얼마나 내려왔는지 (다리 길이 = 1). 앞뒤 5초 안에 똑바로 서 있던 장면과 비교
  const stood = spec.checks.includes('rdlKnee') ? frames.flatMap((f, i) => { const [a, h] = [at(f, 'shoulder'), at(f, 'hip')]; return h.y - a.y > Math.abs(h.x - a.x) * 2 ? [i] : []; }) : [];
  const legLen = median(stood.map((k) => at(frames[k], 'ankle').y - at(frames[k], 'hip').y));
  const dropOf = (i) => (at(frames[i], 'hip').y - median(stood.filter((k) => Math.abs(frames[k].t - frames[i].t) < 5).map((k) => at(frames[k], 'hip').y))) / legLen;
  const thighOf = (f, k) => Math.asin(Math.max(-1, Math.min(1, (at(f, 'knee', k).y - at(f, 'hip', k).y) / thighLen[k]))) * DEG;
  const thighAt = (f, i) => {
    if (spec.frontLeg) return thighOf(f, legs[i]);
    const [l, r] = ['L', 'R'].map((k) => Math.min(at(f, 'hip', k).v, at(f, 'knee', k).v) ** 2);
    return (thighOf(f, 'L') * l + thighOf(f, 'R') * r) / (l + r || 1);
  };
  const M = {};
  const set = (k, i, v) => { (M[k] ||= new Array(frames.length).fill(NaN))[i] = v; };
  const ok = (...p) => p.every((q) => q.v > 0.3);
  frames.forEach((f, i) => {
    const seen = armOf(f);
    const arm = seen || s;
    const p = Object.fromEntries(['ear', 'shoulder', 'elbow', 'wrist', 'hip'].map((n) => [n, at(f, n, n === 'elbow' || n === 'wrist' ? arm : s)]));
    const armSh = at(f, 'shoulder', arm);
    for (const n of ['knee', 'ankle', 'heel', 'toe']) p[n] = at(f, n, legs[i]);
    const hipL = at(f, 'hip', legs[i]);
    const w = f.world;
    const three = (a, b, c, sd) => (w && view !== 'side' ? angle3(w[J[a + sd]], w[J[b + sd]], w[J[c + sd]]) : angle(at(f, a, sd), at(f, b, sd), at(f, c, sd)));
    // 몸에 가린 먼 쪽 팔은 점수(v)가 낮아도, 마디 길이가 그대로면 믿음
    if (seen && (arm !== s || ok(armSh, p.elbow, p.wrist))) set('elbow', i, three('shoulder', 'elbow', 'wrist', arm));
    if (ok(hipL, p.knee, p.ankle)) {
      set('knee', i, three('hip', 'knee', 'ankle', legs[i]));
      set('thigh', i, thighAt(f, i));
      set('shin', i, deg(d * (p.knee.x - p.ankle.x), p.ankle.y - p.knee.y));
      set('kneeFwd', i, (d * (p.knee.x - p.toe.x)) / T);
    }
    if (stood.length) set('drop', i, dropOf(i));
    set('trunk', i, deg(d * (p.shoulder.x - p.hip.x), p.hip.y - p.shoulder.y));
    // 몸통 아래쪽을 기준으로 위팔이 앞으로 벌어진 각 (-180~180)
    const down = deg(p.hip.y - p.shoulder.y, d * (p.hip.x - p.shoulder.x));
    const wrap = (v) => ((v + 540) % 360) - 180;
    if (seen) set('armF', i, wrap(down - deg(p.elbow.y - armSh.y, d * (p.elbow.x - armSh.x))));
    set('handF', i, wrap(down - deg(p.wrist.y - p.shoulder.y, d * (p.wrist.x - p.shoulder.x))));
    if (seen) set('upperUp', i, deg(d * (p.elbow.x - armSh.x), armSh.y - p.elbow.y)); // 위팔을 위로 든 정도: 똑바로 위 = 0
    set('handOff', i, offLine(f, s));
    set('heel', i, deg(p.toe.y - p.heel.y, Math.abs(p.toe.x - p.heel.x)));
    // 어깨-엉덩이-발목(없으면 무릎)이 한 줄에서 벗어난 각: 엉덩이가 처지면 +, 솟으면 -
    const end = p.ankle.v > 0.4 ? p.ankle : p.knee;
    const lineY = p.shoulder.y + ((end.y - p.shoulder.y) * (p.hip.x - p.shoulder.x)) / (end.x - p.shoulder.x || 1e-6);
    set('line', i, (180 - angle(p.shoulder, p.hip, end)) * (p.hip.y > lineY ? 1 : -1));
    // 양쪽 가운데로 잰 같은 값 (앞에서 본 사이드 플랭크)
    const [ms, mh, ma] = ['shoulder', 'hip', 'ankle'].map((n) => midOf(f, n));
    const midY = ms.y + ((ma.y - ms.y) * (mh.x - ms.x)) / (ma.x - ms.x || 1e-6);
    set('lineM', i, (180 - angle(ms, mh, ma)) * (mh.y > midY ? 1 : -1));
    // 엉덩이를 편 정도: 어깨-엉덩이-무릎이 한 줄이면 180, 그보다 젖혀지면 180 넘음
    const lk = p.shoulder.y + ((p.knee.y - p.shoulder.y) * (p.hip.x - p.shoulder.x)) / (p.knee.x - p.shoulder.x || 1e-6);
    const ha = angle(p.shoulder, p.hip, p.knee);
    set('hipA', i, ha);
    set('hipUp', i, p.hip.y < lk - 1e-4 && ha > 150 && Math.abs(p.knee.x - p.shoulder.x) > T * 0.5 ? 360 - ha : ha);
    set('chin', i, (Math.min(at(f, 'wrist', 'L').y, at(f, 'wrist', 'R').y) * 0.5 + Math.max(at(f, 'wrist', 'L').y, at(f, 'wrist', 'R').y) * 0.5 - f.lm[J.nose].y) / T);
    set('wr', i, (p.shoulder.y - p.wrist.y) / T);
    set('reachF', i, (d * (p.wrist.x - p.shoulder.x)) / T);
    const midX = p.ankle.x + (p.toe.x - p.ankle.x) * 0.35;
    if (ok(p.wrist, p.ankle)) set('hand', i, (d * (p.wrist.x - midX)) / T);
    set('hipX', i, p.hip.x / T);
    set('hipY', i, p.hip.y / T);
    set('shY', i, p.shoulder.y / T);
    set('ankX', i, (at(f, 'ankle', 'L').x + at(f, 'ankle', 'R').x) / 2 / T);
    set('size', i, len(p.shoulder, p.hip) / T);
    // 정면·뒤에서만 의미 있는 값
    const [l, r] = ['L', 'R'].map((sd) => Object.fromEntries(['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].map((n) => [n, at(f, n, sd)])));
    const mx = (n) => (l[n].x + r[n].x) / 2;
    const my = (n) => (l[n].y + r[n].y) / 2;
    const sp = Math.abs(l.ankle.x - r.ankle.x);
    if (sp > T * 0.12) set('kneeW', i, Math.abs(l.knee.x - r.knee.x) / sp);
    set('shift', i, (mx('hip') - mx('ankle')) / T);
    set('hipH', i, (my('ankle') - my('hip')) / T);
    set('shoulderH', i, (my('hip') - my('shoulder')) / T);
    set('lat', i, deg(mx('shoulder') - mx('hip'), my('hip') - my('shoulder')));
    set('span', i, len(l.wrist, r.wrist) / T);
    const out = (q, sg) => deg(sg * (q.elbow.x - q.shoulder.x), q.elbow.y - q.shoulder.y);
    const sg = l.shoulder.x > r.shoulder.x ? 1 : -1;
    const [ol, or] = [out(l, sg), out(r, -sg)];
    set('armOut', i, (ol + or) / 2);
    set('armDiff', i, Math.abs(ol - or));
    set('wristDiff', i, Math.abs(l.wrist.y - r.wrist.y) / T);
    set('elbowMin', i, Math.min(three('shoulder', 'elbow', 'wrist', 'L'), three('shoulder', 'elbow', 'wrist', 'R')));
    set('fore', i, Math.max(...[l, r].map((q) => Math.abs(deg(q.wrist.x - q.elbow.x, q.elbow.y - q.wrist.y)))));
  });
  // legOnly, armOnly: 한쪽만 볼 때. legs: 장면마다 보는 다리
  return { M, view, lean, slant: view === 'side' && lean > 0.36, s, leg, legs, d, T, thigh: thighLen[leg], legOnly: spec.frontLeg ? leg : null, armOnly: spec.oneArm ? s : null, fixedHand: !!spec.fixedHand, legsMove: !!spec.legsMove, byHand: spec.signal?.[0] === 'handOff' };
}

// 장면마다 앞에 나간 다리. gap: 왼발이 오른발보다 앞에 있는 만큼(몸통 길이 = 1)
// 발을 모으고 선 동안은 가장 가까운 때에 벌렸던 쪽을 따름 (그때는 두 다리가 똑같아서 바뀌어도 값이 튀지 않음)
function frontLegs(gap, fallback) {
  const seen = gap.flatMap((g, i) => (Math.abs(g) > 0.6 ? [i] : []));
  if (!seen.length) return gap.map(() => (median(gap) > 0 ? 'L' : median(gap) < 0 ? 'R' : fallback));
  let k = 0;
  return gap.map((_, i) => {
    while (k < seen.length - 1 && Math.abs(seen[k + 1] - i) <= Math.abs(seen[k] - i)) k++;
    return gap[seen[k]] > 0 ? 'L' : 'R';
  });
}

// ---------- 횟수 세기 ----------
// 신호가 최고·최저를 오가는 지점을 찾음. work: 힘쓰는 끝이 값이 큰 쪽(+1)인지 작은 쪽(-1)인지
// openEnd: 드는 동작부터 시작하는 운동(데드리프트 등)은 마지막에 든 채로 영상이 끝나도 한 번으로 셈
// openStart: 덤벨 프레스처럼 아래에서 밀어 올리며 시작할 수 있는 운동은 첫 번째를 내리는 동작 없이도 셈
export function findReps(t, sig, { work, range, openStart = false, openEnd = false, minSec = 0.5, maxSec = 14, ok = () => true }) {
  const v = smooth(t, sig.map((x) => x * -work), 0.1); // 힘쓰는 끝이 늘 최저가 되게
  const idx = v.map((x, i) => i).filter((i) => !Number.isNaN(v[i]));
  if (idx.length < 6) return [];
  const R = quant(v, 0.97) - quant(v, 0.03);
  if (R < range) return [];
  const step = Math.max(R * 0.38, range * 0.55); // 이만큼 되돌아와야 방향이 바뀐 것
  const ext = []; // {i, top}
  let dir = 0;
  let [hi, lo] = [idx[0], idx[0]];
  for (const i of idx) {
    if (v[i] > v[hi]) hi = i;
    if (v[i] < v[lo]) lo = i;
    if (dir >= 0 && v[hi] - v[i] > step) { ext.push({ i: hi, top: true }); dir = -1; lo = i; } else if (dir <= 0 && v[i] - v[lo] > step) { ext.push({ i: lo, top: false }); dir = 1; hi = i; }
  }
  if (dir > 0) ext.push({ i: hi, top: true });
  if (dir < 0) ext.push({ i: lo, top: false, end: true });
  const reps = [];
  for (let k = 0; k < ext.length; k++) {
    if (ext[k].top) continue;
    const m = ext[k].i;
    const before = ext[k - 1];
    if ((!before && !openStart) || (ext[k].end && !openEnd)) continue; // 시작 자세가 없거나, 돌아오기 전에 영상이 끝남
    const after = ext[k + 1] || { i: idx.at(-1) };
    // 쉬는 자세에서 벗어난 때와 돌아온 때
    const near = (lim) => (i) => v[i] > lim;
    const lb = near(v[after.i] - (v[after.i] - v[m]) * 0.1);
    let a = m;
    if (before) { const la = near(v[before.i] - (v[before.i] - v[m]) * 0.1); while (a > before.i && !la(a)) a--; }
    let b = m;
    while (b < after.i && !lb(b)) b++;
    const sec = t[b] - t[a];
    if (sec < (before ? minSec : minSec / 2) || sec > maxSec || !ok(a, m, b)) continue;
    reps.push({ a, m, b, amp: (!before ? v[after.i] : ext[k].end ? v[before.i] : Math.min(v[before.i], v[after.i])) - v[m] });
  }
  // 걸어 들어오거나 자세를 잡는 동안의 작은 움직임은 다른 횟수와 크기가 많이 다름
  const big = median(reps.map((r) => r.amp));
  const out = reps.filter((r) => r.amp > big * 0.45);
  out.forEach((r, k) => { r.next = out[k + 1]?.a ?? idx.at(-1); });
  return out;
}

// 눕거나 일어나며 준비하는 동작 빼기: 힘쓰는 순간의 상체 기울기가 다른 횟수와 많이 다르면 운동이 아님
function sameBody(reps, M) {
  if (reps.length < 2) return reps;
  const at = reps.map((r) => M.trunk[r.m]);
  const mid = median(at);
  const out = reps.filter((_, i) => Math.abs(((at[i] - mid + 540) % 360) - 180) < 38);
  return out.length * 2 > reps.length ? out : reps;
}

// ---------- 판정 ----------
// 규칙이 값을 물어볼 때 쓰는 도구 (한 회분)
function context(X, rep, t, p, sig, work) {
  const { M } = X;
  const span = (a, b) => { const out = []; for (let i = Math.max(0, a); i <= Math.min(t.length - 1, b); i++) out.push(i); return out; };
  const amp = Math.abs(sig[rep.m] - (sig[rep.a] + sig[rep.b]) / 2) || 1;
  const zones = {
    all: () => span(rep.a, rep.b),
    work: () => span(rep.a, rep.b).filter((i) => (sig[rep.m] - sig[i]) * work < amp * 0.14), // 힘쓰는 끝 근처
    rest: () => [...span(rep.a - 4, rep.a + 1), ...span(rep.b - 1, rep.b + 4)],
    before: () => span(rep.a - 4, rep.a + 1),
    after: () => span(rep.b, rep.next).filter((i) => t[i] - t[rep.b] < 2.5), // 다음 횟수를 시작하기 전까지 (스러스터의 미는 동작)
    first: () => span(rep.a, rep.m),
    second: () => span(rep.m, rep.b),
    deep: () => span(rep.a, rep.b).filter((i) => (sig[rep.m] - sig[i]) * work < amp * 0.55),
  };
  const vals = (k, z) => (Array.isArray(z) ? z : zones[z]()).filter((i) => M[k] && !Number.isNaN(M[k][i])).map((i) => ({ i, v: M[k][i] }));
  // dir 쪽으로 가장 큰 값 (한 장만 튄 값은 무시)
  const peak = (k, z, dir) => {
    const l = vals(k, z).sort((a, b) => dir * (b.v - a.v));
    return l.length < 2 ? null : l[Math.min(l.length - 1, l.length > 8 ? 2 : 1)];
  };
  const level = (x, lim) => (x === null ? 0 : x >= lim[1] ? 2 : x >= lim[0] ? 1 : 0);
  return {
    X, rep, t, vals, peak, zones,
    mid: (k, z) => median(vals(k, z).map((q) => q.v)),
    lim: (k, def) => p[k] || def,
    // 넘으면 안 되는 값: dir +1 이면 위로, -1 이면 아래로 넘을 때 잘못
    never(k, z, dir, lim) {
      const q = peak(k, z, dir);
      return q && { v: q.v, i: q.i, level: level(dir * q.v, lim.map((x) => dir * x)), k, dir, warn: lim[0] };
    },
    // 닿아야 하는 값: dir 쪽으로 가장 멀리 간 값이 lim 에 못 미치면 잘못
    reach(k, z, dir, lim) {
      const q = peak(k, z, dir);
      return q && { v: q.v, i: q.i, level: level(-dir * q.v, lim.map((x) => -dir * x)), at: 'work' };
    },
    // 흔들린 폭
    range(k, z, lim) {
      const [a, b] = [peak(k, z, 1), peak(k, z, -1)];
      return a && b && { v: a.v - b.v, i: Math.abs(a.i - rep.m) < Math.abs(b.i - rep.m) ? a.i : b.i, level: level(a.v - b.v, lim) };
    },
    // 내리는 데 걸린 시간: 처음과 끝의 느린 부분은 빼고, 15% → 85% 를 지나는 동안 (초)
    dropTime() {
      const [from, to] = X.lift === 1 ? [rep.b, rep.m] : [rep.a, rep.m];
      const [lo, hi] = [sig[from], sig[to]];
      const cross = (k) => { // 힘쓰는 끝(to)에서 쉬는 쪽(from)으로 가며 처음 지나는 때
        const dir = to > from ? -1 : 1;
        for (let i = to; i !== from; i += dir) {
          const [p1, p2] = [(sig[i] - lo) / (hi - lo), (sig[i + dir] - lo) / (hi - lo)];
          if (p1 >= k && p2 < k) return t[i] + (t[i + dir] - t[i]) * ((p1 - k) / (p1 - p2));
        }
        return NaN;
      };
      return Math.abs(cross(0.85) - cross(0.15));
    },
    level,
  };
}

const fits = (c, view) => !c.view || c.view === (view === 'back' ? 'front' : view);

// 결과: { exId, view, unit, total, good, reps: [{ a, m, b, t0, tm, t1, level, values, found: [{ id, level, v, i }] }],
//         issues: [{ id, name, text, cue, fix, level, count, reps, worst: { rep, i, t, v } }], checked, missed, frames, X }
// live: 아직 하는 중인 횟수는 세지 않음. backs: 몇 장면에서 따로 잰 등 모양 [{ t, v, pts, chord }] (back.js)
export function analyzeForm(exId, input, { live = false, backs = [] } = {}) {
  const spec = specOf(exId);
  const frames = clean(input);
  const base = { exId, spec, frames, unit: spec?.hold ? '초' : '번', reps: [], issues: [], checked: [], missed: [], total: 0, good: 0 };
  if (!spec || spec.none || frames.length < 8) return { ...base, view: 'side' };
  const X = measure(frames, spec);
  const t = frames.map((f) => f.t);
  X.lift = spec.lift;
  const { M, view } = X;
  if (backs.length) M.round = backSeries(frames, backs);
  const usable = spec.checks.filter((id) => fits(CHECKS[id], view));
  const missed = spec.checks.filter((id) => !fits(CHECKS[id], view));
  const [name, work] = view === 'side' ? spec.signal : spec.signalFront || spec.signal;
  const sig = M[name] || [];
  let reps;
  if (spec.hold) reps = holds(t, M, X, live);
  else {
    // 걸어 다니는 동안은 세지 않음: 발이 옮겨지거나 몸 크기가 달라지면(다가오면) 제외
    const still = (a, m, b) => !spec.stand || (Math.abs(M.ankX[a] - M.ankX[b]) < 0.45 && Math.abs(M.ankX[m] - M.ankX[a]) < 0.45);
    reps = findReps(t, sig, { work, range: (view === 'side' ? spec.range : spec.rangeFront) || spec.range, ok: still, openEnd: spec.lift === 1 && !live, openStart: spec.openStart, minSec: spec.minSec });
    reps = sameBody(reps, M);
  }
  const p = spec;
  for (const r of reps) {
    const c = context(X, r, t, p, sig.length ? sig : M.hipY, work);
    r.found = [];
    r.values = {};
    for (const id of usable) {
      const q = CHECKS[id].run(c);
      if (!q) continue;
      r.values[id] = q.v;
      if (q.level > 0) r.found.push({ id, ...q });
    }
    Object.assign(r, { t0: t[r.a], tm: t[r.m], t1: t[r.b] });
  }
  const issues = spec.hold ? holdIssues(exId, usable, reps, t, M) : repIssues(exId, usable, reps, t, live ? 2 : Math.max(1, Math.min(2, reps.length)));
  issues.sort((x, y) => y.level - x.level || y.count - x.count);
  const shown = new Set(issues.map((x) => x.id));
  for (const r of reps) { r.found = r.found.filter((x) => shown.has(x.id)); r.level = Math.max(0, ...r.found.map((x) => x.level)); }
  const measured = usable.filter((id) => reps.some((r) => id in r.values));
  const out = { ...base, X, view, reps, issues, checked: measured, missed, backs, sig, work, total: reps.length, good: reps.filter((r) => !r.level).length };
  if (spec.hold) {
    const on = reps.flatMap((r) => inside(r).map((i) => ({ i, dt: Math.min(0.3, t[i + 1] - t[i] || 0), bad: r.found.some((f) => f.dir * M[f.k][i] > f.dir * f.warn) })));
    out.total = on.reduce((s, q) => s + q.dt, 0);
    out.good = on.reduce((s, q) => s + (q.bad ? 0 : q.dt), 0);
  }
  return out;
}
const inside = (r) => Array.from({ length: r.b - r.a + 1 }, (_, k) => r.a + k);
// 두 번 이상 나오거나 한 번이라도 뚜렷할 때만 알려 줌 (한 번 살짝은 인식 오차일 수 있음)
function repIssues(exId, ids, reps, t, least) {
  const issues = [];
  for (const id of ids) {
    const hit = reps.map((r, i) => ({ i, f: r.found.find((x) => x.id === id) })).filter((x) => x.f);
    const strong = hit.filter((x) => x.f.level === 2);
    if (!strong.length && hit.length < least) continue;
    const worst = (strong.length ? strong : hit).sort((a, b) => sev(b.f) - sev(a.f))[0];
    issues.push({ id, ...pickText(wordsOf(exId, id)), level: strong.length >= Math.max(1, Math.min(2, reps.length * 0.2)) ? 2 : 1, count: hit.length, reps: hit.map((x) => x.i), worst: { rep: worst.i, i: worst.f.i, t: t[worst.f.i], v: worst.f.v } });
  }
  return issues;
}
// 잘못된 자세로 있던 시간이 모두 0.8초를 넘으면
function holdIssues(exId, ids, reps, t, M) {
  const issues = [];
  for (const id of ids) {
    let sec = 0;
    let worst = null;
    reps.forEach((r, rep) => {
      const f = r.found.find((x) => x.id === id);
      if (!f) return;
      for (const i of inside(r)) if (f.dir * M[f.k][i] > f.dir * f.warn) sec += Math.min(0.3, t[i + 1] - t[i] || 0);
      if (!worst || sev(f) > sev(worst.f)) worst = { f, rep };
    });
    if (sec >= 0.8) issues.push({ id, ...pickText(wordsOf(exId, id)), level: worst.f.level, count: Math.max(1, Math.round(sec)), reps: reps.flatMap((r, i) => (r.found.some((x) => x.id === id) ? [i] : [])), worst: { rep: worst.rep, i: worst.f.i, t: t[worst.f.i], v: worst.f.v } });
  }
  return issues;
}
const sev = (f) => (f.k ? Math.abs(f.v - f.warn) : f.level * 100 + Math.abs(f.v));
const pickText = ({ name, text, cue, fix, part, ghost }) => ({ name, text, cue, fix, part, ghost });

// 플랭크처럼 버티는 운동: 엎드린(또는 옆으로 누운) 자세로 이어진 구간을 5초씩 나눠서 봄
function holds(t, M, X, live) {
  const off = X.legsMove ? null : X.view === 'front' ? M.lineM : M.line; // 몸이 한 줄에서 벗어난 각
  const lying = X.view === 'front' ? 35 : 50; // 옆으로 버티다가 엉덩이가 처지면 상체가 더 서 보임
  const on = t.map((_, i) => Math.abs(M.trunk[i]) > lying && M.size[i] > 0.6 && (!off || Math.abs(off[i]) < 75));
  // 자세를 잡고 푸는 동안(앞뒤 1.5초까지)은 빼고 봄. 그보다 오래 벗어나 있으면 잘못된 자세로 버틴 것
  const settle = (from, to) => {
    const step = to > from ? 1 : -1;
    let i = from;
    while (off && i !== to && Math.abs(t[i] - t[from]) < 1.5 && Math.abs(off[i]) > 10) i += step;
    return Math.abs(t[i] - t[from]) < 1.5 ? i : from;
  };
  const out = [];
  for (let p = 0; p < t.length; p++) {
    if (!on[p]) continue;
    let q = p;
    while (q + 1 < t.length && (on[q + 1] || on[q + 2])) q++;
    if (!on[q]) q--;
    const end = live ? q : settle(q, p);
    for (let a = settle(p, q); a <= end;) {
      let b = a;
      while (b < end && t[b + 1] - t[a] < 5) b++;
      if (t[b] - t[a] >= 1.2) out.push({ a, b, m: (a + b) >> 1 });
      a = b + 1;
    }
    p = q;
  }
  return out;
}
