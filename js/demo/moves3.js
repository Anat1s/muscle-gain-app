// 맨몸 운동 시연 10개 (만드는 방법은 moves.js 와 같음)
import {
  DEG, mix, mixV, norm, add, mul, mirror, rotX, sweep, arm, both, at, rootFromHip, feet, knees, yaws, pitches, cam, CAM, trail, dot, core, line, two, S,
  STAND, sin, cos, fk, chain, mixPose, raisedShoulder, smooth, tiptoe,
} from './pose-kit.js';

const list = [];
const PALM_Y = 0.036; // 바닥을 짚은 손목 높이
const FLOOR = { hand: 'floor', at: 'wrist', space: 'world' };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// 손바닥을 바닥에 붙임. hd: 왼손 손끝 방향
const palms = (w, pole, hd = [-0.06, 0, 1]) => both(at('world', w, pole, { hd, palm: [0, -1, 0] }));

// 아무것도 안 든 팔. u: 위팔 방향, f: 아래팔 방향 (왼팔 기준), k: 1 왼쪽, -1 오른쪽. 팔을 들면 어깨가 따라 올라가는 만큼도 더함
const free = (pose, k, u, f, extra = {}) => {
  const h = arm('hang', u, f, {}, 0.27);
  const side = (v) => (k > 0 ? v : mirror(v));
  return at('world', add(raisedShoulder(fk(pose), norm(side(u)), k), side(h.p)), side(h.pole), Object.fromEntries(Object.entries(extra).map(([n, v]) => [n, Array.isArray(v) ? side(v) : v])));
};

// 발끝과 손을 바닥에 고정한 자세: 엉덩이를 접은 각도와 팔 길이를 주면 다리 각도를 찾아 온몸의 자리를 정함
// toe: 발을 다 붙였을 때의 발목 z, x: 발 간격, wrist: 왼손목, reach: 어깨~손목 거리(팔을 다 펴면 0.57), hip: 접음(+) / 젖힘(-), flex: 발등을 당긴 각도
const LEG = 0.866;
export function onFloor({ toe, x = 0.09, wrist, reach, hip = 0, spine = 0, chest = 0, neck = -8, head = -6, flex = 7 }) {
  const make = (b) => {
    const pitch = Math.max(0, 90 - b - flex);
    const an = add(tiptoe(x, toe, pitch), [0, 0.008, 0]);
    const p = 90 - b + hip;
    return {
      root: rootFromHip([0, an[1] + LEG * sin(b * DEG), an[2] + LEG * cos(b * DEG)], p), pelvis: [p, 0, 0], spine: [spine, 0, 0], chest: [chest, 0, 0], neck: [neck, 0, 0], head: [head, 0, 0],
      footL: an, footR: mirror(an), ...pitches(pitch),
    };
  };
  const far = (b) => { // 어깨에서 손목까지
    const f = fk(make(b));
    let sh = f.shL;
    for (let i = 0; i < 2; i++) sh = raisedShoulder(f, norm(add(wrist, mul(sh, -1))));
    return dist(sh, wrist);
  };
  let hi = 80;
  while (hi > -12 && far(hi - 5) > reach) hi -= 5;
  let lo = hi - 5;
  for (let i = 0; i < 13; i++) { const m = (lo + hi) / 2; if (far(m) > reach) hi = m; else lo = m; }
  return make((lo + hi) / 2);
}

