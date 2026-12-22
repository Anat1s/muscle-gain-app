// 부위별 보강 운동 시연 29개
// 각 동작은 pose(u) 하나로 정의: u = 0(시작) → 1(끝). sweep()이 촘촘한 키프레임으로 바꿔 관절이 호를 그리며 움직임
// 좌표와 markers 설명은 demos.js, 기구 종류는 gear.js 참고
const DEG = Math.PI / 180;
const { sin, cos } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const mixV = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const add = (...vs) => vs[0].map((_, i) => vs.reduce((t, v) => t + v[i], 0));
const mul = (v, k) => v.map((x) => x * k);
const mirror = (v) => [-v[0], v[1], v[2]];
const rotX = (v, deg) => { const [c, s] = [cos(deg * DEG), sin(deg * DEG)]; return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };

const EASE = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  out: (t) => 1 - (1 - t) ** 2,
};
// pose(u)를 a → b 로 움직이는 키프레임
function sweep(pose, a, b, dur, ease = 'inOut', n = 24) {
  return Array.from({ length: n + 1 }, (_, i) => ({ t: (i / n) * dur, ease: 'linear', ...pose(mix(a, b, EASE[ease](i / n))) }));
}

// ---------- 팔 ----------
const UA = 0.3; // 위팔 길이
const FA = 0.355; // 팔꿈치 → 쥔 물건
const SH = { chest: [0.2, 0.15, 0], hang: [0, 0, 0] };
// 위팔 방향 u, 아래팔 방향 f 로 손 위치와 팔꿈치 방향을 구함 (왼팔 기준)
function arm(space, u, f, extra = {}, fa = FA) {
  const e = mul(norm(u), UA);
  const v = add(e, mul(norm(f), fa));
  const n = norm(v);
  const k = e[0] * n[0] + e[1] * n[1] + e[2] * n[2];
  return { space, p: add(SH[space], v), pole: norm(add(e, mul(n, -k))), ...extra };
}
const flip = (h) => ({ ...h, p: mirror(h.p), pole: mirror(h.pole), ...(h.hd ? { hd: mirror(h.hd), palm: mirror(h.palm) } : {}) });
const both = (h) => ({ handL: h, handR: flip(h) });
const at = (space, p, pole, extra = {}) => ({ space, p, pole, ...extra });

// ---------- 몸통 / 다리 ----------
// 골반 → 가슴 위치 계산 (어깨 높이를 알아야 할 때)
function chestAt(pose) {
  const p1 = pose.pelvis[0];
  const p2 = p1 + (pose.spine?.[0] || 0);
  const p3 = p2 + (pose.chest?.[0] || 0);
  return { at: add(pose.root, rotX([0, 0.12, 0], p1), rotX([0, 0.22, 0], p2)), pitch: p3 };
}
const shoulderAt = (pose) => { const c = chestAt(pose); return add(c.at, rotX([0, 0.15, 0], c.pitch)); };
const rootFromHip = (hip, pitch) => add(hip, rotX([0, 0.07, 0], pitch));
const feet = (x, y, z, extra = {}) => ({ footL: [x, y, z], footR: [-x, y, z], ...extra });
const knees = (p) => ({ kneePoleL: p, kneePoleR: mirror(p) });
const yaws = (a) => ({ footYawL: a, footYawR: -a });
const pitches = (a) => ({ footPitchL: a, footPitchR: a });

// ---------- 카메라 ----------
const cam = (pos, target) => ({ pos, target });
const CAM = {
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
const trail = (at_, label, labelOffset = [0.2, 0.04, 0]) => ({ type: 'trail', at: at_, ...(label ? { label, labelColor: 'red', labelOffset } : {}) });
const dot = (at_, label, labelOffset, extra = {}) => ({ type: 'dot', at: at_, size: 0.09, label, labelOffset, ...extra });
const core = (label, labelOffset = [0.48, 0, 0]) => ({ type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.12, label, labelColor: 'red', labelOffset, delay: 0.2 });
const line = (from, to, label, labelOffset, extra = {}) => ({ type: 'line', from, to, label, labelOffset, delay: 0.2, ...extra });

// 두 단계(들기 / 내리기)로 된 기본 틀
function two(d, pose, up, down) {
  const step = (s, a, b) => ({
    title: s[0], sub: s[1], tag: s.tag, camera: s.cam, hold: s.hold, keys: sweep(pose, a, b, s.t, s.ease), markers: s.m || [],
  });
  return { ...d, steps: [step(up, 0, 1), step(down, 1, 0)] };
}
const S = (title, sub, t, camera, m, extra = {}) => Object.assign([title, sub], { t, cam: camera, m, ...extra });

const PRONATED = [-1, 0, 0]; // 엄지가 안쪽
const SUPINATED = [1, 0, 0]; // 엄지가 바깥쪽
const FORWARD = [0, 0, 1];
const STAND = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };

const list = [];

// ==================== 어깨 ====================
list.push(two({
  id: 'barbell-ohp', title: 'OVERHEAD', subtitle: 'PRESS',
  grip: { hand: 'bar', thumb: PRONATED, exact: true, extend: 6 }, prop: { type: 'barbell' }, base: { ...STAND, ...feet(0.14, 0.08, 0) },
  introCamera: cam([2.6, 1.9, 5.2], [0, 1.25, 0]),
}, (u) => ({
  // 얼굴 앞을 지나는 동안 바는 살짝 앞, 머리는 살짝 뒤
  ...both(at('chest', [0.27, mix(0.165, 0.805, u), mix(0.16, 0.19, sin(Math.min(1, u * 2) * Math.PI / 2)) - 0.18 * Math.max(0, (u - 0.5) * 2) ** 1.4], [0.75, -1, mix(0.5, -0.1, u)])),
  head: [-13 * sin(Math.min(1, u * 1.25) * Math.PI), 0, 0], chest: [mix(-5, -1, u), 0, 0],
}), S('PRESS', '배와 엉덩이에 힘, 바는 머리 위로 곧게', 1.6, CAM.press, [trail('handL', 'STRAIGHT UP', [0.2, -0.3, 0])], { ease: 'out', hold: 0.6 }),
S('LOWER', '바는 얼굴 가까이, 쇄골까지 천천히', 2.0, CAM.side34, [core('RIBS DOWN')])));

