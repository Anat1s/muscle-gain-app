// 기본 헬스·그래플러 운동 시연 19개 (만드는 방법은 moves.js 와 같음)
import {
  DEG, mix, mixV, norm, add, mul, rotX, sweep, arm, both, flip, at, feet, knees, yaws, pitches, cam, CAM, trail, dot, core, line, two, S,
  PRONATED, FORWARD, STAND, sin, cos, fk, chain, mixPose, raisedShoulder,
} from './pose-kit.js';
import { LIE, FLAT } from './moves.js';

const list = [];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 앞꿈치를 바닥에 붙인 채 뒤꿈치를 p도 든 발목 위치 (z = 발을 다 붙였을 때의 발목)
const tiptoe = (x, z, p) => { const a = add([x, 0, z + 0.13], mul(rotX([0, -0.08, 0.13], p), -1)); a[1] += Math.max(0, 0.06 * sin(p * DEG) - 0.015 * cos(p * DEG)); return a; };

// ==================== 하체 ====================
// 데드리프트: 팔을 편 채 바가 수직으로 올라가고, 어깨 위치에서 몸통을 거꾸로 계산
const dead = (u) => {
  const b = mix(0.226, 0.85, u); // 바 높이
  const p = mix(57, 0, smooth(0.22, 1, u) * 0.75 + u * 0.25);
  const bz = mix(0.118, 0.172, smooth(0.3, 1, u));
  const pose = { pelvis: [p, 0, 0], spine: [mix(4, 0, u), 0, 0], chest: [mix(0, -2, u), 0, 0], neck: [mix(-16, 0, u), 0, 0], head: [mix(-14, 0, u), 0, 0] };
  const sh = fk({ ...pose, root: [0, 0, 0] }).shL;
  const dz = mix(-0.03, 0.166, smooth(0.35, 1, u)); // 어깨에서 바까지 앞뒤 거리
  pose.root = [0, b + Math.sqrt(0.647 ** 2 - 0.105 ** 2 - dz ** 2) - sh[1], bz - dz - sh[2]];
  return { ...pose, ...both(at('world', [0.305, b, bz], [0.5, 0, -1])) };
};
list.push(two({
  id: 'deadlift', title: 'CONVENTIONAL', subtitle: 'DEADLIFT',
  grip: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true }, prop: { type: 'barbell' }, base: { ...feet(0.12, 0.08, 0), ...yaws(8), ...knees([0.22, 0, 1]) },
  introCamera: cam([3.6, 1.6, 4.2], [0, 0.9, 0]),
}, dead,
S('PUSH THE FLOOR', '등을 편 채 바닥을 밀고, 바는 다리 가까이', 1.9, cam([5.0, 1.5, 1.9], [0, 0.9, 0]), [trail('handL', 'STRAIGHT BAR PATH', [0.05, 0.02, 0.34])], { hold: 0.6 }),
S('LOWER', '엉덩이를 뒤로 빼며 같은 길로 내리기', 2.1, cam([-3.6, 1.9, -3.9], [0, 0.9, 0]), [dot('pelvis', 'GLUTES', [0, 0.12, -0.2], { labelColor: 'red' })])));

// 레그프레스: 45도로 미는 발판, 몸통은 뒤로 기댐
const LP = { root: [0, 0.5, -0.05], pelvis: [-62, 0, 0], spine: [0, 0, 0], chest: [2, 0, 0], neck: [10, 0, 0], head: [10, 0, 0] };
const LP_HIP = add(LP.root, rotX([0, -0.07, 0], -62));
list.push(two({
  id: 'leg-press', title: 'LEG', subtitle: 'PRESS',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true },
  gear: [{ type: 'seat', h: 0.322, root: LP.root, pitch: -62, len: 0.72, depth: 0.42, w: 0.38 }, { type: 'legpress', hip: LP_HIP, dir: [1, 1] },
    { type: 'handles', a: [0.4, 0.44, -0.02], b: [0.4, 0.44, 0.15], to: [0.2, 0.28, 0.02] }],
  base: { ...LP, ...knees([0.3, 1, -0.7]), ...yaws(8), ...pitches(-135), ...both(at('world', [0.4, 0.44, 0.06], [1, 0.2, -0.8])) },
  introCamera: cam([4.4, 1.9, 3.4], [0, 0.7, 0.2]),
}, (u) => { const d = mix(0.5, 0.835, u) * Math.SQRT1_2; return feet(0.15, LP_HIP[1] + d, LP_HIP[2] + d); },
S('PRESS', '무릎은 발끝 방향, 완전히 잠그지 않기', 1.5, cam([5.2, 1.7, 1.9], [0, 0.75, 0.3]), [trail('kneeL', 'KNEES OUT', [0.06, 0.16, -0.05])], { ease: 'out', hold: 0.4 }),
S('LOWER', '허리가 뜨지 않는 깊이까지 천천히', 2.3, cam([4.9, 2.3, -0.7], [0, 0.75, 0.3]), [dot('pelvis', 'HIPS DOWN', [0.2, -0.1, 0])])));
{ // 다리를 편 자세에서 시작 (내리고 → 밀기)
  const d = list[list.length - 1];
  d.steps.reverse();
}

