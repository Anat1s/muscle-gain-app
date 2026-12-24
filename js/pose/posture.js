// 서 있는 모습에서 자세와 체형을 계산 (화면·카메라와 무관한 순수 계산)
// 프레임: { aspect, lm: [{x, y, z, v}] (화면 높이 = 1), mask?: { w, h, data } }
import { J, DEG, angle, get, mid, midOf } from './joints.js';

// 키에서 눈~발목이 차지하는 비율 (눈높이 0.936, 발목 0.04)
const EYE_ANKLE = 0.896;
const EYE_TOP = 0.0714; // 눈~발목 길이에 대한 눈~정수리 비율

const better = (f, name) => (get(f, `${name}L`).v >= get(f, `${name}R`).v ? get(f, `${name}L`) : get(f, `${name}R`));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// 'front' | 'back' | 'left'(왼쪽 옆모습) | 'right' | 'turn'(돌아서는 중)
export function viewOf(f) {
  const torso = dist(midOf(f, 'shoulder'), midOf(f, 'hip')) || 1;
  const wide = (get(f, 'shoulderL').x - get(f, 'shoulderR').x) / torso;
  if (Math.abs(wide) > 0.48) return wide > 0 ? 'front' : 'back';
  if (Math.abs(wide) > 0.34) return 'turn';
  return facing(f) < 0 ? 'left' : 'right';
}
// 옆모습에서 바라보는 쪽: 화면 왼쪽 -1, 오른쪽 +1
export function facing(f) {
  const nose = get(f, 'nose').x - midOf(f, 'ear').x;
  const foot = midOf(f, 'toe').x - midOf(f, 'heel').x;
  return nose * 1.5 + foot < 0 ? -1 : 1;
}

// 온몸이 알맞게 들어왔는지: ok | none | close | head | feet | edge | far
export function framing(f) {
  if (!f) return 'none';
  const eye = better(f, 'eye');
  const ankle = better(f, 'ankle');
  const span = ankle.y - eye.y;
  const feet = ankle.v < 0.5 || Math.max(better(f, 'heel').y, better(f, 'toe').y) > 1.005;
  const head = eye.y - EYE_TOP * span < -0.01;
  if (feet && head) return 'close';
  if (feet) return 'feet';
  if (head) return 'head';
  const xs = ['shoulderL', 'shoulderR', 'hipL', 'hipR'].map((k) => get(f, k).x);
  if (Math.min(...xs) < 0.02 || Math.max(...xs) > f.aspect - 0.02) return 'edge';
  if (span / EYE_ANKLE < 0.5) return 'far';
  return 'ok';
}

// 다리를 펴고 서 있는지 (앉거나 숙인 순간은 재지 않음)
export function standing(f) {
  const [e, h, k, a] = ['eye', 'hip', 'knee', 'ankle'].map((n) => better(f, n));
  const body = a.y - e.y;
  return body > 0 && (a.y - h.y) / body > 0.42 && Math.abs(midOf(f, 'shoulder').x - midOf(f, 'hip').x) / body < 0.16 && angle(h, k, a) > 150;
}
// 몇 장 사이에 몸이 움직인 거리 (키에 대한 비율)
const KEYS = ['nose', 'shoulderL', 'shoulderR', 'hipL', 'hipR', 'ankleL', 'ankleR'];
export function moved(frames) {
  const body = Math.abs(better(frames[0], 'ankle').y - better(frames[0], 'eye').y) || 1;
  const span = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor((s.length - 1) * 0.9)] - s[Math.ceil((s.length - 1) * 0.1)]; };
  return Math.max(...KEYS.map((k) => { const q = frames.map((f) => get(f, k)); return Math.hypot(span(q.map((p) => p.x)), span(q.map((p) => p.y))); })) / body;
}
// 영상 장면들에서 정면·옆·뒤마다 가장 가만히 선 0.8초를 고름 → { front: { t, frames }, side, back }
export function pickStills(frames, sec = 0.8) {
  const tagged = frames.map((f) => (f && ['ok', 'far'].includes(framing(f)) && standing(f) ? viewOf(f) : null));
  const kind = (v) => (v === 'left' || v === 'right' ? 'side' : v);
  const out = {};
  for (let i = 0; i < frames.length; i++) {
    const v = tagged[i];
    if (!v || v === 'turn') continue;
    let j = i;
    while (j + 1 < frames.length && tagged[j + 1] === v && frames[j + 1].t - frames[i].t <= sec + 0.01) j++;
    const part = frames.slice(i, j + 1);
    if (part.length < 3) continue;
    const long = Math.min(1, (part.at(-1).t - part[0].t) / sec);
    const cost = moved(part) + (1 - long) * 0.05 + (framing(part[0]) === 'far' ? 0.02 : 0);
    const key = kind(v);
    if (!out[key] || cost < out[key].cost - 1e-4) out[key] = { t: part[part.length >> 1].t, frames: part, cost, view: v };
  }
  return out;
}