list.push(two({
  id: 'lateral-raise', title: 'LATERAL', subtitle: 'RAISE',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, base: STAND,
  introCamera: cam([1.6, 1.7, 5.4], [0, 1.1, 0]),
}, (u) => {
  const a = mix(14, 86, u) * DEG;
  const b = mix(10, 80, u) * DEG;
  return both(arm('chest', [sin(a) * 0.95, -cos(a), sin(a) * 0.3], [sin(b) * 0.92, -cos(b), 0.12 + sin(b) * 0.4]));
}, S('RAISE', '손이 아니라 팔꿈치를 든다는 느낌으로', 1.4, CAM.front34, [trail('handL', 'ARC', [0.1, 0.12, 0]), trail('handR')], { ease: 'out', hold: 0.5, tag: 'SHOULDER HEIGHT' }),
S('LOWER', '2초 동안 천천히 버티며 내리기', 2.2, CAM.upper, [line('shoulderL', 'elbowL', 'LEAD WITH ELBOW', [0.05, 0.12, 0])])));

const HINGE = { root: [0, 0.945, -0.19], pelvis: [52, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], neck: [-18, 0, 0], head: [-12, 0, 0] };
list.push(two({
  id: 'rear-delt-fly', title: 'REAR DELT', subtitle: 'FLY',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, base: { ...HINGE, ...feet(0.13, 0.08, 0) },
  introCamera: cam([2.4, 1.7, 4.9], [0, 0.95, 0.1]),
}, (u) => {
  const a = mix(4, 80, u) * DEG;
  return both(arm('hang', [sin(a), -cos(a), 0.04], [sin(a - 0.28), -cos(a - 0.28), 0.08]));
}, S('OPEN', '팔을 옆으로 벌려 어깨 뒤쪽으로', 1.4, cam([1.8, 1.7, 5.1], [0, 0.95, 0.1]), [trail('handL', 'WIDE ARC', [0.05, 0.14, 0]), trail('handR')], { ease: 'out', hold: 0.5 }),
S('CONTROL', '등은 편 채, 반동 없이 내리기', 2.0, cam([4.9, 1.7, 1.9], [0, 0.95, 0.1]), [line('pelvis', 'head', 'FLAT BACK', [0, 0.16, 0])])));

// 원판은 스티어링과 같은 방법으로 쥠
list.push(two({
  id: 'front-plate-raise', title: 'PLATE', subtitle: 'FRONT RAISE',
  grip: { hand: 'plate', thumb: 'plateUp', plate: 0.222, along: 0.07, palm: 0.013 }, prop: { type: 'plate', normal: [0, 0, 1] }, base: { ...STAND, ...feet(0.15, 0.08, 0) },
  introCamera: cam([2.8, 1.6, 4.6], [0, 1.15, 0]),
}, (u) => {
  const a = mix(-62, 14, u) * DEG;
  return { ...both(at('chest', [0.17, 0.15 + 0.555 * sin(a), 0.555 * cos(a)], [1, -0.3, -0.1])), chest: [mix(-2, -5, u), 0, 0] };
}, S('RAISE', '팔을 살짝 굽힌 채 눈높이까지', 1.5, CAM.side34, [trail('handL', 'EYE LEVEL', [0, 0.16, 0.1])], { ease: 'out', hold: 0.8, tag: 'HOLD 1 SEC' }),
S('LOWER', '허리를 젖히지 말고 천천히', 2.0, CAM.side, [core('NO SWING', [0, 0.14, 0.32])])));

list.push(two({
  id: 'face-pull', title: 'FACE', subtitle: 'PULL',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'cable', kind: 'rope', from: [0, 1.78, 1.42], near: -1, ring: 0.16 },
  gear: [{ type: 'tower', at: [0, 0, 1.6], yaw: 180, pulley: 1.78 }],
  base: { ...STAND, root: [0, 0.985, -0.08], ...feet(0.13, 0.08, 0), footL: [0.13, 0.08, 0.14], footR: [-0.13, 0.08, -0.2], pelvis: [-3, 0, 0] },
  introCamera: cam([-4.4, 1.9, 2.4], [0, 1.15, 0.45]),
}, (u) => both(arm('chest', norm(mixV([0.0, 0.12, 1], [0.97, -0.02, 0.2], u)), norm(mixV([-0.3, 0.12, 1], [-0.12, 0.62, 0.62], u)), { thumb: mixV([0, 0.8, -0.6], [-0.1, 0.55, -0.85], u) })),
S('PULL', '로프를 얼굴 쪽으로, 팔꿈치는 높게', 1.4, cam([4.6, 1.9, 2.2], [0, 1.2, 0.45]), [trail('elbowL', 'ELBOWS HIGH', [0, 0.14, -0.1])], { ease: 'out', hold: 0.7 }),
S('RETURN', '끌려가지 말고 천천히 돌려보내기', 1.9, cam([-3.4, 2.0, -3.9], [0, 1.2, 0.3]), [dot('shoulderL', 'REAR DELT', [0, 0.14, -0.1], { labelColor: 'red' })])));

list.push(two({
  id: 'shrug', title: 'DUMBBELL', subtitle: 'SHRUG',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, base: STAND,
  introCamera: cam([1.8, 1.7, 5.0], [0, 1.1, 0]),
}, (u) => ({ ...both(at('hang', [0.14, -0.9, 0.03], [0.3, 0, -1])), shrug: 16 * u }),
S('SHRUG', '팔은 펴고 어깨만 귀 쪽으로', 1.1, CAM.upper, [{ type: 'path', pts: [[0.44, 1.42, 0], [0.44, 1.62, 0]], label: 'UP', labelColor: 'red', labelAt: 'start', labelOffset: [0, -0.07, 0] }, { type: 'path', pts: [[-0.44, 1.42, 0], [-0.44, 1.62, 0]] }], { ease: 'out', hold: 0.9, tag: 'HOLD 1 SEC' }),
S('LOWER', '돌리지 말고 곧게, 끝까지 내리기', 1.8, CAM.back34, [line('shoulderL', 'shoulderR', 'NO ROLLING', [0, 0.16, 0])])));