// 런지: 한 발 앞으로 디디며 앉았다가 앞발로 밀어 돌아옴
const lungeHands = (x) => both(at('hang', [x, -0.63, 0.02], [0.3, 0, -1]));
const LG = {
  stand: { ...STAND, footL: [0.11, 0.08, 0], footR: [-0.11, 0.08, 0], footPitchL: 0, footPitchR: 0, x: 0.13 },
  swing: { ...STAND, root: [0, 0.985, 0.2], pelvis: [2, 0, 0], footL: [0.11, 0.2, 0.46], footR: tiptoe(-0.11, 0, 16), footPitchL: -6, footPitchR: 16, x: 0.15 },
  plant: { ...STAND, root: [0, 0.875, 0.45], pelvis: [4, 0, 0], footL: [0.11, 0.08, 0.86], footR: tiptoe(-0.11, 0, 42), footPitchL: 0, footPitchR: 42, x: 0.15 },
  down: { ...STAND, root: [0, 0.625, 0.5], pelvis: [6, 0, 0], footL: [0.11, 0.08, 0.86], footR: tiptoe(-0.11, 0, 64), footPitchL: 0, footPitchR: 64, x: 0.16 },
};
const lunge = ({ x, ...p }) => ({ ...p, footR: tiptoe(-0.11, 0, p.footPitchR), ...lungeHands(x) });
list.push({
  id: 'db-lunge', title: 'DUMBBELL', subtitle: 'LUNGE',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true }, prop: { type: 'dumbbells', axis: 'hand' },
  base: { ...yaws(3), ...knees([0.06, 0, 1]) }, introCamera: cam([4.0, 1.6, 3.8], [0, 0.95, 0.3]),
  steps: [
    { title: 'STEP DOWN', sub: '크게 딛고 뒷무릎이 바닥에 닿기 직전까지', camera: cam([5.4, 1.35, 1.6], [0, 0.9, 0.35]), hold: 0.4,
      keys: chain([[0, LG.stand], [0.55, LG.swing], [1.0, LG.plant], [2.1, LG.down]], lunge, 14, 'inOut'), markers: [trail('kneeR', 'KNEE DOWN', [0, 0.02, -0.26])] },
    { title: 'PUSH BACK', sub: '앞발 뒤꿈치로 밀며 제자리로', camera: cam([3.0, 1.5, 5.0], [0, 0.9, 0.35]), hold: 0.4,
      keys: chain([[0, LG.down], [0.9, LG.plant], [1.35, LG.swing], [1.9, LG.stand]], lunge, 14, 'inOut'), markers: [{ type: 'ring', at: 'footL', r: 0.11, label: 'HEEL DRIVE', labelColor: 'red' }] },
  ],
});

// 저처 스쿼트: 바를 팔꿈치 안쪽에 걸침
const Z_UP = { root: [0, 1.0, -0.01], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-4, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };
const Z_DOWN = { root: [0, 0.57, -0.17], pelvis: [22, 0, 0], spine: [7, 0, 0], chest: [2, 0, 0], neck: [-14, 0, 0], head: [-12, 0, 0] };
list.push(two({
  id: 'zercher-squat', title: 'ZERCHER', subtitle: 'SQUAT',
  grip: { hand: 'bar', thumb: 'flex', at: 'wrist', roll: 20 }, prop: { type: 'barbell', hold: 'elbow', gap: 0.062 },
  base: { ...feet(0.24, 0.08, 0), ...yaws(28), ...knees([0.85, 0, 1]), ...both(arm('chest', [0.12, -0.72, 0.68], [-0.3, 0.86, 0.36], {}, 0.27)) },
  introCamera: cam([3.0, 1.6, 4.7], [0, 1.0, 0]),
}, (u) => mixPose(Z_UP, Z_DOWN, u),
S('SIT DEEP', '바는 팔꿈치 안쪽에, 상체를 세운 채 깊게', 2.1, CAM.side34, [trail('elbowL', 'BAR IN ELBOWS', [0, 0.02, 0.26])], { hold: 0.5 }),
S('DRIVE UP', '상대를 들어 올리듯 일어서기', 1.5, CAM.front34, [{ type: 'ring', at: 'footL', r: 0.1, label: 'FULL FOOT', labelColor: 'red' }, { type: 'ring', at: 'footR', r: 0.1 }], { ease: 'out' })));

// ==================== 가슴 ====================
list.push(two({
  id: 'bench-press', title: 'BARBELL', subtitle: 'BENCH PRESS',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'barbell' }, gear: FLAT, base: LIE, introCamera: CAM.bench,
}, (u) => both(at('chest', [0.34, mix(-0.01, 0.13, u), mix(0.162, 0.674, u)], [mix(1, 0.9, u), -0.75, -0.6])),
S('PRESS', '발로 바닥을 고정하고 위로 밀기', 1.4, CAM.bench, [trail('handL', 'UP & BACK', [0.1, 0.12, 0.1])], { ease: 'out', hold: 0.5 }),
S('LOWER', '가슴 아래쪽으로, 팔꿈치는 45~70도', 2.1, CAM.benchHigh, [line('shoulderL', 'elbowL', '45–70°', [0.06, 0.13, 0])])));

const INC = { root: [0, 0.61, -0.02], pelvis: [-52, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [6, 0, 0], head: [6, 0, 0] };
list.push(two({
  id: 'incline-db-press', title: 'INCLINE', subtitle: 'DUMBBELL PRESS',
  grip: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true }, prop: { type: 'dumbbells', axis: 'hand' },
  gear: [{ type: 'seat', h: 0.42, root: INC.root, pitch: -52, len: 0.86 }],
  base: { ...INC, ...feet(0.23, 0.08, 0.5), ...knees([0.35, 1, 0.8]), ...yaws(12) }, introCamera: cam([4.2, 1.9, 4.0], [0, 0.85, -0.1]),
}, (u) => both(at('hang', [mix(0.21, 0.02, u ** 1.2), mix(0.045, 0.722, u), mix(0.13, 0.03, u)], [1, mix(-1, -0.6, u), mix(-0.5, 0.2, u)])),
S('PRESS', '윗가슴으로 밀어 천장 쪽으로', 1.4, cam([3.9, 1.8, 4.3], [0, 0.9, -0.1]), [trail('handL', 'UP', [0.12, 0.1, 0]), trail('handR')], { ease: 'out', hold: 0.5 }),
S('LOWER', '덤벨은 가슴 위쪽 옆으로 깊게', 2.2, cam([4.9, 1.9, 2.5], [0, 0.9, -0.1]), [dot('chest', 'UPPER CHEST', [0.1, 0.2, 0.1], { labelColor: 'red' })])));

