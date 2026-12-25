// 동작을 만드는 공용 도구: 벡터, 팔 방향, 몸통 위치 계산, 카메라, 표시
export const DEG = Math.PI / 180;
export const { sin, cos } = Math;
export const mix = (a, b, t) => a + (b - a) * t;
export const mixV = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
export const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const add = (...vs) => vs[0].map((_, i) => vs.reduce((t, v) => t + v[i], 0));
export const mul = (v, k) => v.map((x) => x * k);
export const mirror = (v) => [-v[0], v[1], v[2]];
export const rotX = (v, deg) => { const [c, s] = [cos(deg * DEG), sin(deg * DEG)]; return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };

export const EASE = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  out: (t) => 1 - (1 - t) ** 2,
  linear2: (t) => mix(t, t * t * (3 - 2 * t), 0.45), // 여러 자세를 끊김 없이 이어 갈 때
};
// pose(u)를 a → b 로 움직이는 키프레임
export function sweep(pose, a, b, dur, ease = 'inOut', n = 24) {
  return Array.from({ length: n + 1 }, (_, i) => ({ t: (i / n) * dur, ease: 'linear', ...pose(mix(a, b, EASE[ease](i / n))) }));
}

// ---------- 팔 ----------
export const UA = 0.3; // 위팔 길이
export const FA = 0.355; // 팔꿈치 → 쥔 물건
export const SH = { chest: [0.2, 0.15, 0], hang: [0, 0, 0] };
// 위팔 방향 u, 아래팔 방향 f 로 손 위치와 팔꿈치 방향을 구함 (왼팔 기준)
export function arm(space, u, f, extra = {}, fa = FA) {
  const e = mul(norm(u), UA);
  const v = add(e, mul(norm(f), fa));
  const n = norm(v);
  const k = e[0] * n[0] + e[1] * n[1] + e[2] * n[2];
  return { space, p: add(SH[space], v), pole: norm(add(e, mul(n, -k))), ...extra };
}
export const flip = (h) => ({ ...h, p: mirror(h.p), pole: mirror(h.pole), ...(h.hd ? { hd: mirror(h.hd), palm: mirror(h.palm) } : {}) });
export const both = (h) => ({ handL: h, handR: flip(h) });
export const at = (space, p, pole, extra = {}) => ({ space, p, pole, ...extra });

// ---------- 몸통 / 다리 ----------
// 골반 → 가슴 위치 계산 (어깨 높이를 알아야 할 때)
export function chestAt(pose) {
  const p1 = pose.pelvis[0];
  const p2 = p1 + (pose.spine?.[0] || 0);
  const p3 = p2 + (pose.chest?.[0] || 0);
  return { at: add(pose.root, rotX([0, 0.12, 0], p1), rotX([0, 0.22, 0], p2)), pitch: p3 };
}
export const shoulderAt = (pose) => { const c = chestAt(pose); return add(c.at, rotX([0, 0.15, 0], c.pitch)); };
export const rootFromHip = (hip, pitch) => add(hip, rotX([0, 0.07, 0], pitch));
export const feet = (x, y, z, extra = {}) => ({ footL: [x, y, z], footR: [-x, y, z], ...extra });
export const knees = (p) => ({ kneePoleL: p, kneePoleR: mirror(p) });
export const yaws = (a) => ({ footYawL: a, footYawR: -a });
export const pitches = (a) => ({ footPitchL: a, footPitchR: a });

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 앞꿈치를 바닥에 붙인 채 뒤꿈치를 p도 든 발목 위치 (z = 발을 다 붙였을 때의 발목)
export const tiptoe = (x, z, p) => { const a = add([x, 0, z + 0.13], mul(rotX([0, -0.08, 0.13], p), -1)); a[1] += Math.max(0, 0.06 * sin(p * DEG) - 0.015 * cos(p * DEG)); return a; };

// ---------- 카메라 ----------
export const cam = (pos, target) => ({ pos, target });
export const CAM = {
  front34: cam([2.3, 1.55, 4.9], [0, 1.02, 0]),
  side34: cam([4.3, 1.75, 3.0], [0, 1.05, 0]),
  side: cam([5.3, 1.35, 1.0], [0, 0.98, 0]),
  back34: cam([-2.8, 1.8, -4.5], [0, 1.05, 0]),
  upper: cam([2.0, 1.8, 4.8], [0, 1.15, 0]),
  press: cam([0.9, 1.75, 5.9], [0, 1.3, 0]),
  bench: cam([4.6, 2.1, 3.6], [0, 0.75, -0.2]),
  benchSide: cam([5.9, 1.55, 0.6], [0, 0.78, -0.25]),
  benchHigh: cam([3.0, 3.5, 3.9], [0, 0.72, -0.2]),
  low34: cam([4.4, 1.3, 3.9], [0, 0.55, 0]),
  cable: cam([4.6, 1.8, 3.4], [0, 1.1, 0.35]),
};