// ==================== 팔 ====================
const curlArm = (space, u, f0, f1, extra) => (t) => { const a = mix(f0, f1, t) * DEG; return arm(space, u, [mix(u[0], 0.06, t), -cos(a), sin(a)], extra); };
list.push(two({
  id: 'barbell-curl', title: 'BARBELL', subtitle: 'CURL',
  grip: { hand: 'bar', thumb: SUPINATED, exact: true }, prop: { type: 'barbell' }, base: { ...STAND, ...feet(0.13, 0.08, 0) },
  introCamera: cam([2.4, 1.6, 4.8], [0, 1.08, 0]),
}, (u) => both(curlArm('chest', [0.13, -1, mix(0.12, 0.2, u)], 21, 132)(u)),
S('CURL', '팔꿈치는 옆구리에 고정, 허리 반동 없이', 1.4, CAM.side34, [trail('handL', 'ARC', [0, 0.05, 0.2]), dot('elbowL', 'PINNED', [0.02, -0.12, -0.12])], { ease: 'out', hold: 0.5 }),
S('LOWER', '3초 동안 끝까지 펴기', 2.6, CAM.front34, [core('NO SWING')])));

list.push(two({
  id: 'hammer-curl', title: 'HAMMER', subtitle: 'CURL',
  grip: { hand: 'bar', thumb: 'flex', exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, base: STAND,
  introCamera: cam([2.4, 1.6, 4.6], [0, 1.08, 0]),
}, (u) => both(curlArm('chest', [0.2, -1, mix(0.0, 0.12, u)], 12, 126)(u)),
S('CURL', '손바닥이 서로 마주 보게, 엄지가 위로', 1.3, CAM.side34, [trail('handL', 'THUMBS UP', [0, 0.1, 0.22])], { ease: 'out', hold: 0.5 }),
S('LOWER', '팔꿈치 고정, 천천히 내리기', 2.3, CAM.front34, [dot('elbowL', 'PINNED', [0.2, -0.02, 0])])));

const RECLINE = { root: [0, 0.592, -0.05], pelvis: [-34, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [6, 0, 0], head: [6, 0, 0] };
list.push(two({
  id: 'incline-curl', title: 'INCLINE', subtitle: 'DUMBBELL CURL',
  grip: { hand: 'bar', thumb: SUPINATED, space: 'world', exact: true }, prop: { type: 'dumbbells', axis: 'hand' },
  gear: [{ type: 'seat', h: 0.398, root: RECLINE.root, pitch: -34, len: 0.86 }],
  base: { ...RECLINE, ...feet(0.2, 0.08, 0.5), ...knees([0.25, 1, 0.8]) },
  introCamera: cam([3.6, 1.7, 4.4], [0, 0.8, 0]),
}, (u) => both(curlArm('hang', [0.3, -1, mix(-0.03, 0.03, u)], 10, 128, { thumb: norm(mixV([0.25, 0, 1], [1, 0, -0.3], Math.min(1, u * 1.6))) })(u)),
S('CURL', '팔꿈치만 굽히며 손바닥을 위로 돌리기', 1.5, cam([4.8, 1.5, 2.6], [0, 0.8, 0]), [trail('handL', 'ARC', [0, 0.05, 0.2]), dot('elbowL', 'ELBOW BACK', [0, -0.14, -0.2])], { ease: 'out', hold: 0.5 }),
S('STRETCH', '맨 아래에서 이두를 충분히 늘리기', 2.6, cam([3.0, 1.7, 4.6], [0, 0.8, 0]), [dot('handL', 'FULL STRETCH', [0.1, -0.13, 0.1], { labelColor: 'red' })])));

// 벤치에 누운 자세
const LIE = {
  root: [0, 0.583, 0], pelvis: [-90, 0, 0], spine: [-2, 0, 0], chest: [2, 0, 0], neck: [4, 0, 0], head: [2, 0, 0],
  ...feet(0.23, 0.08, 0.44), ...knees([0.35, 0.8, 1]), ...yaws(16),
};
const FLAT = [{ type: 'bench', h: 0.44, len: 1.24, at: [0, 0, -0.42] }];
list.push(two({
  id: 'close-grip-bench', title: 'CLOSE-GRIP', subtitle: 'BENCH PRESS',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'barbell' }, gear: FLAT, base: LIE, introCamera: CAM.bench,
}, (u) => both(at('chest', [0.19, mix(-0.045, 0.13, u), mix(0.165, 0.645, u)], [mix(0.7, 0.9, u), -1, -0.2])),
S('PRESS', '손은 어깨너비, 팔꿈치는 몸 가까이', 1.4, CAM.bench, [trail('handL', 'ELBOWS IN', [0.1, 0.12, 0.1])], { ease: 'out', hold: 0.5 }),
S('LOWER', '가슴 아래쪽으로 천천히', 2.0, CAM.benchHigh, [line('handL', 'handR', 'SHOULDER WIDTH', [0, 0.14, 0])])));

list.push(two({
  id: 'skull-crusher', title: 'LYING TRICEPS', subtitle: 'EXTENSION',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'barbell' }, gear: FLAT, base: LIE, introCamera: CAM.bench,
}, (u) => {
  const a = mix(27, 108, u) * DEG; // 아래팔이 머리 쪽으로 눕는 각도
  return both(arm('chest', [-0.02, 0.3, 1], [-0.05, sin(a), cos(a)]));
}, S('LOWER', '위팔은 고정, 팔꿈치만 굽혀 이마 뒤로', 2.1, CAM.benchSide, [trail('handL', 'BEHIND HEAD', [0, 0.05, -0.28]), dot('elbowL', 'ELBOW STILL', [0, 0.08, 0.28])], { hold: 0.4 }),
S('EXTEND', '팔꿈치를 펴서 위로', 1.4, CAM.benchHigh, [trail('handL', 'UP', [0.1, 0.14, 0])], { ease: 'out' })));