// 딥스: 손은 바에 고정, 몸이 오르내림
const DY = 1.2;
list.push(two({
  id: 'dips', title: 'PARALLEL BAR', subtitle: 'DIPS',
  grip: { hand: 'bar', thumb: FORWARD, space: 'world', exact: true }, gear: [{ type: 'dipbars', x: 0.28, y: DY }],
  base: { ...yaws(0), ...knees([0.1, 0, 1]), ...pitches(62) }, introCamera: cam([4.2, 1.9, 4.2], [0, 1.3, 0]),
}, (u) => { // u 0 = 버틴 자세, 1 = 내려간 자세
  const p = mix(10, 27, u);
  const pose = { pelvis: [p, 0, 0], spine: [mix(1, 4, u), 0, 0], chest: [mix(0, 2, u), 0, 0], neck: [mix(-4, -10, u), 0, 0], head: [mix(-4, -10, u), 0, 0] };
  const o = fk({ ...pose, root: [0, 0, 0] });
  pose.root = [0, DY + mix(0.643, 0.29, u) - o.shL[1], mix(0.0, 0.11, u) - o.shL[2]];
  const h = add(pose.root, o.hipL);
  return { ...pose, footL: [0.07, h[1] - 0.66, h[2] - 0.36], footR: [-0.07, h[1] - 0.62, h[2] - 0.4], ...both(at('world', [0.28, DY, 0.0], [0.3, 0.15, -1], { wrist: 48 })) };
}, S('LOWER', '가슴을 살짝 앞으로, 팔꿈치 90도까지', 2.1, cam([5.0, 1.9, 2.0], [0, 1.3, 0]), [trail('shoulderL', 'LEAN FORWARD', [0, 0.02, 0.32])], { hold: 0.3 }),
S('PUSH', '바를 아래로 밀어 올라오기', 1.4, cam([2.4, 1.9, 5.3], [0, 1.3, 0]), [dot('elbowL', 'ELBOWS BACK', [0.1, 0.12, 0])], { ease: 'out' })));

// ==================== 등 ====================
const BR = { root: [0, 0.915, -0.235], pelvis: [50, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], neck: [-18, 0, 0], head: [-12, 0, 0] };
const br = fk(BR);
const BR_NAVEL = br.on(br.pelvis, [0, 0.15, 0.142]);
list.push(two({
  id: 'barbell-row', title: 'BARBELL', subtitle: 'ROW',
  grip: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true }, prop: { type: 'barbell' }, base: { ...BR, ...feet(0.14, 0.08, 0) },
  introCamera: cam([4.0, 1.7, 3.9], [0, 0.9, 0]),
}, (u) => {
  const start = [0.28, br.shL[1] - 0.64, br.shL[2] + 0.0];
  return both(at('world', [0.28, mix(start[1], BR_NAVEL[1], u), mix(start[2], BR_NAVEL[2], u ** 1.3)], [mix(0.6, 0.5, u), mix(0, 0.5, u), -1]));
}, S('PULL', '팔꿈치를 뒤로, 바는 배꼽 쪽으로', 1.3, cam([5.2, 1.5, 1.7], [0, 0.9, 0]), [trail('elbowL', 'ELBOWS BACK', [0, 0.14, -0.05])], { ease: 'out', hold: 0.5 }),
S('LOWER', '등은 편 채 반동 없이 내리기', 2.0, cam([-3.2, 2.3, -3.9], [0, 0.9, 0]), [line('pelvis', 'chest', 'FLAT BACK', [0, 0.2, 0])])));

// 풀업: 손은 바에 고정, 몸이 올라감. 바 앞으로 얼굴이 지나가지 않게 뒤로 살짝 기댐
function pullUp(o) {
  return (u) => {
    const p = mix(0, -15, smooth(0, 0.6, u));
    const pose = { pelvis: [p, 0, 0], spine: [mix(0, -3, u), 0, 0], chest: [mix(-2, -5, u), 0, 0], neck: [mix(2, 4, u), 0, 0], head: [mix(0, -2, u), 0, 0] };
    const f = fk({ ...pose, root: [0, 0, 0] });
    pose.root = [0, o.y - mix(o.low, o.top, u) - f.shL[1], mix(0.0, -0.185, smooth(0, 0.55, u)) - f.shL[2]];
    const h = add(pose.root, f.hipL);
    return { ...pose, footL: [0.07, h[1] - 0.72, h[2] - 0.3], footR: [-0.07, h[1] - 0.69, h[2] - 0.35], ...both(at('world', [o.x, o.y, 0], mixV(o.pole0, o.pole1, u), o.hand)) };
  };
}
const PULL = { ...yaws(0), ...knees([0.1, 0, 1]), ...pitches(58) };
list.push(two({
  id: 'pull-up', title: 'PULL-UP', subtitle: 'BASICS',
  grip: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true }, gear: [{ type: 'pullbar', y: 2.42 }], base: PULL, introCamera: cam([-2.6, 1.9, -5.6], [0, 1.5, 0]),
}, pullUp({ y: 2.42, x: 0.36, low: 0.725, top: 0.11, pole0: [1, -0.2, 0.3], pole1: [1, -1, 0.35] }),
S('PULL', '어깨를 먼저 내리고 가슴을 바 쪽으로', 1.7, cam([-2.6, 1.9, -5.6], [0, 1.5, 0]), [trail('elbowL', 'ELBOWS DOWN', [0.02, -0.12, 0])], { ease: 'out', hold: 0.6 }),
S('LOWER', '팔이 다 펴질 때까지 천천히', 2.3, cam([4.4, 1.7, 3.9], [0, 1.5, 0]), [dot('shoulderL', 'FULL STRETCH', [0.12, -0.16, 0], { labelColor: 'red' })])));