// ---------- 표시 ----------
export const trail = (at_, label, labelOffset = [0.2, 0.04, 0]) => ({ type: 'trail', at: at_, ...(label ? { label, labelColor: 'red', labelOffset } : {}) });
export const dot = (at_, label, labelOffset, extra = {}) => ({ type: 'dot', at: at_, size: 0.09, label, labelOffset, ...extra });
export const core = (label, labelOffset = [0.48, 0, 0]) => ({ type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.12, label, labelColor: 'red', labelOffset, delay: 0.2 });
export const line = (from, to, label, labelOffset, extra = {}) => ({ type: 'line', from, to, label, labelOffset, delay: 0.2, ...extra });

// 두 단계(들기 / 내리기)로 된 기본 틀
export function two(d, pose, up, down) {
  const step = (s, a, b) => ({
    title: s[0], sub: s[1], tag: s.tag, focus: s.focus, camera: s.cam, hold: s.hold, keys: sweep(pose, a, b, s.t, s.ease), markers: s.m || [],
  });
  return { ...d, steps: [step(up, 0, 1), step(down, 1, 0)] };
}
export const S = (title, sub, t, camera, m, extra = {}) => Object.assign([title, sub], { t, cam: camera, m, ...extra });

export const PRONATED = [-1, 0, 0]; // 엄지가 안쪽
export const SUPINATED = [1, 0, 0]; // 엄지가 바깥쪽
export const FORWARD = [0, 0, 1];
export const STAND = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };

// ---------- 몸통 전체 위치 계산 (비틀기·기울이기 포함) ----------
const mat = ([x, y, z]) => { // YXZ 순서 회전
  const [a, b, c, d, e, f] = [cos(x * DEG), sin(x * DEG), cos(y * DEG), sin(y * DEG), cos(z * DEG), sin(z * DEG)];
  return [[c * e + d * b * f, -c * f + d * b * e, d * a], [a * f, a * e, -b], [-d * e + c * b * f, d * f + c * b * e, c * a]];
};
const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const mv = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
export function fk(pose) {
  const Z = [0, 0, 0];
  let R = mat(pose.pelvis || Z);
  let p = pose.root;
  const hips = [0.095, -0.095].map((x) => add(p, mv(R, [x, -0.07, 0])));
  const pelvis = { p, R };
  p = add(p, mv(R, [0, 0.12, 0])); R = mm(R, mat(pose.spine || Z));
  p = add(p, mv(R, [0, 0.22, 0])); R = mm(R, mat(pose.chest || Z));
  const chest = { p, R };
  const sh = [0.2, -0.2].map((x) => add(p, mv(R, [x, 0.15, 0])));
  p = add(p, mv(R, [0, 0.2, 0])); R = mm(R, mat(pose.neck || Z));
  p = add(p, mv(R, [0, 0.1, 0])); R = mm(R, mat(pose.head || Z));
  const head = { p, R };
  const on = (n, v) => add(n.p, mv(n.R, v)); // 관절 기준 좌표 → 세계 좌표
  return { pelvis, chest, head, on, hipL: hips[0], hipR: hips[1], shL: sh[0], shR: sh[1] };
}
// 팔을 world 방향 dir 로 뻗었을 때 쇄골이 돌아 올라간 어깨 위치 (mannequin.js clavicle 과 같은 계산). k: 1 왼쪽, -1 오른쪽
export function raisedShoulder(f, dir, k = 1) {
  const { p, R } = f.chest;
  const u = [0, 1, 2].map((j) => R[0][j] * dir[0] + R[1][j] * dir[1] + R[2][j] * dir[2]);
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const elev = Math.acos(Math.min(1, Math.max(-1, -u[1]))) / DEG;
  const [up, fwd] = [31 * step(40, 165, elev) * DEG, -14 * Math.min(1, Math.max(-0.6, u[2])) * step(20, 85, elev) * DEG];
  const [x, y, z] = [0.18, -0.03, -0.03]; // 쇄골 안쪽 끝 → 어깨
  const [a, b] = [x * cos(fwd) + z * sin(fwd), -x * sin(fwd) + z * cos(fwd)];
  return add(p, mv(R, [k * (0.02 + a * cos(up) - y * sin(up)), 0.18 + a * sin(up) + y * cos(up), 0.03 + b]));
}
// 여러 자세를 차례로 지나는 키프레임. poses: [[시간, 자세], ...], make(자세) 로 손 위치 등을 마저 계산
const mixAny = (a, b, t) => {
  if (typeof a === 'number') return mix(a, b, t);
  if (Array.isArray(a)) return a.map((x, i) => mixAny(x, b[i], t));
  if (a && typeof a === 'object') return Object.fromEntries(Object.keys(a).map((k) => [k, b[k] === undefined ? a[k] : mixAny(a[k], b[k], t)]));
  return a;
};
export const mixPose = mixAny;
export function chain(poses, make = (p) => p, fps = 14, ease = 'inOut') {
  const keys = [];
  for (let i = 0; i < poses.length - 1; i++) {
    const [t0, a] = poses[i];
    const [t1, b] = poses[i + 1];
    const n = Math.max(6, Math.round((t1 - t0) * fps));
    for (let k = i ? 1 : 0; k <= n; k++) keys.push({ t: mix(t0, t1, k / n), ease: 'linear', ...make(mixAny(a, b, EASE[ease](k / n)), mix(t0, t1, k / n)) });
  }
  return keys;
}
export const hold = (pose, t) => [{ t: 0, ...pose }, { t, ...pose }];