list.push(two({
  id: 'cable-pushdown', title: 'CABLE', subtitle: 'PUSHDOWN',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'cable', kind: 'bar', len: 0.52, from: [0, 2.05, 0.56] },
  gear: [{ type: 'tower', at: [0, 0, 0.74], yaw: 180, pulley: 2.05 }],
  base: { ...STAND, root: [0, 0.985, -0.1], pelvis: [9, 0, 0], neck: [-3, 0, 0], ...feet(0.13, 0.08, 0) }, introCamera: cam([-4.6, 1.9, 1.6], [0, 1.15, 0.2]),
}, (u) => { const a = mix(108, 24, u) * DEG; return both(arm('chest', [0.17, -1, 0.24], [-0.1, -cos(a), sin(a)])); },
S('PUSH DOWN', '팔꿈치는 옆구리에 붙이고 고정', 1.3, cam([5.0, 1.7, 0.4], [0, 1.15, 0.2]), [trail('handL', 'ARC', [0, -0.02, 0.24]), dot('elbowL', 'PINNED', [0, -0.02, -0.26])], { ease: 'out', hold: 0.8, tag: 'SQUEEZE 1 SEC' }),
S('RETURN', '아래팔이 수평보다 조금 위까지', 1.9, cam([-3.6, 1.9, -3.4], [0, 1.15, 0.2]), [dot('elbowR', 'TRICEPS', [0, 0.12, -0.12], { labelColor: 'red' })])));

const SIT = { root: [0, 0.632, -0.02], pelvis: [22, 0, 0], spine: [16, 0, 0], chest: [12, 0, 0], neck: [-14, 0, 0], head: [-6, 0, 0] };
list.push(two({
  id: 'wrist-curl', title: 'WRIST', subtitle: 'CURL',
  grip: { hand: 'bar', thumb: SUPINATED, space: 'world', at: 'wrist' }, prop: { type: 'dumbbells', axis: 'hand' },
  gear: [{ type: 'bench', h: 0.44, len: 1.0, at: [0, 0, -0.3] }],
  base: { ...SIT, ...feet(0.21, 0.08, 0.43), ...knees([0.3, 1, 0.8]), ...yaws(6) }, introCamera: cam([3.0, 1.7, 4.3], [0, 0.75, 0.15]),
}, (u) => both(at('world', [0.195, 0.672, 0.53], [0.4, 0, -1], { wrist: mix(48, -50, u) })),
S('CURL UP', '전완은 허벅지에 고정, 손목만 말아 올리기', 1.2, cam([4.2, 1.35, 2.2], [0, 0.72, 0.25]), [trail('handL', 'WRIST ONLY', [0, 0.14, 0.1])], { ease: 'out', hold: 0.5 }),
S('LOWER', '손끝까지 굴려 내리기', 1.8, cam([2.4, 1.6, 4.2], [0, 0.72, 0.2]), [dot('handL', 'SLOW', [0.16, 0.03, 0.05], { labelColor: 'red' })])));

// ==================== 가슴 ====================
list.push(two({
  id: 'db-bench', title: 'DUMBBELL', subtitle: 'BENCH PRESS',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, gear: FLAT, base: LIE, introCamera: CAM.bench,
}, (u) => both(at('chest', [mix(0.4, 0.21, u ** 1.3), mix(0.0, 0.13, u), mix(0.15, 0.64, u)], [1, mix(-0.65, -0.4, u), -0.7])),
S('PRESS', '가슴을 모으는 느낌으로 위로', 1.4, CAM.bench, [trail('handL', 'IN & UP', [0.12, 0.12, 0]), trail('handR')], { ease: 'out', hold: 0.5 }),
S('LOWER', '가슴 옆까지 깊게, 팔꿈치는 45~70도', 2.1, CAM.benchHigh, [line('shoulderL', 'elbowL', '45–70°', [0.05, 0.13, 0])])));

list.push(two({
  id: 'db-fly', title: 'DUMBBELL', subtitle: 'FLY',
  grip: { hand: 'bar', thumb: [0, 1, 0], exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, gear: FLAT, base: LIE, introCamera: CAM.bench,
}, (u) => {
  const a = mix(0, 80, u) * DEG;
  const b = a + mix(34, 20, u) * DEG; // 팔꿈치는 살짝 굽힌 각도 유지
  return both(arm('chest', [cos(a), -0.12, sin(a)], [cos(b), -0.06, sin(b)]));
}, S('OPEN', '큰 나무를 껴안듯 넓게 벌리기', 2.2, cam([1.3, 2.3, 5.4], [0, 0.85, -0.2]), [trail('handL', 'WIDE ARC', [0.02, 0.14, 0]), trail('handR')], { hold: 0.4 }),
S('SQUEEZE', '팔꿈치 각도 그대로 가슴으로 모으기', 1.5, CAM.benchHigh, [dot('elbowL', 'SAME ANGLE', [0.05, -0.12, 0.1])], { ease: 'out' })));
{ // 플라이는 위(모은 자세)에서 시작
  const d = list[list.length - 1];
  const p = (s) => s.keys.slice();
  const [a, b] = d.steps.map(p);
  d.steps[0].keys = a.map((k, i) => ({ ...a[a.length - 1 - i], t: k.t }));
  d.steps[1].keys = b.map((k, i) => ({ ...b[b.length - 1 - i], t: k.t }));
}

list.push(two({
  id: 'cable-crossover', title: 'CABLE', subtitle: 'CROSSOVER',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'cable', kind: 'single', from: [1.16, 1.98, -0.12] },
  gear: [{ type: 'tower', at: [1.34, 0, -0.12], yaw: -90, pulley: 1.98 }, { type: 'tower', at: [-1.34, 0, -0.12], yaw: 90, pulley: 1.98 }],
  base: { ...STAND, root: [0, 0.955, 0], pelvis: [12, 0, 0], spine: [4, 0, 0], neck: [-6, 0, 0], footL: [0.12, 0.08, 0.26], footR: [-0.13, 0.122, -0.3], footPitchR: 16 },
  introCamera: cam([1.2, 1.7, 6.9], [0, 1.1, 0]),
}, (u) => {
  const a = mix(-8, 82, u) * DEG;
  const b = a + mix(24, 56, u) * DEG;
  const [e, g] = [mix(-0.12, -0.75, u), mix(0.1, -0.5, u)];
  return both(arm('chest', norm([cos(a), e, sin(a)]), norm([cos(b), g, sin(b)]), { thumb: mixV([0, 0.75, 0.6], [0, 0.85, 0.45], u) }));
}, S('SQUEEZE', '가슴 앞에서 손을 모으고 1초', 1.6, cam([1.0, 1.7, 6.6], [0, 1.1, 0]), [trail('handL', 'HUG', [0.16, 0.06, 0]), trail('handR')], { ease: 'out', hold: 0.8, tag: 'HOLD 1 SEC' }),
S('OPEN', '팔꿈치 각도 그대로 천천히 벌리기', 2.1, cam([3.9, 2.4, 4.8], [0, 1.1, 0]), [dot('elbowL', 'SAME ANGLE', [0.05, 0.13, 0])])));

