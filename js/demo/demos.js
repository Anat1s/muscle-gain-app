// 운동 시연 데이터
// 좌표: 미터, Y 위, 마네킹은 +Z(카메라 쪽)를 바라봄, 마네킹의 왼쪽 = +X
// 손 위치 space: 'chest'(가슴 기준) | 'hang'(어깨 기준 오프셋) | 'world'
// grip: 손 모양(hand)과 엄지 방향(thumb, 왼손 기준 · 가슴 좌표) — 바를 쥐면 엄지가 바 방향
// 나머지 58개는 moves.js(29개), moves2.js(19개), moves3.js(맨몸 10개) 에 있음
// 각 step: title(영문 제목), sub(한글 큐), tag(선택), camera, keys(키프레임), markers(표시)

import { MOVES } from './moves.js';
import { MOVES2 } from './moves2.js';
import { MOVES3 } from './moves3.js';

const mirror = (p) => [-p[0], p[1], p[2]];
const hands = (space, pL, poleL) => ({
  handL: { space, p: pL, pole: poleL },
  handR: { space, p: mirror(pL), pole: mirror(poleL) },
});

// 카메라 프리셋 (거리 약 5.5m, 마네킹이 화면 중앙~아래쪽 절반을 차지)
const CAM = {
  front34: { pos: [2.3, 1.55, 4.9], target: [0, 1.02, 0] },
  front34Low: { pos: [2.0, 0.95, 5.0], target: [0, 0.98, 0] },
  side: { pos: [5.3, 1.35, 1.0], target: [0, 0.98, 0] },
  side34: { pos: [4.3, 1.75, 3.0], target: [0, 1.07, 0] },
  back34: { pos: [-2.6, 1.7, -4.6], target: [0, 1.05, 0] },
  upper: { pos: [2.0, 1.8, 4.8], target: [0, 1.2, 0] },
  high: { pos: [2.0, 3.0, 4.0], target: [0, 1.3, 0] },
  highBack: { pos: [-2.2, 3.0, -3.8], target: [0, 1.3, 0] },
  press: { pos: [0.7, 1.75, 5.9], target: [0, 1.3, 0] },
  rdl: { pos: [4.4, 1.45, 3.4], target: [0, 0.95, 0] },
  upperSide: { pos: [4.3, 1.8, 2.4], target: [0, 1.15, 0] },
  front: { pos: [0.5, 1.4, 5.4], target: [0, 1.05, 0] },
};

// ---------- 바벨 백스쿼트 ----------
const squatFeet = {
  footL: [0.18, 0.08, 0], footR: [-0.18, 0.08, 0], footYawL: 20, footYawR: -20,
  kneePoleL: [0.35, 0, 1], kneePoleR: [-0.35, 0, 1],
};
const squatHands = hands('chest', [0.42, 0.183, -0.092], [0.5, -1, -0.35]);
const SQ_UP = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-3, 0, 0], neck: [0, 0, 0], head: [0, 0, 0] };
const SQ_DOWN = { root: [0, 0.53, -0.2], pelvis: [33, 0, 0], spine: [8, 0, 0], chest: [3, 0, 0], neck: [-14, 0, 0], head: [-14, 0, 0] };