const TY = 2.62;
list.push(two({
  id: 'towel-pullup', title: 'TOWEL', subtitle: 'PULL-UP',
  grip: { hand: 'bar', space: 'world', exact: true }, gear: [{ type: 'pullbar', y: TY }, { type: 'towels', y: TY, x: 0.2, grip: TY - 0.36 }], base: PULL, introCamera: cam([-3.0, 1.9, -5.4], [0, 1.6, 0]),
}, pullUp({ y: TY - 0.36, x: 0.2, low: 0.722, top: 0.0, pole0: [0.3, -0.2, 1], pole1: [0.6, -1, 0.35], hand: { hd: [0, 0.82, 0.57], palm: [-1, 0, 0] } }),
S('PULL', '도복 깃을 잡듯 꽉 쥐고 당기기', 1.7, cam([-3.0, 1.9, -5.4], [0, 1.6, 0]), [dot('handL', 'CRUSH GRIP', [0.1, 0.12, 0], { labelColor: 'red' })], { ease: 'out', hold: 0.6 }),
S('LOWER', '손이 풀리지 않게 천천히 내려오기', 2.3, cam([4.4, 1.8, 3.9], [0, 1.6, 0]), [trail('elbowL', 'SLOW', [0.1, 0.02, 0.1])])));

const LD = { root: [0, 0.665, 0], pelvis: [-8, 0, 0], spine: [0, 0, 0], chest: [-4, 0, 0], neck: [2, 0, 0], head: [-2, 0, 0] };
list.push(two({
  id: 'lat-pulldown', title: 'LAT', subtitle: 'PULLDOWN',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'cable', kind: 'bar', len: 1.16, from: [0, 2.14, 0.27] },
  gear: [{ type: 'tower', at: [0, 0, 1.0], yaw: 180, pulley: 0.35, reach: 0.73 }, { type: 'stool', h: 0.462, z: 0.02, roll: [0.71, 0.27], back: 1.0 }],
  base: { ...LD, ...feet(0.15, 0.08, 0.46), ...knees([0.2, 1, 0.5]), ...yaws(6) }, introCamera: cam([-3.3, 1.9, -4.6], [0, 1.2, 0.2]),
}, (u) => ({
  ...both(at('chest', [0.42, mix(0.843, 0.155, u), mix(0.1, 0.185, smooth(0, 0.6, u))], [1, mix(-0.4, -1, u), mix(0.3, -0.15, u)])),
  pelvis: [mix(-3, -12, u), 0, 0], chest: [mix(-2, -8, u), 0, 0],
}), S('PULL DOWN', '가슴을 들고 팔꿈치를 옆구리로', 1.5, cam([-3.3, 1.9, -4.6], [0, 1.2, 0.2]), [trail('elbowL', 'ELBOWS TO RIBS', [0.05, -0.12, 0])], { ease: 'out', hold: 0.6 }),
S('RETURN', '광배가 늘어나게 천천히 올리기', 2.2, cam([4.7, 1.7, 2.7], [0, 1.2, 0.2]), [dot('shoulderL', 'LATS', [0.06, -0.24, 0], { labelColor: 'red' })])));

// ==================== 팔·악력 ====================
list.push(two({
  id: 'triceps-extension', title: 'OVERHEAD', subtitle: 'TRICEPS EXTENSION',
  grip: { hand: 'plate', at: 'wrist', space: 'chest' }, prop: { type: 'dumbbell', big: true, follow: [0.07, -0.062] },
  base: { ...STAND, ...feet(0.14, 0.08, 0), footL: [0.14, 0.08, 0.1], footR: [-0.14, 0.08, -0.08] }, introCamera: cam([3.6, 1.8, 4.0], [0, 1.2, 0]),
}, (u) => { // u 0 = 편 자세, 1 = 머리 뒤로 내린 자세
  const a = mix(0, 118, u) * DEG;
  const h = arm('chest', [mix(-0.12, 0.06, u), 1, mix(0.04, 0.22, u)], [mix(-0.42, -0.34, u), cos(a), -sin(a)], { hd: norm(mixV([-0.3, 0.55, -0.75], [-0.42, -0.15, -0.9], u)), palm: norm(mixV([-0.25, 0.7, 0.6], [-0.2, 0.95, 0.0], u)) }, 0.27);
  h.p = add(h.p, [0, 0.1, mix(0, -0.02, u)]); // 팔을 들면 어깨도 올라감
  return { ...both(h), head: [mix(0, 8, u), 0, 0], neck: [mix(0, 8, u), 0, 0], chest: [mix(-2, -5, u), 0, 0] };
}, S('LOWER', '팔꿈치는 앞을 향한 채 머리 뒤로 깊게', 2.1, cam([5.2, 1.7, 0.8], [0, 1.2, 0]), [dot('elbowL', 'ELBOWS STILL', [0, 0.1, 0.26])], { hold: 0.4 }),
S('EXTEND', '팔꿈치만 펴서 위로', 1.4, cam([-3.4, 1.9, -4.0], [0, 1.2, 0]), [trail('handL', 'UP', [0.12, 0.08, 0])], { ease: 'out', hold: 0.4 })));