// 엎드려 버티는 자세: 발목을 축으로 몸이 한 줄로 기울어짐. a = 바닥과 이루는 각도
function planked(a, ankle, legLen = 0.866) {
  const d = [0, sin(a * DEG), cos(a * DEG)];
  const hip = add([0, ankle[1], ankle[2]], mul(d, legLen));
  return { root: add(hip, mul(d, 0.07)), pelvis: [90 - a, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0] };
}
const TOES = { ...feet(0.09, 0.2, -0.72), ...pitches(66), ...yaws(2), ...knees([0, -1, 0.2]) };
list.push(two({
  id: 'push-up', title: 'PUSH-UP', subtitle: 'BASICS',
  grip: { hand: 'floor', at: 'wrist' }, base: { ...TOES, neck: [-8, 0, 0], head: [-6, 0, 0] }, introCamera: cam([4.7, 1.6, 3.6], [0, 0.4, 0]),
}, (u) => ({
  ...planked(mix(16.6, 1.6, u), [0, 0.2, -0.72]),
  ...both(at('world', [0.29, 0.036, 0.62], [0.75, 0.25, -1], { hd: [-0.06, 0, 1], palm: [0, -1, 0] })),
}), S('LOWER', '머리부터 발뒤꿈치까지 일직선으로', 2.0, cam([5.6, 1.25, 1.6], [0, 0.4, 0]), [line('head', 'kneeL', 'ONE LINE', [0, 0.3, 0])], { hold: 0.3 }),
S('PUSH', '바닥을 밀어내며, 팔꿈치는 45도', 1.3, cam([3.2, 2.4, 4.6], [0, 0.4, 0]), [dot('elbowL', '45°', [0.16, 0.1, 0], { labelColor: 'red' })], { ease: 'out' })));

// ==================== 등 ====================
const ROWING = { pelvis: [70, 0, 0], spine: [6, 0, 0], chest: [2, 0, 0], neck: [-22, 0, 0], head: [-14, 0, 0], root: rootFromHip([0, 0.925, -0.3], 70) };
const rowSh = shoulderAt(ROWING);
list.push(two({
  id: 'one-arm-row', title: 'ONE-ARM', subtitle: 'DUMBBELL ROW',
  grip: { L: { hand: 'floor', at: 'wrist' }, R: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true } }, prop: { type: 'dumbbells', axis: 'hand', hand: 'R' },
  gear: [{ type: 'bench', h: 0.44, len: 1.2, at: [0.15, 0, 0.02] }],
  base: {
    ...ROWING, footL: [0.11, 0.575, -0.7], footPitchL: 140, footYawL: 0, kneePoleL: [0, -1, 0.9], footR: [-0.15, 0.08, -0.24], footYawR: -10, kneePoleR: [-0.2, 0, 1],
    handL: at('world', [0.19, 0.476, rowSh[2] + 0.02], [1, 0.2, -0.6], { hd: [0, 0, 1], palm: [0, -1, 0] }),
  },
  introCamera: cam([-4.3, 1.9, 3.3], [0, 0.8, 0]),
}, (u) => {
  const a = mix(2, 104, u) * DEG;
  return { handR: flip(arm('hang', [0.34, -cos(a), -sin(a)], [0.04, -1, mix(0.04, 0.1, u)])), chest: [2, 0, 0] };
}, S('PULL', '팔꿈치를 골반 쪽으로 당기기', 1.3, cam([-4.9, 1.6, 1.9], [0, 0.8, 0]), [trail('elbowR', 'ELBOW TO HIP', [0, 0.16, -0.05])], { ease: 'out', hold: 0.5 }),
S('LOWER', '몸통은 돌리지 말고 광배를 늘리기', 2.0, cam([-2.8, 2.1, 4.4], [0, 0.8, 0]), [line('shoulderL', 'shoulderR', 'SQUARE', [-0.02, 0.16, 0])])));

const ROW_HIP = [0, 0.405, 0.03];
list.push(two({
  id: 'seated-row', title: 'SEATED', subtitle: 'CABLE ROW',
  grip: { hand: 'bar', thumb: [0, 1, 0], space: 'world', exact: true }, prop: { type: 'cable', kind: 'v', from: [0, 0.6, 1.5], ring: 0.15 },
  gear: [{ type: 'rower', h: 0.275, foot: [0, 0.3, 0.895, -12] }, { type: 'tower', at: [0, 0, 1.68], yaw: 180, pulley: 0.6 }],
  base: { ...feet(0.13, 0.27, 0.79), ...pitches(-78), ...yaws(4), ...knees([0.2, 1, 0.2]) }, introCamera: cam([4.6, 1.7, 3.0], [0, 0.72, 0.4]),
}, (u) => {
  const p = mix(16, -7, u);
  const pose = { root: rootFromHip(ROW_HIP, p), pelvis: [p, 0, 0], spine: [mix(6, 0, u), 0, 0], chest: [mix(5, -5, u), 0, 0], neck: [mix(-8, 2, u), 0, 0], head: [mix(-8, 2, u), 0, 0] };
  const sh = shoulderAt(pose);
  const start = [0.06, 0.72, sh[2] + 0.6];
  const end = [0.065, 0.69, 0.235];
  return { ...pose, ...both(at('world', mixV(start, end, u), norm(mixV([0.6, -1, 0], [0.6, -0.8, -0.8], u)))) };
}, S('PULL', '가슴 펴고 손잡이를 배꼽 쪽으로', 1.4, cam([5.2, 1.4, 1.4], [0, 0.72, 0.4]), [trail('elbowL', 'ELBOWS BACK', [0, 0.16, -0.1])], { ease: 'out', hold: 0.6 }),
S('STRETCH', '풀 때 날개뼈까지 앞으로 늘리기', 2.0, cam([-3.7, 2.1, -3.0], [0, 0.75, 0.35]), [line('pelvis', 'head', 'TALL SPINE', [0, 0.2, 0])])));