// ==================== 하체 ====================
// 맨몸 스쿼트: 앉으면서 팔을 앞으로 뻗어 균형을 잡음
const SQ_UP = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };
const SQ_DOWN = { root: [0, 0.535, -0.19], pelvis: [31, 0, 0], spine: [6, 0, 0], chest: [0, 0, 0], neck: [-13, 0, 0], head: [-13, 0, 0] };
const reachOut = (pose, a) => { // a: 팔이 앞으로 올라간 각도. 손바닥은 안쪽 → 아래로
  const t = a / 90;
  const [u, f] = [a * DEG, (a + mix(12, 3, t)) * DEG];
  const dir = norm([mix(0.05, -0.05, t), -cos(f), sin(f)]);
  const h = (k) => free(pose, k, [mix(0.16, 0.03, t), -cos(u), sin(u)], dir, { hd: dir, palm: norm(mixV([-1, 0, 0], [-0.45, -1, 0], smooth(0.2, 1, t))) });
  return { ...pose, handL: h(1), handR: h(-1) };
};
list.push(two({
  id: 'bw-squat', title: 'BODYWEIGHT', subtitle: 'SQUAT',
  grip: { hand: 'flat', at: 'wrist', space: 'world' }, base: { ...feet(0.18, 0.08, 0), ...yaws(20), ...knees([0.4, 0, 1]) }, introCamera: cam([3.2, 1.6, 4.5], [0, 1.0, 0]),
}, (u) => reachOut(mixPose(SQ_UP, SQ_DOWN, u), mix(5, 90, smooth(0, 0.85, u))),
S('SIT BACK', '의자에 앉듯 엉덩이를 뒤로, 팔은 앞으로', 2.0, cam([5.0, 1.45, 2.0], [0, 0.95, 0]), [trail('pelvis', 'HIPS BACK', [0, -0.3, -0.34])], { hold: 0.4 }),
S('STAND UP', '발 전체로 바닥을 밀며 일어서기', 1.4, cam([2.6, 1.5, 4.9], [0, 0.95, 0]), [{ type: 'ring', at: 'footL', r: 0.1, label: 'FULL FOOT', labelColor: 'red' }, { type: 'ring', at: 'footR', r: 0.1 }], { ease: 'out' })));

// 맨몸 런지: 오른발을 뒤로 빼며 앉았다가 앞발로 밀어 돌아옴. 팔은 걷듯이 엇갈려 흔듦
const swingArm = (pose, k, a, bend) => { // a: 위팔이 앞(+)뒤(-)로 간 각도, bend: 팔꿈치 굽힌 각도
  const [u, f] = [a * DEG, (a + bend) * DEG];
  return free(pose, k, [0.16, -cos(u), sin(u)], [mix(0.08, -0.16, bend / 90), -cos(f), sin(f)]);
};
const RL = {
  stand: { ...STAND, back: 0, heel: 0, lift: 0, aL: 2, aR: 2, bL: 14, bR: 14 },
  step: { ...STAND, root: [0, 0.975, -0.05], pelvis: [4, 0, 0], back: -0.42, heel: 34, lift: 0.11, aL: -10, aR: 18, bL: 40, bR: 48 },
  plant: { ...STAND, root: [0, 0.865, -0.26], pelvis: [6, 0, 0], back: -0.86, heel: 42, lift: 0, aL: -20, aR: 30, bL: 66, bR: 72 },
  down: { ...STAND, root: [0, 0.605, -0.33], pelvis: [9, 0, 0], neck: [-3, 0, 0], head: [-3, 0, 0], back: -0.86, heel: 66, lift: 0, aL: -30, aR: 42, bL: 78, bR: 88 },
};
const lungeBack = ({ back, heel, lift, aL, aR, bL, bR, ...p }) => ({
  ...p, footL: [0.11, 0.08, 0], footPitchL: 0, footR: add(tiptoe(-0.11, back, heel), [0, lift + 0.007 * smooth(0, 30, heel), 0]), footPitchR: heel, handL: swingArm(p, 1, aL, bL), handR: swingArm(p, -1, aR, bR),
});
list.push({
  id: 'bw-lunge', title: 'BODYWEIGHT', subtitle: 'LUNGE',
  grip: { hand: 'fist', thumb: 'flex', at: 'wrist', space: 'world' }, base: { ...yaws(3), ...knees([0.06, 0, 1]) }, introCamera: cam([4.0, 1.6, 3.8], [0, 0.95, -0.2]),
  steps: [
    { title: 'STEP BACK', sub: '한 발을 뒤로 크게 빼며 그대로 앉기', camera: cam([5.4, 1.35, 1.3], [0, 0.9, -0.2]), hold: 0.4,
      keys: chain([[0, RL.stand], [0.5, RL.step], [0.95, RL.plant], [2.0, RL.down]], lungeBack, 14, 'linear2'), markers: [trail('kneeR', 'KNEE DOWN', [0, -0.13, -0.16])] },
    { title: 'DRIVE UP', sub: '앞발 뒤꿈치로 밀며 제자리로, 좌우 번갈아', camera: cam([3.2, 1.5, 4.7], [0, 0.9, -0.2]), hold: 0.4,
      keys: chain([[0, RL.down], [0.85, RL.plant], [1.25, RL.step], [1.75, RL.stand]], lungeBack, 14, 'linear2'), markers: [{ type: 'ring', at: 'footL', r: 0.11, label: 'HEEL DRIVE', labelColor: 'red' }] },
  ],
});