const pinchHands = both(at('hang', [0.17, -0.56, 0.03], [0.2, 0, -1], { hd: [0, -1, 0], palm: [-1, 0, 0] }));
const PP_LOW = { root: [0, 0.625, -0.3], pelvis: [42, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], neck: [-14, 0, 0], head: [-12, 0, 0] };
{ // 원판이 바닥에 닿는 높이에 맞춤
  const y = fk(PP_LOW).shL[1];
  PP_LOW.root[1] += 0.424 + 0.56 - y;
}
const PP_UP = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };
list.push({
  id: 'plate-pinch', title: 'PLATE', subtitle: 'PINCH HOLD',
  grip: { hand: 'pinch', at: 'wrist', space: 'world' }, prop: { type: 'pinch', r: 0.16 }, base: { ...feet(0.13, 0.08, 0), ...yaws(8), ...pinchHands },
  introCamera: cam([3.0, 1.5, 4.7], [0, 1.0, 0]),
  steps: [
    { title: 'LIFT', sub: '원판 2장을 맞대고 꼬집듯 들어 올리기', camera: CAM.side34, hold: 0.4, keys: sweep((u) => mixPose(PP_LOW, PP_UP, u), 0, 1, 1.9), markers: [trail('handL', 'FLAT BACK', [0, 0.02, 0.3])] },
    { title: 'HOLD', sub: '손가락과 엄지 힘으로만 버티기', tag: 'SQUEEZE HARD', camera: cam([3.4, 1.3, 4.3], [0, 0.95, 0]), focus: ['handL', 'handR', 'shoulderL', 'shoulderR', 'kneeL', 'kneeR'], hold: 0.2,
      keys: sweep((u) => ({ ...PP_UP, chest: [-2 - 1.6 * sin(u * Math.PI), 0, 0], shrug: 2 * sin(u * Math.PI) }), 0, 1, 3.4), markers: [dot('handL', 'THUMB + FINGERS', [0.02, 0.13, 0.05], { labelColor: 'red' })] },
  ],
});

// 걷기: 제자리에서 걷고 바닥 줄이 뒤로 흐름. stride = 한 발 디딤 거리
const STRIDE = 0.45;
function walkFoot(ph, x) {
  const f = ((ph % 1) + 1) % 1;
  const off = (t) => 34 * smooth(0.3, 0.5, t); // 뒤꿈치가 들리는 각도
  const heel = (t) => -13 * (1 - smooth(0, 0.09, t)); // 뒤꿈치부터 닿음
  if (f < 0.5) {
    const z = STRIDE * (0.5 - f * 2);
    const p = off(f) + heel(f);
    if (p < 0) { const a = add([x, 0, z - 0.05], mul(rotX([0, -0.08, -0.05], p), -1)); return { a, p }; }
    return { a: tiptoe(x, z, p), p };
  }
  const t = (f - 0.5) * 2;
  const s = t * t * (3 - 2 * t);
  const A = walkFoot(0.4999, x);
  const B = walkFoot(0, x);
  const a = mixV(A.a, B.a, mix(t, s, 0.6));
  a[1] += 0.075 * sin(Math.PI * t) ** 1.3;
  return { a, p: mix(A.p, B.p, smooth(0, 0.85, t)) - 10 * sin(Math.PI * t) };
}
const walk = (c) => {
  const [l, r] = [walkFoot(c, 0.09), walkFoot(c + 0.5, -0.09)];
  const w = 2 * Math.PI * c;
  return {
    root: [0.012 * sin(w), 0.972 + 0.012 * cos(2 * w - Math.PI), 0], pelvis: [3, -5 * cos(w), 0], spine: [0, 3 * cos(w), 0], chest: [-3, 2 * cos(w), 0], belt: c * STRIDE * 2,
    footL: l.a, footPitchL: l.p, footR: r.a, footPitchR: r.p,
  };
};
const walkKeys = (n, t) => Array.from({ length: n * 28 + 1 }, (_, i) => ({ t: (i / 28) * t, ease: 'linear', ...walk(i / 28) }));
list.push({
  id: 'farmers-carry', title: "FARMER'S", subtitle: 'CARRY',
  grip: { hand: 'bar', thumb: FORWARD, exact: true }, prop: { type: 'dumbbells', axis: 'hand', big: true }, gear: [{ type: 'track' }],
  base: { ...yaws(4), ...knees([0.06, 0, 1]), ...both(at('hang', [0.17, -0.63, 0.02], [0.3, 0, -1])), belt: 0, neck: [0, 0, 0], head: [0, 0, 0] }, introCamera: cam([3.0, 1.5, 4.7], [0, 1.0, 0]),
  steps: [
    { title: 'WALK TALL', sub: '어깨는 내리고 몸을 세운 채 걷기', camera: CAM.front34, hold: 0, keys: walkKeys(3, 1.15), markers: [line('shoulderL', 'shoulderR', 'SHOULDERS DOWN', [0, 0.17, 0])] },
    { title: 'CRUSH GRIP', sub: '흔들리지 않게 짧은 보폭으로', camera: CAM.side34, hold: 0, keys: walkKeys(3, 1.15), markers: [core('BRACE', [0, 0.14, 0.32]), dot('handL', 'GRIP', [0, -0.02, 0.24], { labelColor: 'red' })] },
  ],
});