list.push(two({
  id: 'straight-arm-pulldown', title: 'STRAIGHT-ARM', subtitle: 'PULLDOWN',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'cable', kind: 'bar', len: 0.62, from: [0, 2.05, 1.05] },
  gear: [{ type: 'tower', at: [0, 0, 1.23], yaw: 180, pulley: 2.05 }],
  base: { ...STAND, root: [0, 0.965, -0.16], pelvis: [22, 0, 0], spine: [3, 0, 0], neck: [-10, 0, 0], head: [-6, 0, 0], ...feet(0.13, 0.08, 0) }, introCamera: cam([4.8, 1.8, 2.4], [0, 1.1, 0.35]),
}, (u) => { const a = mix(26, -74, u) * DEG; return both(arm('hang', [0.05, sin(a) - 0.12, cos(a)], [0.0, sin(a) + 0.03, cos(a) + 0.03])); },
S('SWEEP DOWN', '팔은 거의 편 채 허벅지까지', 1.5, cam([5.2, 1.6, 0.9], [0, 1.1, 0.35]), [trail('handL', 'BIG ARC', [0, 0.02, 0.26])], { ease: 'out', hold: 0.6 }),
S('RETURN', '광배가 늘어나는 걸 느끼며 올리기', 2.1, cam([-3.6, 2.0, -3.4], [0, 1.1, 0.3]), [dot('shoulderL', 'LATS', [0.05, -0.24, -0.1], { labelColor: 'red' })])));

const HY_HIP = [0, 0.98, 0.06];
const HY_AN = add(HY_HIP, mul([0, -sin(45 * DEG), -cos(45 * DEG)], 0.862));
list.push(two({
  id: 'back-extension', title: 'BACK', subtitle: 'EXTENSION',
  grip: { hand: 'flat', at: 'wrist', space: 'chest' }, gear: [{ type: 'hyper', hip: HY_HIP, ankle: HY_AN }],
  base: { footL: [0.1, HY_AN[1], HY_AN[2]], footR: [-0.1, HY_AN[1], HY_AN[2]], ...pitches(45), ...yaws(4), ...knees([0, -0.7, 0.7]) }, introCamera: cam([4.7, 1.7, 3.0], [0, 0.85, 0.1]),
}, (u) => { // u 0 = 숙인 자세, 1 = 몸이 일직선
  const p = mix(98, 46, u);
  return {
    root: rootFromHip(HY_HIP, p), pelvis: [p, 0, 0], spine: [mix(10, 0, u), 0, 0], chest: [mix(8, 0, u), 0, 0], neck: [mix(-4, -4, u), 0, 0], head: [mix(0, -4, u), 0, 0],
    handL: at('chest', [-0.02, 0.05, 0.195], [0.8, -1, 0.35], { hd: [-1, 0.45, -0.12], palm: [-0.1, 0, -1] }),
    handR: at('chest', [0.02, 0.0, 0.235], [-0.8, -1, 0.35], { hd: [1, 0.45, -0.2], palm: [0.1, 0, -1] }),
  };
}, S('RAISE', '엉덩이 힘으로 몸이 일직선이 될 때까지', 1.6, cam([5.3, 1.5, 1.2], [0, 0.85, 0.1]), [trail('head', 'STRAIGHT LINE', [0, 0.18, 0]), dot('pelvis', 'GLUTES', [0, 0.2, -0.2], { labelColor: 'red' })], { ease: 'out', hold: 0.6 }),
S('FOLD', '허리가 아니라 엉덩이에서 접기', 2.2, cam([3.6, 2.2, 4.0], [0, 0.85, 0.1]), [dot('pelvis', 'HINGE HERE', [0.1, 0.22, 0], { labelColor: 'red' })])));

// ==================== 하체 ====================
list.push(two({
  id: 'bulgarian-split-squat', title: 'BULGARIAN', subtitle: 'SPLIT SQUAT',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true }, prop: { type: 'dumbbells', axis: 'hand' },
  gear: [{ type: 'bench', h: 0.44, len: 1.0, cross: true, at: [0, 0, -0.72] }],
  base: { footL: [0.1, 0.08, 0.32], footYawL: 4, kneePoleL: [0.12, 0, 1], footR: [-0.12, 0.52, -0.62], footPitchR: 142, footYawR: 0, kneePoleR: [-0.05, -1, 0.75] },
  introCamera: cam([4.3, 1.7, 3.6], [0, 0.95, -0.1]),
}, (u) => ({
  root: [0, mix(0.94, 0.62, u), mix(0.03, -0.03, u)], pelvis: [mix(5, 14, u), 0, 0], spine: [mix(1, 4, u), 0, 0], chest: [mix(0, 2, u), 0, 0], neck: [mix(-2, -8, u), 0, 0], head: [mix(0, -6, u), 0, 0],
  ...both(at('hang', [mix(0.13, 0.16, u), -0.63, 0.02], [0.3, 0, -1])),
}), S('DOWN', '뒷무릎이 바닥에 가까워질 때까지', 2.0, cam([5.4, 1.35, 1.3], [0, 0.9, -0.1]), [trail('kneeR', 'KNEE DOWN', [0, -0.02, -0.3])], { hold: 0.4 }),
S('DRIVE', '앞발 전체로 바닥을 밀며 일어서기', 1.5, cam([3.4, 1.5, 4.5], [0, 0.9, -0.1]), [{ type: 'ring', at: 'footL', r: 0.12, label: 'FULL FOOT', labelColor: 'red' }], { ease: 'out' })));