const squat = {
  id: 'back-squat',
  grip: { hand: 'bar', thumb: [-1, 0, 0] },
  title: 'BACK SQUAT',
  subtitle: 'BASICS',
  prop: { type: 'barbell' },
  base: { ...squatFeet, ...squatHands },
  introCamera: { pos: [3.0, 1.7, 4.6], target: [0, 1.05, 0] },
  steps: [
    {
      title: 'BRACE',
      sub: '바는 승모근 위, 숨 들이쉬고 복압',
      camera: CAM.front34,
      keys: [{ t: 0, ...SQ_UP }, { t: 1.6, ...SQ_UP, chest: [-5, 0, 0] }],
      markers: [
        { type: 'ring', at: 'footL', r: 0.1, label: 'FULL FOOT' },
        { type: 'ring', at: 'footR', r: 0.1, delay: 0.15 },
        { type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.12, label: 'BRACE', labelColor: 'red', labelOffset: [-0.45, 0.02, 0.1], delay: 0.3 },
      ],
    },
    {
      title: 'HIPS BACK',
      sub: '엉덩이를 뒤로, 무릎은 발끝 방향으로',
      camera: CAM.side34,
      keys: [{ t: 0, ...SQ_UP }, { t: 2.1, ...SQ_DOWN }],
      hold: 0.6,
      markers: [
        { type: 'trail', at: 'pelvis', label: 'HIP PATH', labelColor: 'red', labelOffset: [0, -0.12, 0.25] },
        { type: 'line', from: 'kneeL', to: 'toeL', label: 'KNEE → TOE', labelOffset: [0, 0.08, 0.1], delay: 0.8 },
      ],
    },
    {
      title: 'DRIVE UP',
      sub: '발 전체로 바닥을 밀며 일어서기',
      camera: CAM.front34Low,
      keys: [{ t: 0, ...SQ_DOWN }, { t: 1.5, ...SQ_UP, ease: 'out' }],
      markers: [
        { type: 'path', pts: [[0.55, 0.45, 0.1], [0.55, 1.05, 0.1]], label: 'DRIVE', labelColor: 'red', labelAt: 'start', labelOffset: [0, -0.07, 0] },
        { type: 'ring', at: 'footL', r: 0.1 },
        { type: 'ring', at: 'footR', r: 0.1 },
      ],
    },
  ],
};


// ---------- 루마니안 데드리프트 ----------
const rdlHands = hands('hang', [0.04, -0.53, 0.138], [0.2, 0, -1]);
const RDL_UP = { root: [0, 1.004, 0], pelvis: [0, 0, 0], spine: [0, 0, 0], chest: [-2, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], ...rdlHands };
const RDL_DOWN = {
  root: [0, 0.955, -0.17], pelvis: [56, 0, 0], spine: [6, 0, 0], chest: [2, 0, 0], neck: [-16, 0, 0], head: [-14, 0, 0],
  ...hands('hang', [0.04, -0.53, -0.25], [0.2, 0, -1]),
};
const rdl = {
  id: 'romanian-deadlift',
  grip: { hand: 'bar', thumb: [-1, 0, 0] },
  title: 'ROMANIAN',
  subtitle: 'DEADLIFT',
  prop: { type: 'barbell' },
  base: { footL: [0.12, 0.08, 0], footR: [-0.12, 0.08, 0], footYawL: 6, footYawR: -6, ...rdlHands },
  introCamera: { pos: [3.4, 1.6, 4.4], target: [0, 1.0, 0] },
  steps: [
    {
      title: 'SOFT KNEES',
      sub: '무릎은 살짝만, 가슴은 펴고',
      camera: CAM.front34,
      keys: [{ t: 0, ...RDL_UP }, { t: 1.4, ...RDL_UP, root: [0, 0.985, 0] }],
      markers: [
        { type: 'ring', at: 'kneeL', floor: false, r: 0.085, label: 'SOFT', labelColor: 'red', labelOffset: [0.2, 0, 0] },
        { type: 'ring', at: 'kneeR', floor: false, r: 0.085, delay: 0.15 },
      ],
    },
    {
      title: 'HINGE',
      sub: '엉덩이를 뒤로 밀며 바는 다리에 붙여서',
      camera: CAM.rdl,
      keys: [{ t: 0, ...RDL_UP, root: [0, 0.985, 0] }, { t: 2.2, ...RDL_DOWN }],
      hold: 0.7,
      markers: [
        { type: 'trail', at: 'handL', label: 'BAR CLOSE', labelColor: 'red', labelOffset: [0, -0.02, 0.32] },
        { type: 'path', pts: [[0.3, 0.98, 0.05], [0.3, 0.98, -0.2], [0.3, 0.96, -0.35]], label: 'HIPS BACK', labelAt: 'start', labelOffset: [0, 0.09, 0.12], delay: 0.3 },
      ],
    },
    {
      title: 'SQUEEZE UP',
      sub: '엉덩이를 앞으로 밀며 일어서기',
      camera: CAM.side34,
      keys: [{ t: 0, ...RDL_DOWN }, { t: 1.6, ...RDL_UP, ease: 'out' }],
      markers: [
        { type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, spin: 0, label: 'GLUTES', labelColor: 'red', labelOffset: [0.45, 0, 0] },
      ],
    },
  ],
};