// ---------- 사진 자르기 ----------
// 정수리와 발끝이 늘 같은 높이에 오게 자르면, 다른 날 찍은 사진도 그대로 겹쳐서 비교할 수 있음
export function cropBox(f, ratio = 0.6) {
  const [e, a] = [better(f, 'eye'), better(f, 'ankle')];
  const span = a.y - e.y;
  const h = span / 0.77;
  const c = (midOf(f, 'hip').x + midOf(f, 'shoulder').x) / 2;
  return { x: c - (h * ratio) / 2, y: e.y - h * 0.125, w: h * ratio, h };
}
export const cropFrame = (f, b) => ({ ...f, mask: null, aspect: b.w / b.h, lm: f.lm.map((p) => ({ x: (p.x - b.x) / b.h, y: (p.y - b.y) / b.h, z: p.z / b.h, v: p.v })) });

// 여러 장의 가운데 값 (한두 장이 튀어도 영향을 덜 받게)
export function average(frames) {
  const list = frames.filter(Boolean);
  if (list.length < 2) return list[0] || null;
  const pick = (key) => list[0][key].map((p, i) => Object.fromEntries(Object.keys(p).map((k) => [k, median(list.map((f) => f[key][i][k]))])));
  const masks = list.map((f) => f.mask).filter((m) => m && m.w === list[0].mask?.w && m.h === list[0].mask?.h);
  let mask = null;
  if (masks.length) {
    const data = new Float32Array(masks[0].data.length);
    for (const m of masks) for (let i = 0; i < data.length; i++) data[i] += m.data[i] / masks.length;
    mask = { w: masks[0].w, h: masks[0].h, data };
  }
  return { ...list[list.length >> 1], lm: pick('lm'), world: list.every((f) => f.world) ? pick('world') : null, mask };
}

// ---------- 정면·뒤 ----------
// 몸이 화면에서 기운 각도 (발목 가운데 → 어깨 가운데, 오른쪽으로 기울면 +). 폰이 삐딱하게 놓인 만큼을 빼는 데 씀
const leanOf = (f) => {
  const [s, a] = [midOf(f, 'shoulder'), midOf(f, 'ankle')];
  return Math.atan2(s.x - a.x, a.y - s.y) * DEG;
};
const isBack = (f) => get(f, 'shoulderL').x < get(f, 'shoulderR').x;
// 양쪽 높이 차이 (사람 왼쪽이 높으면 +)
function tiltOf(f, name) {
  const [l, r] = [get(f, `${name}L`), get(f, `${name}R`)];
  const [a, b] = l.x < r.x ? [l, r] : [r, l];
  const deg = Math.atan2(b.y - a.y, b.x - a.x) * DEG - leanOf(f);
  return { deg: isBack(f) ? deg : -deg, width: dist(l, r) };
}
// 다리: 무릎이 안쪽(X자) +, 바깥쪽(O자) -
function kneeOf(f) {
  const back = isBack(f) ? -1 : 1;
  const one = (s) => {
    const [h, k, a] = ['hip', 'knee', 'ankle'].map((n) => get(f, n + s));
    const line = h.x + ((a.x - h.x) * (k.y - h.y)) / (a.y - h.y || 1);
    const out = (k.x - line) * back * (s === 'L' ? 1 : -1);
    return -Math.sign(out) * (180 - angle(h, k, a));
  };
  const [l, r] = [one('L'), one('R')];
  return { l, r, deg: (l + r) / 2 };
}
const scaleOf = (f, heightCm) => (heightCm ? heightCm / (dist(better(f, 'eye'), better(f, 'ankle')) / EYE_ANKLE) : null);