// 힙 브릿지: 날개뼈가 바닥에 닿은 점을 축으로 몸통이 올라감
const GB_BACK = [0, 0.14, -0.15];
const GB_Z = -0.42;
const bridge = (u) => {
  const a = mix(0, 25, u);
  const [p, s, c] = [-90 - a, a * 0.22, a * 0.26 + 2];
  const q = p + s + c;
  const ch = add([0, 0, GB_Z], mul(rotX(GB_BACK, q), -1)); // 가슴 관절
  const root = add(ch, mul(rotX([0, 0.22, 0], p + s), -1), mul(rotX([0, 0.12, 0], p), -1));
  const up = -84 - q; // 머리는 바닥에 그대로
  return { root, pelvis: [p, 0, 0], spine: [s, 0, 0], chest: [c, 0, 0], neck: [up * 0.55, 0, 0], head: [up * 0.45, 0, 0] };
};
const GB_TOP = bridge(1);
const GB_FOOT = (() => { const hip = add(GB_TOP.root, rotX([0, -0.07, 0], GB_TOP.pelvis[0])); return hip[2] + Math.sqrt(0.44 ** 2 - (0.51 - hip[1]) ** 2); })(); // 위에서 정강이가 수직이 되는 발 자리
list.push(two({
  id: 'glute-bridge', title: 'GLUTE', subtitle: 'BRIDGE',
  grip: FLOOR, base: { ...feet(0.13, 0.08, GB_FOOT), ...yaws(8), ...knees([0.12, 1, 0.5]), ...palms([0.35, PALM_Y, GB_Z + 0.5], [1, 0.15, -0.1], [0.15, 0, 1]) },
  introCamera: cam([4.5, 1.6, 3.4], [0, 0.35, 0]),
}, bridge,
S('BRIDGE UP', '뒤꿈치로 밀어 어깨부터 무릎까지 일직선', 1.5, cam([5.5, 1.1, 1.4], [0, 0.35, 0]), [trail('pelvis', 'HIPS UP', [0, 0.26, 0]), line('kneeL', 'footL', 'VERTICAL SHIN', [0, -0.2, 0])], { ease: 'out', hold: 0.9, tag: 'SQUEEZE 1 SEC' }),
S('LOWER', '허리가 아니라 엉덩이 힘으로 천천히', 2.0, cam([3.4, 1.9, 4.6], [0, 0.35, 0]), [dot('pelvis', 'GLUTES', [0.3, -0.36, 0.2], { labelColor: 'red' })])));