// ==================== 목 ====================
// 원판은 머리에 붙어서 같이 움직이고, 손은 원판 양옆을 잡음
const neckHands = (pose, local, w, pole) => {
  const f = fk(pose);
  return { ...pose, handL: at('world', f.on(f.head, [w, local[1], local[2]]), pole), handR: at('world', f.on(f.head, [-w, local[1], local[2]]), [-pole[0], pole[1], pole[2]]) };
};
const NF = { root: LIE.root, pelvis: LIE.pelvis, spine: LIE.spine, chest: LIE.chest };
const UPPER = ['head', 'headTop', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR', 'chest'];
list.push(two({
  id: 'neck-flexion', title: 'PLATE NECK', subtitle: 'FLEXION',
  grip: { hand: 'plate', thumb: 'rim', plate: 0.158, along: 0.07, palm: 0.013, plateOf: 'head', normal: [0, 0.22, 1] }, prop: { type: 'plate', r: 0.15, of: 'head', normal: [0, 0.22, 1], towel: -1 },
  gear: [{ type: 'bench', h: 0.44, len: 0.98, at: [0, 0, -0.015] }], base: LIE, introCamera: cam([4.4, 2.0, 2.4], [0, 0.75, -0.3]),
}, (u) => neckHands({ ...NF, neck: [mix(-16, 34, u), 0, 0], head: [mix(-14, 20, u), 0, 0] }, [0, 0.165, 0.137], 0.16, [0.7, 1, 0.6]),
S('CHIN TO CHEST', '턱을 가슴 쪽으로 천천히 당기기', 1.8, cam([5.2, 1.5, -0.3], [0, 0.75, -0.4]), [trail('headTop', 'CURL', [0, 0.16, -0.06])], { hold: 0.5, focus: [...UPPER, 'pelvis'] }),
S('LOWER', '가볍게, 반동 없이 내리기', 2.4, cam([3.3, 2.5, 1.9], [0, 0.75, -0.4]), [dot('head', 'SLOW', [0.2, 0.06, 0], { labelColor: 'red' })], { focus: [...UPPER, 'pelvis'] })));

const NE = { root: [0, 0.588, 0], pelvis: [90, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0] };
list.push(two({
  id: 'neck-extension', title: 'PLATE NECK', subtitle: 'EXTENSION',
  grip: { hand: 'plate', thumb: 'rim', plate: 0.158, along: 0.07, palm: 0.013, plateOf: 'head', normal: [0, -0.1, 1] }, prop: { type: 'plate', r: 0.15, of: 'head', normal: [0, -0.1, 1], towel: 1 },
  gear: [{ type: 'bench', h: 0.44, len: 1.36, at: [0, 0, -0.2] }],
  base: { ...NE, ...feet(0.1, 0.56, -0.945), ...knees([0, -1, 0]), ...pitches(92), ...yaws(0) }, introCamera: cam([4.4, 2.0, 2.8], [0, 0.7, 0.4]),
}, (u) => neckHands({ ...NE, neck: [mix(26, -20, u), 0, 0], head: [mix(20, -14, u), 0, 0] }, [0, 0.15, -0.133], 0.16, [0.75, -1, 0.6]),
S('LIFT HEAD', '천천히 고개를 들어 올리기', 1.8, cam([5.2, 1.5, 0.9], [0, 0.7, 0.5]), [trail('headTop', 'LIFT', [0, 0.14, 0.08])], { hold: 0.5, focus: [...UPPER, 'pelvis'] }),
S('LOWER', '통증이 있으면 바로 멈추기', 2.4, cam([3.3, 2.7, 3.2], [0, 0.7, 0.5]), [dot('head', 'SLOW', [0.22, 0.06, 0], { labelColor: 'red' })], { focus: [...UPPER, 'pelvis'] })));

// ==================== 전신 ====================
// 원암 덤벨 스내치: 왼손으로 바닥 → 가슴 → 머리 위
const freeArm = (x, y, z) => at('hang', [-x, y, z], [-0.4, 0.1, -1]);
const SN = (o) => ({ thumb: PRONATED, ...o });
const SNP = {
  floor: SN({ root: [0, 0.485, -0.36], pelvis: [55, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], neck: [-18, 0, 0], head: [-14, 0, 0], h: [0.01, 0.08, 0.11], pole: [1, 0.1, -0.6], f: [0.3, -0.4, 0.25], heel: 0 }),
  knee: SN({ root: [0, 0.8, -0.22], pelvis: [40, 0, 0], spine: [4, 0, 0], chest: [2, 0, 0], neck: [-14, 0, 0], head: [-10, 0, 0], h: [0.08, 0.5, 0.17], pole: [1, 0.1, -0.6], f: [0.3, -0.42, 0.1], heel: 0 }),
  hip: SN({ root: [0, 0.995, 0.02], pelvis: [2, 0, 0], spine: [0, 0, 0], chest: [-4, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], h: [0.15, 0.98, 0.215], pole: [1, 0.6, -0.4], f: [0.32, -0.42, -0.05], heel: 22 }),
  high: SN({ root: [0, 1.01, 0.02], pelvis: [-2, 0, 0], spine: [0, 0, 0], chest: [-4, 0, 0], neck: [0, 0, 0], head: [-4, 0, 0], h: [0.21, 1.36, 0.24], pole: [1, 0.7, -0.35], f: [0.34, -0.4, 0], heel: 26 }),
  turn: SN({ root: [0, 0.95, -0.03], pelvis: [4, 0, 0], spine: [0, 0, 0], chest: [-3, 0, 0], neck: [0, 0, 0], head: [-6, 0, 0], h: [0.27, 1.7, 0.25], pole: [1, -0.5, 0.35], f: [0.36, -0.38, 0], heel: 0 }),
  catch: SN({ root: [0, 0.89, -0.06], pelvis: [8, 0, 0], spine: [0, 0, 0], chest: [-3, 0, 0], neck: [-3, 0, 0], head: [-4, 0, 0], h: [0.24, 2.115, 0.0], pole: [1, -0.4, 0.3], f: [0.38, -0.36, 0], heel: 0 }),
  top: SN({ root: [0, 1.0, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], h: [0.23, 2.239, -0.02], pole: [1, -0.3, 0.3], f: [0.2, -0.52, 0.03], heel: 0 }),
};
const snatch = ({ h, pole, f, heel, thumb, ...p }) => ({
  ...p, handL: at('world', h, pole, { thumb }), handR: freeArm(...f), footL: tiptoe(0.205, 0, heel), footR: tiptoe(-0.205, 0, heel), ...pitches(heel),
});
list.push({
  id: 'db-snatch', title: 'ONE-ARM', subtitle: 'DUMBBELL SNATCH',
  grip: { L: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true } }, prop: { type: 'dumbbells', axis: 'hand', hand: 'L' },
  base: { ...yaws(16), ...knees([0.4, 0, 1]) }, introCamera: cam([3.0, 1.6, 4.8], [0, 1.0, 0]),
  steps: [
    { title: 'EXPLODE', sub: '엉덩이를 폭발적으로 펴며 몸 가까이로', camera: cam([4.4, 1.6, 3.2], [0, 1.0, 0]), hold: 0.05,
      keys: chain([[0, SNP.floor], [0.7, SNP.knee], [1.15, SNP.hip], [1.5, SNP.high]], snatch, 20, 'linear2'), markers: [trail('handL', 'CLOSE TO BODY', [0.05, -0.02, 0.3])] },
    { title: 'CATCH', sub: '팔꿈치를 돌려 머리 위에서 받고 일어서기', camera: cam([1.8, 1.6, 5.6], [0, 1.1, 0]), hold: 0.7,
      keys: chain([[0, SNP.high], [0.45, SNP.turn], [0.85, SNP.catch], [1.65, SNP.top]], snatch, 20, 'linear2'), markers: [trail('handL', 'PUNCH UP', [0.18, -0.02, 0])] },
    { title: 'LOWER', sub: '어깨를 거쳐 조심히 바닥으로', camera: CAM.side34, hold: 0.3,
      keys: chain([[0, SNP.top], [0.8, SNP.turn], [1.2, { ...SNP.high, heel: 0, root: [0, 0.99, 0] }], [1.7, { ...SNP.hip, heel: 0, root: [0, 0.99, 0] }], [2.2, SNP.knee], [2.8, SNP.floor]], snatch, 20, 'linear2'), markers: [core('BRACE', [0, 0.14, 0.32])] },
  ],
});

