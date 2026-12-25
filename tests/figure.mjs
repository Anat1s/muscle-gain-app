// 운동하는 막대 사람: 관절 각도로 옆·앞모습 프레임을 만듦 (판정 규칙 시험용)
import { J } from '../js/pose/joints.js';

const rad = (d) => (d * Math.PI) / 180;
const LEN = { torso: 0.26, thigh: 0.215, shin: 0.21, ua: 0.15, fa: 0.135, foot: 0.12, neck: 0.11 };
let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const blank = () => Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, v: 0.95 }));

// 옆모습. 오른쪽을 보고 섬. 각도: shin·thigh·trunk 는 세로에서 앞으로(+), 팔은 몸통 아래쪽에서 앞으로 든 각, elbow 는 굽힌 각(0 = 편 팔)
export function sideMan({ shin = 0, thigh = 0, trunk = 0, arm = 0, elbow = 10, heel = 0, x = 0.8, y = 0.92, noise = 0.003 } = {}) {
  const lm = blank();
  const toe = { x: x + LEN.foot * 0.8, y };
  const he = { x: x - LEN.foot * 0.2, y: y - LEN.foot * Math.sin(rad(heel)) };
  const an = { x, y: y - 0.035 - LEN.foot * 0.8 * Math.sin(rad(heel)) };
  const kn = { x: an.x + LEN.shin * Math.sin(rad(shin)), y: an.y - LEN.shin * Math.cos(rad(shin)) };
  const hip = { x: kn.x - LEN.thigh * Math.sin(rad(thigh)), y: kn.y - LEN.thigh * Math.cos(rad(thigh)) };
  const sh = { x: hip.x + LEN.torso * Math.sin(rad(trunk)), y: hip.y - LEN.torso * Math.cos(rad(trunk)) };
  // 몸통 아래 방향에서 앞으로 a 도
  const dir = (a) => ({ x: Math.sin(rad(a - trunk)), y: Math.cos(rad(a - trunk)) });
  const [u, v] = [dir(arm), dir(arm + elbow)];
  const el = { x: sh.x + LEN.ua * u.x, y: sh.y + LEN.ua * u.y };
  const wr = { x: el.x + LEN.fa * v.x, y: el.y + LEN.fa * v.y };
  const head = { x: sh.x + LEN.neck * Math.sin(rad(trunk * 0.7)), y: sh.y - LEN.neck * Math.cos(rad(trunk * 0.7)) };
  const put = (n, p, dx = 0) => { for (const [s, k] of [['R', 0], ['L', 1]]) lm[J[n + s]] = { x: p.x + dx * k + rnd() * noise, y: p.y + rnd() * noise, z: k * 0.1, v: k ? 0.6 : 0.97 }; };
  for (const [n, p] of Object.entries({ toe, heel: he, ankle: an, knee: kn, hip, shoulder: sh, elbow: el, wrist: wr, index: wr, ear: head })) put(n, p, 0.006);
  put('eye', { x: head.x + 0.03, y: head.y - 0.008 });
  lm[J.nose] = { x: head.x + 0.05, y: head.y + 0.006, z: 0, v: 0.97 };
  return { aspect: 1.6, lm };
}

// 엎드린 자세(머리가 오른쪽). hip: 몸통이 일직선에서 처진 만큼(+), 솟은 만큼(-), elbow: 굽힌 각
export function proneMan({ hip = 0, elbow = 5, noise = 0.003 } = {}) {
  const lm = blank();
  const floor = 0.85;
  const reach = Math.sqrt(LEN.ua ** 2 + LEN.fa ** 2 + 2 * LEN.ua * LEN.fa * Math.cos(rad(elbow)));
  const sh = { x: 1.05, y: floor - reach };
  const an = { x: 0.4, y: floor - 0.05 };
  const hp = { x: sh.x - LEN.torso, y: sh.y + ((an.y - sh.y) * LEN.torso) / (sh.x - an.x) + hip };
  const kn = { x: (hp.x + an.x) / 2, y: (hp.y + an.y) / 2 };
  const bend = Math.sqrt(Math.max(0, LEN.ua ** 2 - (reach * (LEN.ua / (LEN.ua + LEN.fa))) ** 2));
  const pts = { shoulder: sh, wrist: { x: 1.05, y: floor }, index: { x: 1.08, y: floor }, elbow: { x: 1.05 - bend, y: sh.y + (reach * LEN.ua) / (LEN.ua + LEN.fa) }, hip: hp, knee: kn, ankle: an, heel: { x: 0.36, y: floor - 0.07 }, toe: { x: 0.39, y: floor }, ear: { x: 1.15, y: sh.y - 0.01 }, eye: { x: 1.18, y: sh.y + 0.02 } };
  for (const [n, p] of Object.entries(pts)) for (const s of ['L', 'R']) lm[J[n + s]] = { x: p.x + rnd() * noise, y: p.y + rnd() * noise, z: 0, v: s === 'R' ? 0.97 : 0.6 };
  lm[J.nose] = { x: 1.18, y: sh.y + 0.04, z: 0, v: 0.97 };
  return { aspect: 1.6, lm };
}