// ==================== 등 ====================
// 슈퍼맨: 엎드려서 팔·가슴·다리를 같이 듦
list.push(two({
  id: 'superman', title: 'SUPERMAN', subtitle: 'HOLD',
  grip: FLOOR, base: { ...yaws(0), ...knees([0.05, -1, 0]) }, introCamera: cam([4.6, 1.5, 3.6], [0, 0.25, 0]),
}, (u) => {
  const hip = [0, mix(0.158, 0.138, u), 0]; // 들수록 배에 무게가 실림
  const pose = { root: rootFromHip(hip, 90), pelvis: [90, 0, 0], spine: [mix(0, -10, u), 0, 0], chest: [mix(0, -13, u), 0, 0], neck: [mix(-8, -9, u), 0, 0], head: [mix(-8, -8, u), 0, 0] };
  const a = mix(-9.5, 9, u) * DEG; // 팔이 수평에서 올라간 각도
  const dir = norm([0.12, sin(a), cos(a)]);
  const sh = raisedShoulder(fk(pose), dir);
  const g = mix(-3.6, 13, u) * DEG; // 다리
  return {
    ...pose, ...both(at('world', add(sh, mul(dir, 0.562)), [1, 0.1, 0], { hd: norm([-0.02, sin(a) * 0.6, 1]), palm: [0, -1, 0] })),
    ...feet(0.11, hip[1] + 0.866 * sin(g), -0.866 * cos(g)), ...pitches(mix(136, 150, u)),
  };
}, S('LIFT', '팔과 가슴, 다리를 동시에 들기', 1.4, cam([5.4, 1.2, 1.6], [0, 0.25, 0]), [trail('handL', 'REACH LONG', [0, 0.3, 0]), trail('ankleL')], { ease: 'out', hold: 1.2, tag: 'HOLD 1-2 SEC' }),
S('LOWER', '턱은 당긴 채 천천히 내려놓기', 1.9, cam([3.2, 2.2, 4.4], [0, 0.25, 0]), [dot('pelvis', 'LOWER BACK', [0, 0.26, 0.04], { labelColor: 'red' })])));

// ==================== 푸시업 ====================
// 파이크 푸시업: 엉덩이를 높이 든 ㅅ자에서 머리를 손 앞쪽 바닥으로
const PK_W = [0.27, PALM_Y, 0.3];
list.push(two({
  id: 'pike-push-up', title: 'PIKE', subtitle: 'PUSH-UP',
  grip: FLOOR, base: { ...yaws(4), ...knees([0.05, -0.4, 1]), ...palms(PK_W, [0.8, 0.6, -0.8], [-0.1, 0, 1]) }, introCamera: cam([4.7, 1.6, 3.4], [0, 0.55, 0]),
}, (u) => onFloor({ toe: -0.66, x: 0.12, wrist: PK_W, hip: mix(103, 114, u), reach: mix(0.563, 0.3, u), neck: mix(8, 4, u), head: mix(6, 4, u) }),
S('LOWER', '정수리를 두 손 사이 바닥 가까이로', 2.0, cam([5.5, 1.3, 1.3], [0, 0.5, 0]), [trail('headTop', 'HEAD DOWN', [0, 0.44, 0.14])], { hold: 0.3 }),
S('PUSH', '엉덩이는 높게 둔 채 바닥을 밀기', 1.4, cam([3.3, 1.9, 4.6], [0, 0.55, 0]), [dot('shoulderR', 'SHOULDERS', [-0.34, 0.1, 0.05], { labelColor: 'red' })], { ease: 'out' })));

// 다이아몬드 푸시업: 두 손을 모으고 팔꿈치를 몸 옆으로
const DM_W = [0.117, PALM_Y, 0.5];
list.push(two({
  id: 'diamond-push-up', title: 'DIAMOND', subtitle: 'PUSH-UP',
  grip: { ...FLOOR, hand: 'diamond' }, base: { ...yaws(2), ...knees([0, -1, 0.2]), ...palms(DM_W, [0.55, 0.35, -1], [-0.45, 0, 0.89]) }, introCamera: cam([4.7, 1.6, 3.6], [0, 0.4, 0]),
}, (u) => onFloor({ toe: -0.87, wrist: DM_W, hip: 0, reach: mix(0.563, 0.304, u) }),
S('LOWER', '가슴을 손등 쪽으로, 팔꿈치는 몸 가까이', 2.0, cam([5.5, 1.25, 1.8], [0, 0.4, 0]), [dot('elbowL', 'ELBOWS IN', [0.05, 0.44, -0.02])], { hold: 0.3 }),
S('PUSH', '팔 뒤쪽 힘으로 끝까지 밀기', 1.3, cam([2.4, 2.5, 4.9], [0, 0.4, 0]), [dot('handL', 'DIAMOND HANDS', [0.24, 0.02, 0.1], { labelColor: 'red' })], { ease: 'out' })));