// ---------- 몸 윤곽 ----------
// 높이 y 에서 x 를 포함하는 몸 부분의 [왼쪽, 오른쪽] 끝
function runAt(m, y, x) {
  const j = Math.floor(y * m.h);
  if (j < 0 || j >= m.h) return null;
  const at = (i) => m.data[j * m.w + i];
  const c = Math.floor(x * m.h);
  if (c < 0 || c >= m.w || at(c) < 0.5) return null;
  // 경계는 0.5를 지나는 자리를 두 칸 사이에서 비례로 구함
  let a = c;
  while (a > 0 && at(a - 1) >= 0.5) a--;
  let b = c;
  while (b < m.w - 1 && at(b + 1) >= 0.5) b++;
  const edge = (i, o) => { const [p, q] = [at(i), o < 0 || o >= m.w ? 0 : at(o)]; return p === q ? 0 : Math.min(1, (p - 0.5) / (p - q)); };
  return [(a + 0.5 - edge(a, a - 1)) / m.h, (b + 0.5 + edge(b, b + 1)) / m.h];
}
const lerpX = (a, b, y) => a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1);

export function widthsOf(f, heightCm) {
  const cm = f?.mask && scaleOf(f, heightCm);
  if (!cm) return null;
  const [sh, hip] = [midOf(f, 'shoulder'), midOf(f, 'hip')];
  const torso = hip.y - sh.y;
  const armX = (s, y) => { const [a, e, w] = ['shoulder', 'elbow', 'wrist'].map((n) => get(f, n + s)); return y < e.y ? lerpX(a, e, y) : y < w.y + 0.05 ? lerpX(e, w, y) : null; };
  const row = (y, arms = true) => {
    const r = runAt(f.mask, y, lerpX(sh, hip, y));
    if (!r) return null;
    // 팔이 몸통에 붙어 있으면 몸통 너비를 알 수 없음
    if (arms && ['L', 'R'].some((s) => { const x = armX(s, y); return x !== null && x > r[0] - 0.002 && x < r[1] + 0.002; })) return null;
    return (r[1] - r[0]) * cm;
  };
  const rows = (from, to, arms) => Array.from({ length: 24 }, (_, i) => row(sh.y + torso * (from + ((to - from) * i) / 23), arms)).filter((v) => v !== null).sort((a, b) => a - b);
  const pick = (list, q, least = 4) => (list.length >= least ? round(list[Math.round((list.length - 1) * q)]) : null);
  const thigh = ['L', 'R'].map((s) => {
    const [h, k] = [get(f, `hip${s}`), get(f, `knee${s}`)];
    const y = h.y + (k.y - h.y) * 0.32;
    const r = runAt(f.mask, y, lerpX(h, k, y));
    if (!r) return null;
    const o = s === 'L' ? 'R' : 'L';
    const ox = lerpX(get(f, `hip${o}`), get(f, `knee${o}`), y);
    return ((r[1] - r[0]) * cm) / (ox > r[0] && ox < r[1] ? 2 : 1); // 허벅지가 붙어 있으면 반으로
  }).filter(Boolean);
  // 가슴: 겨드랑이 바로 아래(팔과 몸통이 처음 떨어지는 곳)
  const first = Array.from({ length: 30 }, (_, i) => 0.18 + i * 0.012).find((k) => row(sh.y + torso * k) !== null);
  return {
    shoulder: pick(rows(0, 0.09, false), 0.95),
    chest: first === undefined ? null : pick(rows(first + 0.01, first + 0.09), 0.5),
    waist: pick(rows(0.52, 0.95), 0.08),
    hip: pick(rows(0.95, 1.17), 0.92),
    thigh: thigh.length ? round(thigh.reduce((a, b) => a + b, 0) / thigh.length) : null,
  };
}