// 앞모습. sit: 0(섬)~1(깊이 앉음), knees: 무릎 사이/발 사이 비율, shift: 옆으로 쏠림, armL·armR: 옆으로 든 각, elbow: 굽힌 각
export function frontMan({ sit = 0, knees = 1.05, shift = 0, armL = 8, armR = 8, elbow = 8, noise = 0.003 } = {}) {
  const lm = blank();
  const floor = 0.92;
  const cx = 0.8;
  const [foot, legs] = [0.09, 0.42];
  const hy = floor - 0.03 - legs * (1 - 0.62 * sit);
  const sy = hy - LEN.torso * (1 - 0.2 * sit);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const a = rad(s === 'L' ? armL : armR);
    const sh = { x: cx + k * 0.095 + shift, y: sy };
    const el = { x: sh.x + k * LEN.ua * Math.sin(a), y: sh.y + LEN.ua * Math.cos(a) };
    const b = a - rad(elbow) * 0.4;
    const wr = { x: el.x + k * LEN.fa * Math.sin(b), y: el.y + LEN.fa * Math.cos(b) };
    const pts = { shoulder: sh, elbow: el, wrist: wr, index: wr, hip: { x: cx + k * 0.055 + shift, y: hy }, knee: { x: cx + k * foot * (1 + (knees - 1) * Math.min(1, sit * 1.3)) + shift * 0.4, y: floor - 0.03 - 0.21 * (1 - 0.06 * sit) }, ankle: { x: cx + k * foot, y: floor - 0.03 }, heel: { x: cx + k * foot, y: floor - 0.01 }, toe: { x: cx + k * (foot + 0.02), y: floor }, ear: { x: cx + k * 0.04 + shift, y: sy - 0.11 }, eye: { x: cx + k * 0.02 + shift, y: sy - 0.12 } };
    for (const [n, p] of Object.entries(pts)) lm[J[n + s]] = { x: p.x + rnd() * noise, y: p.y + rnd() * noise, z: 0, v: 0.96 };
  }
  lm[J.nose] = { x: cx + shift, y: sy - 0.105, z: 0, v: 0.97 };
  return { aspect: 1.6, lm };
}

// 관절 자리를 그대로 준 사람. 양쪽이 다르면 [왼쪽, 오른쪽]
export function pointMan(pts, noise = 0.003) {
  const lm = blank();
  for (const [n, p] of Object.entries(pts)) for (const [k, s] of [[0, 'L'], [1, 'R']]) { const q = Array.isArray(p) ? p[k] : p; lm[J[n + s]] = { x: q.x + rnd() * noise, y: q.y + rnd() * noise, z: 0, v: k ? 0.95 : 0.7 }; }
  const [e, h] = ['ear', 'shoulder'].map((n) => (Array.isArray(pts[n]) ? pts[n][1] : pts[n]));
  lm[J.nose] = { x: e.x + 0.05, y: e.y + (h.y > e.y ? 0.01 : -0.01), z: 0, v: 0.95 };
  return { aspect: 1.6, lm };
}
// 한 발을 뒤로 빼는 런지 (오른쪽을 봄). k: 0(섬) → 1(앉음), back: 뒤로 가는 발, thigh: 앉았을 때 앞 허벅지가 세로에서 기운 각
export function lungeMan({ k = 0, back = 'R', thigh = 82 } = {}) {
  const [sin, cos] = [(d) => Math.sin(rad(d)), (d) => Math.cos(rad(d))];
  const an = { x: 0.85, y: 0.9 };
  const kn = { x: an.x + LEN.shin * sin(12 * k), y: an.y - LEN.shin * cos(12 * k) };
  const hip = { x: kn.x - LEN.thigh * sin(thigh * k), y: kn.y - LEN.thigh * cos(thigh * k) };
  const kb = { x: hip.x - LEN.thigh * sin(8 * k), y: hip.y + LEN.thigh * cos(8 * k) };
  const ab = { x: kb.x - LEN.shin * sin(78 * k), y: kb.y + LEN.shin * cos(78 * k) };
  const sh = { x: hip.x + 0.02, y: hip.y - LEN.torso };
  const two = (front, rear) => (back === 'R' ? [front, rear] : [rear, front]);
  const by = (p, x, y) => ({ x: p.x + x, y: p.y + y });
  return pointMan({ hip, shoulder: sh, elbow: by(sh, 0.01, 0.14), wrist: by(sh, 0.05, 0.26), index: by(sh, 0.05, 0.28), ear: by(sh, 0.01, -0.11), eye: by(sh, 0.04, -0.12), knee: two(kn, kb), ankle: two(an, ab), heel: two(by(an, -0.03, 0.02), by(ab, -0.03, 0.02)), toe: two(by(an, 0.09, 0.03), by(ab, 0.09, 0.03)) }, 0.002);
}

// pose(k, 몇 번째) 를 reps 번 되풀이. k: 0(시작) → 1(힘쓰는 끝) → 0
export function clip(pose, { reps = 5, fps = 12, down = 1.2, hold = 0.25, up = 1.1, rest = 0.5, lead = 0.6 } = {}) {
  const out = [];
  const one = lead + reps * (down + hold + up + rest);
  const ease = (x) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2;
  for (let i = 0; i / fps < one; i++) {
    const t = i / fps;
    const u = t - lead;
    const n = Math.max(0, Math.min(reps - 1, Math.floor(u / (down + hold + up + rest))));
    const q = u - n * (down + hold + up + rest);
    const k = u < 0 ? 0 : q < down ? ease(q / down) : q < down + hold ? 1 : ease(1 - (q - down - hold) / up);
    out.push({ t, ...pose(k, n, q > down + hold) });
  }
  return out;
}