// 힌두 푸시업: 엉덩이를 든 자세 → 가슴이 바닥을 스치며 앞으로 → 상체를 들어 올림
const HD_W = [0.25, PALM_Y, 0.6];
const HD = {
  dog: { hip: 98, spine: 0, chest: 0, neck: 8, head: 6, reach: 0.563 },
  tip: { hip: 80, spine: 0, chest: 0, neck: 4, head: 2, reach: 0.45 },
  dive: { hip: 62, spine: -1, chest: -1, neck: -4, head: -4, reach: 0.34 },
  low: { hip: 28, spine: -4, chest: -4, neck: -12, head: -10, reach: 0.245 },
  scoop: { hip: 1, spine: -12, chest: -12, neck: -10, head: -10, reach: 0.34 },
  cobra: { hip: -17, spine: -23, chest: -19, neck: -4, head: -6, reach: 0.56 },
  plank: { hip: 30, spine: 0, chest: 0, neck: 0, head: 0, reach: 0.564 },
};
const hindu = (o) => onFloor({ toe: -0.78, x: 0.16, wrist: HD_W, ...o });
list.push({
  id: 'hindu-push-up', title: 'HINDU', subtitle: 'PUSH-UP',
  grip: FLOOR, base: { ...yaws(6), ...knees([0.05, -1, 0.3]), ...palms(HD_W, [0.8, 0.6, -0.8]) }, introCamera: cam([4.7, 1.6, 3.4], [0, 0.5, 0]),
  steps: [
    { title: 'DIVE', sub: '엉덩이를 높이 들었다가 가슴을 바닥 가까이로', camera: cam([5.5, 1.3, 1.2], [0, 0.5, 0]), hold: 0.05, keys: chain([[0, HD.dog], [0.6, HD.tip], [1.05, HD.dive], [1.6, HD.low]], hindu, 14, 'linear2'), markers: [trail('head', 'SWOOP', [0, 0.26, 0.2])] },
    { title: 'SCOOP UP', sub: '바닥을 스치듯 앞으로 나가며 상체 들기', camera: cam([4.9, 1.3, 2.9], [0, 0.45, 0]), hold: 0.6, keys: chain([[0, HD.low], [0.55, HD.scoop], [1.3, HD.cobra]], hindu, 14, 'linear2'), markers: [trail('head', 'CHEST UP', [0, 0.18, 0.06])] },
    { title: 'PUSH BACK', sub: '팔을 편 채 엉덩이를 다시 높이', camera: cam([3.4, 1.9, 4.5], [0, 0.5, 0]), hold: 0.3, keys: chain([[0, HD.cobra], [0.8, HD.plank], [1.6, HD.dog]], hindu, 14, 'linear2'), markers: [trail('pelvis', 'HIPS HIGH', [0, 0.32, 0])] },
  ],
});