const G_UP = { root: [0, 1.0, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-3, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };
const G_DOWN = { root: [0, 0.56, -0.15], pelvis: [21, 0, 0], spine: [6, 0, 0], chest: [0, 0, 0], neck: [-12, 0, 0], head: [-10, 0, 0] };
const goblet = both(at('chest', [0.055, 0.05, 0.235], [0.22, -1, 0.1], { hd: [-0.12, 0.62, 0.78], palm: [-0.55, 0.62, -0.56] }));
list.push(two({
  id: 'goblet-squat', title: 'GOBLET', subtitle: 'SQUAT',
  grip: { hand: 'plate', at: 'wrist', space: 'chest' }, prop: { type: 'dumbbell', big: true, axis: [0, 1, 0], at: [0, 0.068, 0.27] },
  base: { ...feet(0.23, 0.08, 0), ...yaws(30), ...knees([0.85, 0, 1]), ...goblet }, introCamera: cam([2.6, 1.6, 4.9], [0, 1.0, 0]),
}, (u) => Object.fromEntries(Object.keys(G_UP).map((k) => [k, mixV(G_UP[k], G_DOWN[k], u)])),
S('SIT DEEP', '팔꿈치가 무릎 안쪽을 스치듯 깊게', 2.1, CAM.front34, [trail('pelvis', 'BETWEEN KNEES', [0, -0.16, 0.25])], { hold: 0.5 }),
S('DRIVE UP', '상체를 세운 채 발 전체로 밀기', 1.5, CAM.side34, [{ type: 'ring', at: 'footL', r: 0.1, label: 'FULL FOOT', labelColor: 'red' }, { type: 'ring', at: 'footR', r: 0.1 }], { ease: 'out' })));

const LX = { root: [0, 0.725, -0.02], pelvis: [-12, 0, 0], spine: [0, 0, 0], chest: [2, 0, 0], neck: [4, 0, 0], head: [4, 0, 0] };
const LX_HIP = add(LX.root, rotX([0, -0.07, 0], -12));
const LX_KNEE = add(LX_HIP, [0, 0, 0.44]);
list.push(two({
  id: 'leg-extension', title: 'LEG', subtitle: 'EXTENSION',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true },
  gear: [{ type: 'seat', h: 0.512, root: LX.root, pitch: -12, len: 0.66, depth: 0.46, w: 0.36 }, { type: 'lever', side: 1, gap: 0.095 }, { type: 'handles', a: [0.27, 0.6, 0.02], b: [0.27, 0.6, 0.2], to: [0.2, 0.42, 0.0] }],
  base: { ...LX, ...knees([0, 1, 0.3]), ...yaws(0), ...both(at('world', [0.27, 0.6, 0.1], [0.5, 0, -1])) }, introCamera: cam([4.4, 1.6, 3.5], [0, 0.78, 0.2]),
}, (u) => { const a = mix(-8, 84, u); return { ...feet(0.095, LX_KNEE[1] - 0.43 * cos(a * DEG), LX_KNEE[2] + 0.43 * sin(a * DEG)), ...pitches(-a) }; },
S('EXTEND', '끝까지 펴고 1초 멈추기', 1.4, cam([5.3, 1.4, 1.6], [0, 0.78, 0.2]), [trail('ankleL', 'SQUEEZE', [0, 0.16, 0])], { ease: 'out', hold: 0.9, tag: 'HOLD 1 SEC' }),
S('LOWER', '쿵 떨어뜨리지 말고 천천히', 2.2, cam([3.2, 1.8, 4.5], [0, 0.78, 0.2]), [dot('kneeL', 'QUADS', [0.08, 0.16, -0.12], { labelColor: 'red' })])));

const LC_ROOT = [0, 0.655, -0.1];
const LC_KNEE = [0, 0.655, -0.1 - 0.07 - 0.44];
list.push(two({
  id: 'leg-curl', title: 'LYING', subtitle: 'LEG CURL',
  grip: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true },
  gear: [{ type: 'bench', h: 0.51, len: 1.36, w: 0.34, at: [0, 0, 0.15] }, { type: 'lever', side: -1, gap: 0.095 }, { type: 'handles', a: [0.17, 0.3, 0.56], b: [0.35, 0.3, 0.56], to: [0.1, 0.44, 0.5] }],
  base: { root: LC_ROOT, pelvis: [90, 0, 0], neck: [-10, 0, 0], head: [-14, 0, 0], ...knees([0, -1, 0]), ...yaws(0), ...both(at('world', [0.25, 0.3, 0.56], [1, 0.3, -0.5])) },
  introCamera: cam([4.6, 1.9, -2.9], [0, 0.65, -0.1]),
}, (u) => { const a = mix(3, 108, u); return { ...feet(0.095, LC_KNEE[1] + 0.43 * sin(a * DEG), LC_KNEE[2] - 0.43 * cos(a * DEG)), ...pitches(90 + a) }; },
S('CURL', '골반은 붙인 채 뒤꿈치를 엉덩이로', 1.5, cam([5.4, 1.5, -1.1], [0, 0.7, -0.1]), [trail('ankleL', 'HEELS TO GLUTES', [0, 0.16, 0])], { ease: 'out', hold: 0.5 }),
S('RESIST', '돌아갈 때 3초 버티기', 2.8, cam([3.4, 2.3, -4.2], [0, 0.65, -0.1]), [dot('ankleL', '3 SEC', [0.16, 0.08, 0], { labelColor: 'red' })])));

// 힙 쓰러스트: 등(날개뼈 아래)이 벤치 모서리에 닿은 점을 중심으로 몸통이 회전
const HT_BACK = [0, 0.36, -0.15];
const HT_TOP = [0, 0.575, 0];
const HT_C = add(HT_TOP, rotX(HT_BACK, -90));
list.push(two({
  id: 'hip-thrust', title: 'BARBELL', subtitle: 'HIP THRUST',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'barbell', sleeve: true },
  gear: [{ type: 'bench', h: HT_C[1], len: 1.1, cross: true, at: [0, 0, HT_C[2] - 0.085] }],
  base: { ...feet(0.17, 0.08, 0.5), ...yaws(12), ...knees([0.25, 1, 0.8]) }, introCamera: cam([4.7, 1.6, 3.5], [0, 0.6, 0]),
}, (u) => {
  const p = mix(-54, -90, u);
  const root = add(HT_C, mul(rotX(HT_BACK, p), -1));
  const bar = add(root, rotX([0, -0.03, 0.182], p));
  return { root, pelvis: [p, 0, 0], neck: [mix(8, 22, u), 0, 0], head: [mix(4, 16, u), 0, 0], ...both(at('world', [0.36, bar[1], bar[2]], [1, 0.1, -0.6])) };
}, S('THRUST', '엉덩이를 천장으로, 정강이는 수직', 1.4, cam([5.6, 1.3, 1.3], [0, 0.6, 0]), [trail('pelvis', 'HIPS UP', [0, 0.4, 0]), line('kneeL', 'footL', 'VERTICAL SHIN', [0, 0.12, 0.2])], { ease: 'out', hold: 0.9, tag: 'SQUEEZE 1 SEC' }),
S('LOWER', '턱을 당긴 채 천천히 내리기', 1.9, cam([3.6, 2.0, 4.6], [0, 0.6, 0]), [dot('head', 'CHIN TUCKED', [0, 0.2, 0])])));