const TH_RACK = { p: [0.235, 0.279, 0.19], pole: [0.35, -1, 0.35], thumb: norm([-0.45, 0, -0.9]) };
const TH_TOP = { p: [0.25, 0.898, 0.0], pole: [0.9, -0.3, 0.35], thumb: norm([-1, 0, -0.15]) };
const rack = (t) => both(at('chest', add(mixV(TH_RACK.p, TH_TOP.p, t), [0.2 * sin(Math.PI * t), 0, 0]), mixV(TH_RACK.pole, TH_TOP.pole, t), { thumb: mixV(TH_RACK.thumb, TH_TOP.thumb, t) }));
const TH_UP = { root: [0, 1.0, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-4, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], t: 0 };
const TH_DOWN = { root: [0, 0.545, -0.17], pelvis: [23, 0, 0], spine: [6, 0, 0], chest: [0, 0, 0], neck: [-12, 0, 0], head: [-12, 0, 0], t: 0 };
const thr = ({ t, ...p }) => ({ ...p, ...rack(t) });
list.push({
  id: 'db-thruster', title: 'DUMBBELL', subtitle: 'THRUSTER',
  grip: { hand: 'bar', thumb: PRONATED, exact: true }, prop: { type: 'dumbbells', axis: 'hand' }, base: { ...feet(0.2, 0.08, 0), ...yaws(24), ...knees([0.6, 0, 1]) },
  introCamera: cam([2.8, 1.6, 4.8], [0, 1.0, 0]),
  steps: [
    { title: 'SQUAT', sub: '덤벨은 어깨 위에 둔 채 깊게 앉기', camera: CAM.side34, hold: 0.15, keys: chain([[0, TH_UP], [1.5, TH_DOWN]], thr, 16), markers: [trail('pelvis', 'DEEP', [0, -0.1, -0.24])] },
    { title: 'DRIVE & PRESS', sub: '일어서는 힘 그대로 머리 위까지 밀기', camera: cam([1.6, 1.6, 5.6], [0, 1.1, 0]), hold: 0.5, keys: chain([[0, TH_DOWN], [0.95, { ...TH_UP, t: 0.12 }], [1.6, { ...TH_UP, chest: [-2, 0, 0], t: 1 }]], thr, 20, 'linear2'), markers: [trail('handL', 'ONE MOTION', [0.48, -0.2, 0])] },
    { title: 'RESET', sub: '어깨로 받으며 바로 다음 동작', camera: CAM.front34, hold: 0.15, keys: chain([[0, { ...TH_UP, chest: [-2, 0, 0], t: 1 }], [1.1, TH_UP]], thr, 16), markers: [core('BRACE')] },
  ],
});