// ==================== 코어 ====================
// 사이드 플랭크: 왼쪽 팔뚝으로 버팀. 머리는 -Z, 가슴은 +X 를 봄
const SP_EL = 0.056; // 팔꿈치 높이
const SP_TOP = 17.2; // 다 들었을 때 다리 각도
const SP_FOOT = [0, 0.118, 0.62]; // 두 발목 가운데
const sideUp = (u) => { // u: 0 엉덩이가 내려간 자세 → 1 몸이 일직선
  const make = (th, bend) => { // th: 다리·골반 각도, bend: 옆구리를 구부린 각도
    const dir = [0, sin(th * DEG), -cos(th * DEG)];
    const root = add(SP_FOOT, mul(dir, 0.866 + 0.07));
    const side = [0, -cos(th * DEG), -sin(th * DEG)]; // 몸의 왼쪽(바닥 쪽)
    return {
      root, pelvis: [0, 90, -(90 - th)], spine: [0, 0, bend * 0.5], chest: [0, 0, bend * 0.5], neck: [0, 0, -bend * 0.3], head: [0, 0, -bend * 0.3],
      footL: add(SP_FOOT, mul(side, 0.048)), footR: add(SP_FOOT, mul(side, -0.048)), footYawL: 90, footYawR: 90, footRollL: -(90 - th), footRollR: -(90 - th), footPitchL: 0, footPitchR: 0,
    };
  };
  const low = (pose) => raisedShoulder(fk(pose), [0, -1, 0])[1];
  let [a, b] = [0, 75]; // 옆구리 각도 또는 다리 각도를 찾아 왼쪽 어깨가 팔꿈치 바로 위 0.3m 에 오게
  const th = mix(8.5, SP_TOP, u);
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (low(make(th, m)) < SP_EL + 0.299) a = m; else b = m; }
  const pose = make(th, (a + b) / 2);
  const f = fk(pose);
  const sL = raisedShoulder(f, [0, -1, 0]);
  const sR = raisedShoulder(f, [0, 1, 0], -1);
  return {
    ...pose, handL: at('world', [sL[0] + 0.27, PALM_Y, sL[2]], [-1, -1, 0], { hd: [1, 0, 0], palm: [0, -1, 0] }),
    handR: at('world', add(sR, [0.02, 0.566, 0]), [-1, 0, -0.2], { hd: [0.03, 1, 0], palm: [1, 0, 0] }),
  };
};
list.push({
  id: 'side-plank', title: 'SIDE', subtitle: 'PLANK', front: 90,
  grip: { L: FLOOR, R: { hand: 'flat', at: 'wrist', space: 'world' } }, base: { kneePoleL: [1, 0, 0], kneePoleR: [1, 0, 0] }, introCamera: cam([5.0, 1.6, 2.8], [0, 0.5, 0]),
  steps: [
    { title: 'LIFT', sub: '팔꿈치는 어깨 바로 아래, 엉덩이 들기', camera: cam([5.6, 1.3, 0.6], [0, 0.5, 0]), hold: 0.4, keys: sweep(sideUp, 0, 1, 1.5, 'out'), markers: [trail('pelvis', 'HIPS UP', [0, 0.3, 0.1]), line('shoulderL', 'elbowL', 'STACKED', [0, 0.06, 0.34])] },
    { title: 'HOLD', sub: '머리부터 발끝까지 옆으로 일직선', tag: 'BREATHE', camera: cam([5.0, 1.5, -2.2], [0, 0.5, 0]), hold: 0.2,
      keys: [...sweep(sideUp, 1, 0.955, 1.6), ...sweep(sideUp, 0.955, 1, 1.6).slice(1).map((k) => ({ ...k, t: k.t + 1.6 }))], markers: [line('head', 'ankleR', 'ONE LINE', [0, 0.26, 0]), dot('pelvis', 'SIDE ABS', [0, -0.32, -0.12], { labelColor: 'red' })] },
  ],
});