// ---------- 덤벨 숄더 프레스 ----------
const PRESS_DOWN = hands('chest', [0.31, 0.235, 0.075], [1, -1, 0.15]);
const PRESS_UP = hands('chest', [0.215, 0.845, 0.03], [1, -0.3, 0]);
const press = {
  id: 'db-shoulder-press',
  grip: { hand: 'bar', thumb: [-1, 0, 0], extend: 8 },
  title: 'DUMBBELL',
  subtitle: 'SHOULDER PRESS',
  prop: { type: 'dumbbells', axis: [1, 0, 0] },
  base: { ...PRESS_DOWN },
  introCamera: { pos: [2.6, 1.9, 4.6], target: [0, 1.25, 0] },
  steps: [
    {
      title: 'RACK',
      sub: '덤벨은 어깨 옆, 팔꿈치는 손목 아래',
      camera: CAM.upper,
      keys: [{ t: 0, ...PRESS_DOWN }, { t: 1.4, ...PRESS_DOWN, chest: [-2, 0, 0] }],
      markers: [
        { type: 'line', from: 'handL', to: [0.45, 1.40, 0.05], fromDot: true, label: 'WRIST OVER ELBOW', labelOffset: [0, -0.06, 0] },
      ],
    },
    {
      title: 'PRESS',
      sub: '머리 위로 곧게, 갈비뼈는 내리고',
      tag: 'STRAIGHT UP',
      camera: CAM.press,
      keys: [{ t: 0, ...PRESS_DOWN }, { t: 1.3, ...PRESS_UP, ease: 'out' }],
      hold: 0.5,
      markers: [
        { type: 'trail', at: 'handL', label: 'PATH', labelColor: 'red', labelOffset: [0.25, -0.15, 0] },
        { type: 'trail', at: 'handR' },
      ],
    },
    {
      title: 'LOWER',
      sub: '2초 동안 천천히 내리기',
      camera: CAM.upperSide,
      keys: [{ t: 0, ...PRESS_UP }, { t: 2.0, ...PRESS_DOWN, ease: 'inOut' }],
      markers: [
        { type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.15, label: 'CORE TIGHT', labelColor: 'red', labelOffset: [0.5, 0, 0] },
      ],
    },
  ],
};