// 옆모습 윤곽: 등과 엉덩이를 벽에 댔다고 할 때 허리 뒤 틈(cm)과 그 자리
export function lumbarOf(f, heightCm, side) {
  const cm = f?.mask && scaleOf(f, heightCm);
  if (!cm) return null;
  const d = facing(f);
  const [sh, hip] = [get(f, `shoulder${side}`), get(f, `hip${side}`)];
  const torso = hip.y - sh.y;
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const y = sh.y + torso * (0.1 + (1.2 * i) / 60);
    const r = runAt(f.mask, y, y < hip.y ? lerpX(sh, hip, y) : hip.x);
    if (r) pts.push({ k: 0.1 + (1.2 * i) / 60, y, b: d > 0 ? -r[0] : r[1] });
  }
  if (pts.length < 45) return null;
  // 등 쪽으로 가장 튀어나온 점들을 잇는 선(벽)과의 거리
  const hull = [];
  for (const p of pts) {
    while (hull.length > 1) {
      const [a, b] = hull.slice(-2);
      if ((b.b - a.b) * (p.y - a.y) <= (p.b - a.b) * (b.y - a.y)) hull.pop(); else break;
    }
    hull.push(p);
  }
  let best = null;
  for (const p of pts) {
    if (p.k < 0.5 || p.k > 1.02) continue;
    const i = hull.findIndex((q) => q.y >= p.y);
    if (i < 1) continue;
    const [a, b] = [hull[i - 1], hull[i]];
    const wall = a.b + ((b.b - a.b) * (p.y - a.y)) / (b.y - a.y);
    const gap = (wall - p.b) * Math.cos(Math.atan2(b.b - a.b, b.y - a.y)) * cm;
    if (!best || gap > best.gap) best = { gap, y: p.y, x: d > 0 ? -p.b : p.b, wall: d > 0 ? -wall : wall };
  }
  return best;
}

// ---------- 옆모습 ----------
// roll: 폰이 기운 각도 (정면·뒤에서 잰 몸 기울기를 그대로 씀. 한자리에 놓고 찍으므로)
function sideOf(f, roll) {
  const d = facing(f);
  const s = d < 0 ? 'L' : 'R';
  const p = (n) => get(f, n + s);
  // a 위에 b 가 있을 때 앞으로 나온 각도(+)
  const fwd = (a, b) => d * (Math.atan2(b.x - a.x, a.y - b.y) * DEG - roll);
  const [h, k, a] = [p('hip'), p('knee'), p('ankle')];
  const back = -d * Math.sign(k.x - lerpX(h, a, k.y));
  return { side: s, dir: d, neck: fwd(p('shoulder'), p('ear')), trunk: fwd(h, p('shoulder')), sway: fwd(a, h), kneeBack: back * (180 - angle(h, k, a)) };
}

const grade = (v, a, b) => (v >= b ? 2 : v >= a ? 1 : 0);
const LR = (v) => (v > 0 ? '왼쪽' : '오른쪽');