// 마운틴 클라이머: 손은 고정, 무릎을 번갈아 가슴으로
const MC_W = [0.21, PALM_Y, 0.655];
// 다리 하나의 각도. th: 허벅지(뒤로 곧게 = 0, 아래 = 90, 앞 = 180), kn: 무릎 굽힘
const legOf = (hip, an) => {
  const [y, z] = [an[1] - hip[1], an[2] - hip[2]];
  const d = Math.min(0.8699, Math.hypot(y, z));
  const kn = 180 - Math.acos((0.44 ** 2 + 0.43 ** 2 - d * d) / (2 * 0.44 * 0.43)) / DEG;
  return { th: Math.atan2(-y, -z) / DEG + Math.asin((0.43 * sin(kn * DEG)) / d) / DEG, kn };
};
const climb = ({ l, r, up }) => { // l, r: 왼·오른 무릎이 앞으로 온 정도(0~1), up: 엉덩이 높이
  const m = Math.max(l, r);
  const body = onFloor({ toe: -0.84, wrist: MC_W, hip: mix(6, 16, up ?? m), reach: 0.563, spine: 3 * m });
  const hip = add(body.root, rotX([0, -0.07, 0], body.pelvis[0]));
  const back = legOf(hip, body.footL);
  const one = (k, t) => {
    if (t < 1e-4) return { p: k > 0 ? body.footL : body.footR, pitch: body.footPitchL };
    const th = mix(back.th, 148, t) * DEG;
    const kn = (mix(back.kn, 133, t) + 34 * sin(Math.PI * t)) * DEG;
    const p = [k * mix(0.09, 0.1, t), hip[1] - 0.44 * sin(th) - 0.43 * sin(th - kn), hip[2] - 0.44 * cos(th) - 0.43 * cos(th - kn)];
    return { p, pitch: mix(body.footPitchL, 112, smooth(0, 0.6, t)) };
  };
  const [L, R] = [one(1, l), one(-1, r)];
  return { ...body, footL: L.p, footR: R.p, footPitchL: L.pitch, footPitchR: R.pitch };
};
const RUN = Array.from({ length: 21 }, (_, i) => climb({ l: (1 + cos((i / 20) * Math.PI * 2)) / 2, r: (1 - cos((i / 20) * Math.PI * 2)) / 2, up: 1 })); // 왼무릎 → 오른무릎 → 왼무릎
const run = (n, t) => Array.from({ length: n * 20 + 1 }, (_, i) => ({ t: (i / 20) * t, ease: 'linear', ...RUN[i && i % 20 === 0 ? 20 : i % 20] }));
list.push({
  id: 'mountain-climber', title: 'MOUNTAIN', subtitle: 'CLIMBER',
  grip: FLOOR, base: { ...yaws(0), ...knees([0.1, -0.25, 1]), ...palms(MC_W, [0.7, 0.2, -1]) }, introCamera: cam([4.7, 1.6, 3.4], [0, 0.45, 0]),
  steps: [
    { title: 'KNEE DRIVE', sub: '어깨는 손목 위에, 무릎을 가슴 쪽으로', camera: cam([5.5, 1.2, 1.3], [0, 0.45, 0]), hold: 0.05,
      keys: chain([[0, { l: 0, r: 0 }], [0.75, { l: 1, r: 0 }], [1.0, { l: 1, r: 0 }], [1.65, { l: 0, r: 0 }], [2.4, { l: 0, r: 1 }], [2.65, { l: 0, r: 1 }], [3.3, { l: 0, r: 0 }]], climb, 18), markers: [trail('kneeL', 'KNEE TO CHEST', [0, -0.34, -0.34])] },
    { title: 'SWITCH', sub: '엉덩이는 낮게, 뛰듯이 발 바꾸기', camera: cam([3.6, 1.7, 4.3], [0, 0.45, 0]), hold: 0, keys: [...chain([[0, { l: 0, r: 0, up: 0 }], [0.5, { l: 1, r: 0, up: 1 }]], climb, 20), ...run(4, 0.95).slice(1).map((k) => ({ ...k, t: k.t + 0.5 })), ...chain([[4.3, { l: 1, r: 0, up: 1 }], [4.9, { l: 0, r: 0, up: 0 }]], climb, 20).slice(1)], markers: [core('HIPS LOW', [0, 0.26, 0])] },
  ],
});