// ---------- 원판 헤일로 (그래플러) ----------
// 원판이 옆으로 가면 그쪽이 낮아지게 기울고, 반대쪽 팔은 팔꿈치를 들어 정수리 위로 넘김
const HALO_POLE = [[0, -25], [45, 8], [90, 36], [135, 36], [180, 25], [225, -20], [270, -60], [315, -50], [360, -25]]; // [도는 각도, 팔꿈치 높이 각도] 오른팔 기준
function haloPole(deg) {
  const d = ((deg % 360) + 360) % 360;
  const i = Math.min(7, Math.floor(d / 45));
  const [a, b] = [HALO_POLE[i], HALO_POLE[i + 1]];
  const u = (1 - Math.cos(((d - a[0]) / 45) * Math.PI)) / 2;
  const h = (a[1] + (b[1] - a[1]) * u) * Math.PI / 180;
  return [-Math.cos(h), Math.sin(h), 0.25 - 0.35 * Math.cos(d * Math.PI / 180)];
}
function haloKeys(dir, dur) {
  const keys = [];
  const n = 36;
  for (let i = 0; i <= n; i++) {
    const deg = dir * (i / n) * 360;
    const th = deg * Math.PI / 180;
    const s = Math.sin(th);
    const c = [s * 0.32, 0.43 + 0.085 * s * s, 0.27 * Math.cos(th)];
    const roll = -s * 48 * Math.PI / 180;
    const [x, y] = [Math.cos(roll) * 0.17, Math.sin(roll) * 0.17];
    const pl = haloPole(-deg);
    keys.push({
      t: (i / n) * dur,
      ease: 'linear',
      chest: [0, s * -6, 0],
      head: [Math.cos(th) * 4, 0, 0],
      handL: { space: 'chest', p: [c[0] + x, c[1] + y, c[2]], pole: [-pl[0], pl[1], pl[2]] },
      handR: { space: 'chest', p: [c[0] - x, c[1] - y, c[2]], pole: haloPole(deg) },
    });
  }
  return keys;
}
const halo = {
  id: 'plate-halo',
  grip: { hand: 'flat', thumb: 'rim', plate: 0.222, along: 0.075, palm: 0.013 },
  title: 'PLATE HALO',
  subtitle: 'NECK & SHOULDER',
  prop: { type: 'plate', normal: [0, 0, 1] },
  base: { footL: [0.15, 0.08, 0], footR: [-0.15, 0.08, 0] },
  introCamera: { pos: [2.2, 2.0, 4.0], target: [0, 1.35, 0] },
  steps: [
    {
      title: 'CIRCLE LEFT',
      sub: '원판을 머리 가까이, 몸통은 고정',
      tag: 'CLOSE TO HEAD',
      camera: CAM.high,
      keys: haloKeys(1, 3.4),
      hold: 0.2,
      markers: [
        { type: 'dot', at: 'head', offset: [0, 0.02, 0.1], size: 0.09, label: 'HEAD STILL', labelOffset: [0.3, 0.12, 0] },
        { type: 'arc', at: 'head', dy: -0.04, r: 0.42, from: -40, to: 250, ellipse: 0.85, label: 'HALO', labelColor: 'red', labelOffset: [0.08, 0.06, 0], delay: 0.2 },
      ],
    },
    {
      title: 'CIRCLE RIGHT',
      sub: '반대 방향, 같은 속도로',
      camera: CAM.highBack,
      keys: haloKeys(-1, 3.4),
      hold: 0.2,
      markers: [
        { type: 'arc', at: 'head', dy: -0.04, r: 0.42, from: 40, to: -250, ellipse: 0.85, label: 'HALO', labelColor: 'red', labelOffset: [0, 0.06, 0] },
        { type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.12, label: 'HIPS LOCKED', labelOffset: [-0.5, 0, 0], delay: 0.3 },
      ],
    },
  ],
};