// { items: [{ id, name, value, unit, level(0 괜찮음 1 조금 2 신경 쓰기), text, view }], widths, ratio, type, focus }
export function analyzeBody({ front = null, side = null, back = null, heightCm = 0, kg = 0 }) {
  const items = [];
  const add = (id, name, view, value, level, text, unit = '°') => items.push({ id, name, view, value: round(value), unit, level, text });
  const flat = [front, back].filter(Boolean);
  const view = front ? 'front' : 'back';
  const mean = (fn) => flat.reduce((a, f) => a + fn(f), 0) / flat.length;
  const size = (deg, width, f) => {
    const cm = scaleOf(f, heightCm);
    const v = Math.abs(Math.tan(deg / DEG) * width * (cm || 0));
    return cm && v >= 0.5 ? `${round(v)}cm쯤` : `${Math.round(Math.abs(deg))}도쯤`;
  };
  let roll = 0;
  let ratio = null;
  if (flat.length) {
    roll = mean(leanOf);
    const f = flat[0];
    const tilt = (name) => mean((x) => tiltOf(x, name).deg);
    const s = tilt('shoulder');
    const sl = grade(Math.abs(s), 2.4, 4.5);
    add('shoulder', '어깨 높이', view, s, sl, sl ? `${LR(s)} 어깨가 ${size(s, tiltOf(f, 'shoulder').width, f)} 높아요` : '양쪽 어깨 높이가 거의 같아요');
    const p = tilt('hip');
    const pl = grade(Math.abs(p), 2.8, 5);
    add('pelvis', '골반 높이', view, p, pl, pl ? `${LR(p)} 골반이 ${size(p, tiltOf(f, 'hip').width * 1.6, f)} 높아요` : '양쪽 골반 높이가 거의 같아요');
    if (front) {
      const h = (tiltOf(front, 'ear').deg + tiltOf(front, 'eye').deg) / 2;
      const hl = grade(Math.abs(h), 4, 7);
      add('head', '머리 기울기', 'front', h, hl, hl ? `머리가 ${LR(-h)}으로 ${Math.round(Math.abs(h))}도쯤 기울어 있어요` : '머리가 똑바로 서 있어요');
    }
    const legs = flat.map(kneeOf);
    const k = legs.reduce((a, x) => a + x.deg, 0) / legs.length;
    const uneven = legs.some((x) => Math.abs(x.l - x.r) > 9); // 한쪽만 튀면 자세나 옷 때문일 때가 많음
    const kl = uneven ? 0 : grade(Math.abs(k), 4, 7);
    add('knees', '다리 모양', view, k, kl, kl ? `무릎이 ${k > 0 ? '안쪽으로 모이는 X자' : '바깥으로 벌어지는 O자'} 다리에 ${kl > 1 ? '가까워요' : '조금 가까워요'}` : '다리가 곧은 편이에요');
    const w = (n) => mean((x) => dist(get(x, `${n}L`), get(x, `${n}R`)));
    const leg = mean((x) => (dist(get(x, 'hipL'), get(x, 'ankleL')) + dist(get(x, 'hipR'), get(x, 'ankleR'))) / 2);
    const body = mean((x) => dist(midOf(x, 'eye'), midOf(x, 'ankle')));
    ratio = { shoulderHip: round(w('shoulder') / w('hip'), 2), leg: round(leg / body, 3) };
  }
  if (side) {
    const o = sideOf(side, roll);
    const v = o.dir < 0 ? 'left' : 'right';
    const nl = grade(o.neck, NECK[0], NECK[1]);
    add('neck', '거북목', v, o.neck, nl, nl ? `귀가 어깨보다 앞으로 ${size(o.neck, Math.abs(get(side, `shoulder${o.side}`).y - get(side, `ear${o.side}`).y), side)} 나와 있어요` : '귀가 어깨 위에 잘 놓여 있어요');
    const tl = o.trunk < 0 ? grade(-o.trunk, 4.5, 7.5) : grade(o.trunk, 6, 10);
    add('trunk', '상체 기울기', v, o.trunk, tl, tl ? (o.trunk < 0 ? '상체를 뒤로 기대고 배를 내민 자세예요' : '상체가 앞으로 숙어 있어요') : '상체가 골반 위에 잘 서 있어요');
    const bl = grade(o.kneeBack, 5, 8.5);
    add('kneeBack', '무릎 젖힘', v, o.kneeBack, bl, bl ? `무릎이 뒤로 ${Math.round(o.kneeBack)}도쯤 밀려 있어요` : '무릎이 뒤로 꺾이지 않았어요');
    const lum = lumbarOf(side, heightCm, o.side);
    if (lum && lum.gap < 16) {
      const g = lum.gap;
      const ll = grade(g, 5.2, 7.2);
      add('lumbar', '허리 곡선', v, g, ll, ll ? `허리 뒤 틈이 ${round(g)}cm쯤으로 큰 편이에요 (허리를 젖힌 자세)` : g < 1.2 ? '허리 곡선이 거의 없이 평평한 편이에요' : '허리 곡선이 자연스러워요', 'cm');
      items.at(-1).at = lum;
    }
  }
  const widths = widthsOf(front, heightCm) || widthsOf(back, heightCm);
  const type = bodyType({ ratio, widths, heightCm, kg });
  return { items, widths, ratio, type, focus: focusOf(items, ratio) };
}
// 귀-어깨 각도: 관절 인식은 어깨를 관절 가운데로 잡아서 바르게 서도 귀가 조금 앞에 있음
const NECK = [13, 22];