// ==================== 전신 ====================
// 스프롤: 상대가 다리로 파고들 때 손을 짚고 다리를 뒤로 던지며 엉덩이로 누름
const SW = [0.25, PALM_Y, 0.44];
const SPR = {
  stance: { root: [0, 0.79, -0.13], pelvis: [30, 0, 0], spine: [8, 0, 0], chest: [6, 0, 0], neck: [-15, 0, 0], head: [-15, 0, 0], foot: [0.21, 0.08, 0], pitch: 0, knee: [0.4, 0, 1], hand: 0 },
  drop: { root: [0, 0.6, -0.2], pelvis: [76, 0, 0], spine: [17, 0, 0], chest: [10, 0, 0], neck: [-24, 0, 0], head: [-20, 0, 0], foot: [0.21, 0.08, 0], pitch: 0, knee: [0.4, 0.1, 1], hand: 1 },
  fly: { root: [0, 0.58, -0.06], pelvis: [88, 0, 0], spine: [2, 0, 0], chest: [0, 0, 0], neck: [-18, 0, 0], head: [-14, 0, 0], foot: [0.25, 0.38, -0.55], pitch: 70, knee: [0.3, -0.6, 1], hand: 1 },
  flat: { root: [0, 0.192, -0.02], pelvis: [70, 0, 0], spine: [-23, 0, 0], chest: [-22, 0, 0], neck: [-2, 0, 0], head: [-3, 0, 0], foot: [0.28, 0.2, -0.925], pitch: 82, knee: [0.2, -1, 0.2], hand: 1 },
};
const guard = at('world', [0.17, 0.95, 0.5], [0.8, -0.6, -0.5], { hd: norm([-0.15, 0.55, 0.8]), palm: norm([-0.7, -0.55, 0.3]) });
const plant = at('world', SW, [0.7, 0.2, -1], { hd: [-0.06, 0, 1], palm: [0, -1, 0] });
const sprawl = ({ foot, pitch, knee, hand, ...p }) => {
  const h = mixPose({ p: guard.p, pole: guard.pole, hd: guard.hd, palm: guard.palm }, { p: plant.p, pole: plant.pole, hd: plant.hd, palm: plant.palm }, hand);
  return { ...p, ...both({ space: 'world', ...h, hd: norm(h.hd), palm: norm(h.palm) }), footL: foot, footR: mirror(foot), ...pitches(pitch), ...knees(knee) };
};
list.push({
  id: 'sprawl', title: "WRESTLER'S", subtitle: 'SPRAWL',
  grip: FLOOR, base: { ...yaws(12) }, introCamera: cam([4.4, 1.7, 3.8], [0, 0.8, 0]),
  steps: [
    { title: 'DROP', sub: '무릎과 엉덩이를 낮춰 두 손을 바닥에', camera: cam([5.2, 1.4, 1.8], [0, 0.7, 0]), hold: 0.05, ahead: true, keys: chain([[0, SPR.stance], [0.75, SPR.drop]], sprawl, 18), markers: [trail('handL', 'HANDS DOWN', [0, -0.13, 0.12])] },
    { title: 'SHOOT BACK', sub: '두 다리를 뒤로 던지고 엉덩이를 바닥으로', camera: cam([5.2, 1.4, 1.8], [0, 0.6, -0.2]), hold: 0.7, tag: 'HIPS DOWN', keys: chain([[0, SPR.drop], [0.3, SPR.fly], [0.7, SPR.flat]], sprawl, 24, 'linear2'), markers: [trail('ankleL', 'LEGS BACK', [0, 0.5, -0.1])] },
    { title: 'BACK TO STANCE', sub: '발을 당겨 와 바로 자세 잡기', camera: cam([3.4, 1.6, 4.6], [0, 0.7, 0]), hold: 0.5, keys: chain([[0, SPR.flat], [0.5, SPR.fly], [0.8, SPR.drop], [1.5, SPR.stance]], sprawl, 20, 'linear2'), markers: [core('READY', [0.52, 0.04, 0])] },
  ],
});

export const MOVES3 = list.map((d) => ({ ...d, fit: true }));