// ---------- 원판 스티어링 (그래플러 그립/어깨) ----------
const ST_DOWN = hands('chest', [0.17, -0.37, 0.25], [1, -0.2, -0.2]);
const ST_UP = hands('chest', [0.17, 0.12, 0.54], [1, -0.4, 0]);
function steer(phi) {
  const r = phi * Math.PI / 180;
  const c = [0, 0.12, 0.54];
  return {
    handL: { space: 'chest', p: [c[0] + Math.cos(r) * 0.17, c[1] + Math.sin(r) * 0.17, c[2]], pole: [1, -0.4, 0] },
    handR: { space: 'chest', p: [c[0] - Math.cos(r) * 0.17, c[1] - Math.sin(r) * 0.17, c[2]], pole: [-1, -0.4, 0] },
  };
}
const steering = {
  id: 'plate-steering',
  grip: { hand: 'plate', thumb: 'plateUp', plate: 0.222, along: 0.07, palm: 0.013 },
  title: 'PLATE',
  subtitle: 'STEERING WHEEL',
  prop: { type: 'plate', normal: [0, 0, 1] },
  base: { footL: [0.16, 0.08, 0], footR: [-0.16, 0.08, 0], ...ST_DOWN },
  introCamera: { pos: [2.8, 1.6, 4.4], target: [0, 1.15, 0] },
  steps: [
    {
      title: 'RAISE',
      sub: '팔을 펴고 어깨 높이까지',
      camera: CAM.side34,
      keys: [{ t: 0, ...ST_DOWN }, { t: 1.4, ...ST_UP }],
      hold: 0.3,
      markers: [
        { type: 'trail', at: 'handL', label: 'ARMS LONG', labelColor: 'red', labelOffset: [0, 0.12, 0.1] },
      ],
    },
    {
      title: 'STEER',
      sub: '핸들처럼 좌우로 돌리기, 어깨는 내린 채',
      tag: 'LEFT · RIGHT',
      camera: CAM.front34,
      keys: [
        { t: 0, ...steer(0) }, { t: 0.9, ...steer(50) }, { t: 2.3, ...steer(-50) }, { t: 3.2, ...steer(0) },
      ],
      markers: [
        { type: 'dot', at: 'handL', size: 0.08 },
        { type: 'dot', at: 'handR', size: 0.08 },
        { type: 'line', from: 'shoulderL', to: 'shoulderR', label: 'SHOULDERS DOWN', labelAt: 'from', labelOffset: [0.32, 0.06, 0] },
      ],
    },
    {
      title: 'LOWER',
      sub: '천천히 내리며 반동 없이',
      camera: CAM.side,
      keys: [{ t: 0, ...ST_UP }, { t: 1.6, ...ST_DOWN }],
      markers: [
        { type: 'ring', at: 'pelvis', floor: false, r: 0.3, ellipse: 0.8, dy: 0.12, label: 'NO SWING', labelColor: 'red', labelOffset: [0, 0.14, 0.3] },
      ],
    },
  ],
};

// ---------- 덤벨 컬 ----------
const CURL_DOWN = hands('chest', [0.27, -0.475, 0.175], [0.15, -0.3, -1]);
const CURL_UP = hands('chest', [0.235, 0.06, 0.19], [0.15, -0.6, -1]);
const curl = {
  id: 'db-curl',
  grip: { hand: 'bar', thumb: [1, 0, 0] },
  title: 'DUMBBELL',
  subtitle: 'CURL',
  prop: { type: 'dumbbells', axis: [1, 0, 0] },
  base: { ...CURL_DOWN },
  introCamera: { pos: [2.4, 1.6, 4.3], target: [0, 1.1, 0] },
  steps: [
    {
      title: 'CURL',
      sub: '팔꿈치는 옆구리에 고정',
      tag: 'ELBOWS PINNED',
      camera: CAM.side34,
      keys: [{ t: 0, ...CURL_DOWN }, { t: 1.2, ...CURL_UP, ease: 'out' }],
      hold: 0.5,
      markers: [
        { type: 'trail', at: 'handL', label: 'ARC', labelColor: 'red', labelOffset: [0, 0.05, 0.2] },
      ],
    },
    {
      title: 'LOWER',
      sub: '3초 동안 천천히, 끝까지 펴기',
      camera: CAM.front34,
      keys: [{ t: 0, ...CURL_UP }, { t: 2.6, ...CURL_DOWN, ease: 'inOut' }],
      markers: [
        { type: 'dot', at: 'handL', size: 0.08, label: '3 SEC', labelColor: 'red', labelOffset: [0.15, 0, 0] },
      ],
    },
  ],
};

export const DEMOS = Object.fromEntries([squat, rdl, press, halo, steering, curl, ...MOVES, ...MOVES2, ...MOVES3].map((d) => [d.id, d]));