// ---------- 체형 한 줄 ----------
export function bodyType({ ratio, widths, heightCm, kg }) {
  const bmi = heightCm && kg ? kg / (heightCm / 100) ** 2 : null;
  const build = bmi === null ? null : bmi < 18.5 ? '마른' : bmi < 20.5 ? '날씬한' : bmi < 23.5 ? '보통' : bmi < 26 ? '탄탄한' : '큰';
  const sh = ratio?.shoulderHip;
  const shape = !sh ? null : sh >= 1.8 ? '역삼각형' : sh >= 1.45 ? '일자형' : '어깨가 좁은';
  const lines = [];
  if (build === '마른') lines.push('키에 비해 몸무게가 적어요. 어깨·가슴·등·허벅지처럼 큰 근육부터 키우면 가장 티가 나요.');
  else if (build === '날씬한') lines.push('마른 편에서 보통으로 가는 중이에요. 지금처럼 천천히 늘리면 좋아요.');
  else if (build) lines.push('키에 맞는 몸무게예요. 근육을 붙이는 데 집중하면 돼요.');
  if (shape === '역삼각형') lines.push('어깨가 골반보다 확실히 넓어요. 등과 하체를 같이 키우면 균형이 좋아요.');
  if (shape === '일자형') lines.push('어깨와 골반 너비 차이가 보통이에요. 옆 어깨와 등을 키우면 상체가 넓어 보여요.');
  if (shape === '어깨가 좁은') lines.push('골반에 비해 어깨가 좁아 보여요. 어깨와 등 운동을 먼저 하면 균형이 맞아요.');
  if (widths?.shoulder && widths?.waist) lines.push(`어깨 너비가 허리의 ${round(widths.shoulder / widths.waist, 2)}배예요. 1.6배에 가까울수록 상체가 탄탄해 보여요.`);
  return { bmi: bmi && round(bmi), build, shape, title: [...(shape === '어깨가 좁은' ? [shape, build] : [build, shape]).filter(Boolean), build || shape ? '체형' : ''].join(' ').trim(), lines };
}