// 터키시 겟업: 왼손은 늘 어깨 위로 곧게, 오른손·발로 바닥을 짚으며 일어섬
const TG = {
  lie: { root: [0, 0.15, 0], pelvis: [-90, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [6, 0, 0], head: [4, 0, 0], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.2, 0.065, 0.93], footPitchR: -72, kneePoleL: [0.1, 1, 0.2], kneePoleR: [-0.1, 1, 0.1], hR: [-0.62, 0.036, -0.3], pR: [-0.3, 0.2, -1], hd: [-0.6, 0, 0.8], palm: [0, -1, 0] },
  elbow: { root: [0, 0.18, 0.0], pelvis: [-58, 0, 8], spine: [12, -18, 6], chest: [10, -24, 8], neck: [4, 14, 0], head: [2, 12, 0], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.24, 0.065, 0.9], footPitchR: -72, kneePoleL: [0.1, 1, 0.2], kneePoleR: [-0.1, 1, 0.1], hR: [-0.62, 0.036, -0.2], pR: [0.2, -1, -0.5], hd: [-0.7, 0, 0.7], palm: [0, -1, 0] },
  hand: { root: [0, 0.215, 0.0], pelvis: [-34, 0, 14], spine: [10, -12, 8], chest: [4, -18, 8], neck: [-2, 12, 0], head: [-4, 12, 0], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.24, 0.065, 0.9], footPitchR: -72, kneePoleL: [0.1, 1, 0.2], kneePoleR: [-0.1, 1, 0.1], hR: [-0.6, 0.036, -0.2], pR: [-0.4, 0, -1], hd: [-1, 0, 0.1], palm: [0, -1, 0] },
  bridge: { root: [-0.02, 0.41, 0.03], pelvis: [-22, 0, 32], spine: [6, -8, 12], chest: [2, -10, 10], neck: [-2, 10, -6], head: [-4, 10, -6], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.26, 0.08, 0.66], footPitchR: -30, kneePoleL: [0.2, 1, 0.5], kneePoleR: [-0.5, 1, 0.3], hR: [-0.6, 0.036, -0.2], pR: [-0.4, 0, -1], hd: [-1, 0, 0.1], palm: [0, -1, 0] },
  pass: { root: [-0.02, 0.5, 0.02], pelvis: [-8, 0, 42], spine: [4, -6, 15], chest: [2, -8, 12], neck: [-2, 8, -10], head: [-4, 9, -10], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.22, 0.25, 0.08], footPitchR: 20, kneePoleL: [0.2, 0.8, 0.8], kneePoleR: [-0.6, 0.5, 0.8], hR: [-0.6, 0.036, -0.2], pR: [-0.4, 0, -1], hd: [-1, 0, 0.1], palm: [0, -1, 0] },
  sweep: { root: [-0.02, 0.512, 0.02], pelvis: [2, 0, 48], spine: [2, -4, 18], chest: [0, -6, 12], neck: [-2, 6, -10], head: [-4, 8, -10], footL: [0.2, 0.08, 0.42], footPitchL: 0, footR: [-0.2, 0.2, -0.44], footPitchR: 66, kneePoleL: [0.2, 0.6, 1], kneePoleR: [-0.4, -0.6, 0.8], hR: [-0.6, 0.036, -0.2], pR: [-0.4, 0, -1], hd: [-1, 0, 0.1], palm: [0, -1, 0] },
  kneel: { root: [0.02, 0.59, 0.03], pelvis: [2, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], footL: [0.16, 0.08, 0.42], footPitchL: 0, footR: [-0.12, 0.195, -0.42], footPitchR: 62, kneePoleL: [0.15, 0.4, 1], kneePoleR: [-0.1, -0.5, 1], hR: [-0.36, 0.56, 0.06], pR: [-0.5, 0.1, -1], hd: [-0.15, -1, 0.1], palm: [1, -0.1, 0] },
  rise: { root: [0.03, 0.78, 0.26], pelvis: [14, 0, 0], spine: [2, 0, 0], chest: [-4, 0, 0], neck: [-6, 0, 0], head: [-6, 0, 0], footL: [0.15, 0.08, 0.42], footPitchL: 0, footR: [-0.12, 0.19, -0.26], footPitchR: 50, kneePoleL: [0.15, 0.2, 1], kneePoleR: [-0.1, -0.1, 1], hR: [-0.38, 0.72, 0.28], pR: [-0.5, 0.1, -1], hd: [-0.15, -1, 0.1], palm: [1, -0.1, 0] },
  stand: { root: [0, 1.0, 0.4], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [-2, 0, 0], head: [-4, 0, 0], footL: [0.14, 0.08, 0.42], footPitchL: 0, footR: [-0.14, 0.08, 0.38], footPitchR: 0, kneePoleL: [0.2, 0, 1], kneePoleR: [-0.2, 0, 1], hR: [-0.34, 0.95, 0.42], pR: [-0.4, 0.1, -1], hd: [-0.1, -1, 0.05], palm: [1, 0, 0] },
};
// 발끝을 들고 있을 때는 둥근 뒤꿈치가 바닥에 닿는 높이로 (발목에서 뒤꿈치까지의 거리)
const heelY = (deg) => Math.max(...[[0.073, 0.062], [0.066, 0.071], [0.058, 0.075]].map(([y, z]) => y * cos(deg * DEG) + z * sin(-deg * DEG))) - 0.004;
const getup = ({ hR, pR, hd, palm, ...p }) => {
  const s = raisedShoulder(fk(p), [0, 1, 0]);
  const [x, y, z] = p.footR;
  return { ...p, footR: [x, p.footPitchR < 0 ? Math.max(y, heelY(p.footPitchR)) : y, z], handL: at('world', add(s, [0.005, 0.651, 0]), [1, 0, -0.3]), handR: at('world', hR, pR, { hd, palm }) };
};
list.push({
  id: 'turkish-getup', title: 'TURKISH', subtitle: 'GET-UP',
  grip: { L: { hand: 'bar', thumb: PRONATED, space: 'world', exact: true }, R: { hand: 'floor', at: 'wrist', space: 'world' } }, prop: { type: 'dumbbells', axis: 'hand', hand: 'L' },
  base: { footYawL: 8, footYawR: -8 }, introCamera: cam([4.4, 2.0, 3.6], [0, 0.6, 0]),
  steps: [
    { title: 'ROLL UP', sub: '시선은 무게에, 팔꿈치 → 손 순서로 짚기', camera: cam([3.0, 2.0, 4.6], [0, 0.6, 0]), hold: 0.3, keys: chain([[0, TG.lie], [1.3, TG.elbow], [2.3, TG.hand]], getup, 16), markers: [trail('handL', 'ARM LOCKED', [0.05, 0.14, 0])] },
    { title: 'SWEEP', sub: '엉덩이를 들고 뻗은 다리를 뒤로 빼기', camera: cam([4.8, 1.6, 2.6], [0, 0.7, 0]), hold: 0.2, keys: chain([[0, TG.hand], [0.9, TG.bridge], [1.5, TG.pass], [2.1, TG.sweep]], getup, 16), markers: [trail('ankleR', 'LEG THROUGH', [0, 0.14, 0])] },
    { title: 'STAND', sub: '상체를 세우고 앞발로 밀어 일어서기', camera: cam([2.9, 1.6, 5.0], [0, 1.0, 0.1]), hold: 0.8, keys: chain([[0, TG.sweep], [1.0, TG.kneel], [1.8, TG.rise], [2.6, TG.stand]], getup, 16), markers: [dot('handL', 'EYES UP', [0.16, 0.02, 0], { labelColor: 'red' })] },
  ],
});

export const MOVES2 = list.map((d) => ({ ...d, fit: true }));