list.push(two({
  id: 'calf-raise', title: 'STANDING', subtitle: 'CALF RAISE',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'dumbbells', axis: 'hand' },
  gear: [{ type: 'block', h: 0.12, at: [0, 0, 0.2], d: 0.24 }], base: { ...STAND, ...yaws(4), ...both(at('hang', [0.1, -0.64, 0.02], [0.3, 0, -1])) },
  introCamera: cam([3.4, 1.4, 4.4], [0, 0.95, 0]),
}, (u) => { // 앞꿈치를 축으로 발목이 오르내림
  const p = mix(-20, 36, u);
  const an = add([0, 0.12, 0.13], mul(rotX([0, -0.08, 0.13], p), -1));
  an[1] += 0.6 * Math.max(0, 0.06 * sin(p * DEG) - 0.015 * cos(p * DEG)); // 발가락이 발판을 뚫지 않게
  return { root: [0, an[1] + 0.931, an[2]], ...feet(0.1, an[1], an[2]), ...pitches(p) };
}, S('RISE', '앞꿈치로 밀어 최대한 높이', 1.3, cam([4.6, 0.95, 2.6], [0, 0.85, 0]), [trail('ankleL', 'HEEL UP', [0, 0.02, -0.26])], { ease: 'out', hold: 0.9, tag: 'HOLD 1 SEC' }),
S('STRETCH', '뒤꿈치를 발판 아래까지 내리기', 2.0, cam([3.4, 1.1, -4.2], [0, 0.85, 0]), [dot('ankleL', 'FULL STRETCH', [0.2, -0.02, 0], { labelColor: 'red' })])));

// ==================== 코어 ====================
const BAR_Y = 2.42;
list.push(two({
  id: 'hanging-leg-raise', title: 'HANGING', subtitle: 'LEG RAISE',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, gear: [{ type: 'pullbar', y: BAR_Y }],
  base: { ...yaws(0), ...both(at('world', [0.25, BAR_Y, 0], [1, -0.2, 0.4])) }, introCamera: cam([3.0, 1.9, 5.8], [0, 1.35, 0]),
}, (u) => {
  const p = mix(2, -34, u); // 골반을 말아 올림
  const a = mix(4, 92, u);
  const root = [0, mix(1.2, 1.245, u), mix(0.0, -0.08, u)];
  const hip = add(root, rotX([0, -0.07, 0], p));
  return { root, pelvis: [p, 0, 0], spine: [mix(0, 14, u), 0, 0], chest: [mix(-2, 16, u), 0, 0], neck: [mix(0, 6, u), 0, 0], head: [mix(0, 6, u), 0, 0],
    ...feet(0.1, hip[1] - 0.855 * cos(a * DEG), hip[2] + 0.855 * sin(a * DEG)), ...pitches(38 - a), ...knees([0.1, sin(a * DEG), cos(a * DEG)]) };
}, S('RAISE', '골반을 말아 올리며 다리 들기', 1.8, cam([5.6, 1.7, 2.4], [0, 1.35, 0.1]), [trail('ankleL', 'CURL HIPS', [0, 0.16, 0])], { ease: 'out', hold: 0.5 }),
S('LOWER', '흔들리지 않게 천천히 내리기', 2.4, cam([2.6, 1.6, 6.0], [0, 1.35, 0]), [core('NO SWING')])));

list.push({
  id: 'plank', title: 'PLANK', subtitle: 'HOLD',
  base: {
    ...TOES, footL: [0.09, 0.2, -0.75], footR: [-0.09, 0.2, -0.75],
    neck: [-6, 0, 0], head: [-6, 0, 0], ...both(at('world', [0.13, 0.09, 0.93], [0.25, -1, -0.6])),
  },
  introCamera: cam([4.7, 1.5, 3.6], [0, 0.35, 0]),
  steps: (() => {
    // 무릎을 댄 자세 → 몸이 한 줄
    const DOWN = { root: [0, 0.38, 0.12], pelvis: [83, 0, 0], spine: [0, 0, 0], chest: [1, 0, 0], footL: [0.09, 0.2, -0.66], footR: [-0.09, 0.2, -0.66] };
    const UP = { ...planked(7.6, [0, 0.2, -0.75]), footL: [0.09, 0.2, -0.75], footR: [-0.09, 0.2, -0.75] };
    const pose = (u) => Object.fromEntries(Object.keys(DOWN).map((k) => [k, mixV(DOWN[k], UP[k] || DOWN[k], u)]));
    const breathe = (u) => ({ ...UP, chest: [-1.2 * u, 0, 0] });
    return [
      { title: 'SET', sub: '팔꿈치는 어깨 바로 아래', camera: cam([4.6, 1.4, 3.4], [0, 0.35, 0]), hold: 0.3, keys: sweep(pose, 0, 1, 1.5), markers: [line('shoulderL', 'elbowL', 'STACKED', [0.1, -0.02, 0.25], { labelColor: 'red' })] },
      { title: 'HOLD', sub: '엉덩이를 조이고 몸을 일직선으로', tag: 'BREATHE', camera: cam([5.7, 1.0, 0.9], [0, 0.35, 0]), hold: 0.2, keys: [...sweep(breathe, 0, 1, 1.5), ...sweep(breathe, 1, 0, 1.5).slice(1).map((k) => ({ ...k, t: k.t + 1.5 }))], markers: [line('head', 'kneeL', 'ONE LINE', [0, 0.3, 0]), dot('pelvis', 'GLUTES TIGHT', [0, 0.24, 0], { labelColor: 'red' })] },
    ];
  })(),
});

export const MOVES = list.map((d) => ({ ...d, fit: true })); // fit: 카메라를 화면 비율에 자동으로 맞춤