// ---------- 무엇을 하면 좋은지 ----------
const ADVICE = {
  neck: { title: '거북목', tip: '하루 몇 번, 턱을 뒤로 당겨 10초 버티기 10번. 폰은 눈높이로 들어서 보세요.', exIds: ['face-pull', 'rear-delt-fly', 'seated-row'] },
  shoulder: { title: '어깨 높이 차이', tip: '한 팔씩 하는 운동을 약한 쪽부터, 같은 횟수로 하세요. 가방은 양쪽으로 메면 좋아요.', exIds: ['one-arm-row', 'db-shoulder-press', 'farmers-carry'] },
  pelvis: { title: '골반 높이 차이', tip: '짝다리와 다리 꼬기를 줄이고, 한 다리씩 하는 운동을 약한 쪽부터 하세요.', exIds: ['bulgarian-split-squat', 'db-lunge', 'plank'] },
  head: { title: '머리 기울기', tip: '기운 쪽 반대로 고개를 천천히 눕혀 20초씩 늘려 주세요.', exIds: ['shrug'] },
  kneesX: { title: 'X자 다리', tip: '앉았다 일어날 때 무릎을 둘째 발가락 쪽으로 살짝 밀어 주세요.', exIds: ['hip-thrust', 'goblet-squat', 'bulgarian-split-squat'] },
  kneesO: { title: 'O자 다리', tip: '발을 11자로 두고 무릎이 바깥으로 벌어지지 않게 천천히 앉으세요.', exIds: ['goblet-squat', 'db-lunge', 'leg-press'] },
  trunkBack: { title: '배를 내민 자세', tip: '서 있을 때 엉덩이에 살짝 힘을 주고 갈비뼈를 내려 보세요.', exIds: ['plank', 'hip-thrust', 'hanging-leg-raise'] },
  trunkFwd: { title: '숙은 상체', tip: '가슴을 펴고 정수리를 위로 당긴다는 느낌으로 서 보세요.', exIds: ['back-extension', 'seated-row', 'face-pull'] },
  lumbar: { title: '젖혀진 허리', tip: '한쪽 무릎을 꿇고 골반 앞쪽을 30초씩 늘려 주세요. 스쿼트·숄더프레스 때 배에 힘을 꼭 주세요.', exIds: ['plank', 'hip-thrust', 'hanging-leg-raise'] },
  kneeBack: { title: '뒤로 밀린 무릎', tip: '서 있을 때 무릎을 끝까지 밀지 말고 아주 조금 풀어 두세요.', exIds: ['leg-curl', 'romanian-deadlift', 'goblet-squat'] },
};
export function focusOf(items, ratio) {
  const key = (x) => (x.id === 'knees' ? (x.value > 0 ? 'kneesX' : 'kneesO') : x.id === 'trunk' ? (x.value < 0 ? 'trunkBack' : 'trunkFwd') : x.id);
  const list = items.filter((x) => x.level > 0).sort((a, b) => b.level - a.level).map((x) => ({ id: x.id, level: x.level, ...ADVICE[key(x)] }));
  if (ratio && ratio.shoulderHip < 1.7) list.push({ id: 'vshape', level: 0, title: '넓은 어깨 만들기', tip: '옆 어깨와 등이 넓어지면 같은 몸무게라도 훨씬 커 보여요.', exIds: ['lateral-raise', 'lat-pulldown', 'db-shoulder-press'] });
  return list;
}

// ---------- 기록과 비교 ----------
export const toRecord = (r, { id, date, kg = 0 }) => ({ id, date, kg, items: r.items, ratio: r.ratio, widths: r.widths, type: r.type });
// 지난번보다 좋아졌는지: 카메라 위치만 바뀌어도 1~2도는 달라지므로 그만큼은 '비슷'
export function trend(prev, id, value) {
  const old = prev?.items?.find((x) => x.id === id)?.value;
  if (old === undefined) return null;
  const bad = (v) => (['shoulder', 'pelvis', 'head', 'knees', 'trunk'].includes(id) ? Math.abs(v) : Math.max(0, v));
  const diff = bad(value) - bad(old);
  return { old, diff: round(diff), state: Math.abs(diff) < (id === 'lumbar' ? 1 : 2) ? 'same' : diff < 0 ? 'better' : 'worse' };
}
export { J, mid };
