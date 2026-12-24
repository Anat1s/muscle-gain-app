// 테스트용 사람: 화면 높이를 1로 잡은 좌표로 관절 33개를 만듦 (실제 사람 자료가 아니라 계산으로 만든 막대 인형)
import { J } from '../js/pose/joints.js';

const rad = (d) => (d * Math.PI) / 180;
export const H = 0.87; // 화면에서 키가 차지하는 비율
export const TOP = 0.08;
const at = (f) => TOP + f * H;

// view: front | back | left(왼쪽 옆이 카메라 쪽) | right
// lean: 화면(폰) 기울기, shoulder/hip/head: 사람 왼쪽이 높은 각도, knee: + 안쪽(X자), headFwd: 귀가 어깨보다 앞으로 나온 각도
export function person({ view = 'front', c = 0.28, lean = 0, shoulder = 0, hip = 0, head = 0, knee = 0, headFwd = 4, trunk = 0, sway = 1, kneeBack = 0, noise = 0, v = 0.99 } = {}) {
  const p = {};
  const put = (k, x, y, z = 0, vis = v) => { p[k] = { x, y, z, v: vis }; };
  if (view === 'front' || view === 'back') {
    const s = view === 'front' ? 1 : -1; // 정면이면 사람의 왼쪽이 화면 오른쪽
    const pair = (name, half, y, tilt = 0, z = 0) => {
      const dy = Math.tan(rad(tilt)) * half;
      put(`${name}L`, c + s * half, y - dy, z);
      put(`${name}R`, c - s * half, y + dy, z);
    };
    put('nose', c, at(0.085), -s * 0.05);
    pair('eye', 0.018 * H, at(0.064), head); pair('ear', 0.043 * H, at(0.075), head);
    pair('shoulder', 0.1 * H, at(0.183), shoulder);
    pair('elbow', 0.135 * H, at(0.36)); pair('wrist', 0.165 * H, at(0.49)); pair('index', 0.17 * H, at(0.53));
    pair('hip', 0.055 * H, at(0.475), hip); pair('ankle', 0.055 * H, at(0.96)); pair('heel', 0.05 * H, at(0.985)); pair('toe', 0.065 * H, at(0.995));
    // 무릎: 엉덩이-발목 선에서 안쪽(+)·바깥쪽(-)으로 밀어서 원하는 각도를 만듦
    const len = (0.96 - 0.475) / 2 * H;
    const off = len * Math.tan(rad(knee / 2));
    put('kneeL', c + s * (0.055 * H - off), at(0.7175));
    put('kneeR', c - s * (0.055 * H - off), at(0.7175));
  } else {
    const d = view === 'left' ? -1 : 1; // 왼쪽 옆이 보이면 화면 왼쪽을 바라봄
    const near = view === 'left' ? 'L' : 'R';
    const far = near === 'L' ? 'R' : 'L';
    const ankle = [c, at(0.96)];
    const legLen = (0.96 - 0.475) * H;
    const hipP = [c + d * Math.tan(rad(sway)) * legLen, at(0.475)];
    const torso = (0.475 - 0.183) * H;
    const shP = [hipP[0] + d * Math.tan(rad(trunk)) * torso, at(0.183)];
    const earP = [shP[0] + d * Math.tan(rad(headFwd)) * (0.183 - 0.075) * H, at(0.075)];
    const kneeP = [(hipP[0] + ankle[0]) / 2 - d * Math.tan(rad(kneeBack / 2)) * (legLen / 2), at(0.7175)];
    for (const [side, z] of [[near, -0.08], [far, 0.08]]) {
      const vis = side === near ? v : 0.5;
      put(`ear${side}`, ...earP, z, vis); put(`eye${side}`, earP[0] + d * 0.035 * H, at(0.064), z, vis);
      put(`shoulder${side}`, ...shP, z, vis); put(`hip${side}`, ...hipP, z, vis);
      put(`knee${side}`, ...kneeP, z, vis); put(`ankle${side}`, ...ankle, z, vis);
      put(`heel${side}`, c - d * 0.03 * H, at(0.985), z, vis); put(`toe${side}`, c + d * 0.09 * H, at(0.99), z, vis);
      put(`elbow${side}`, shP[0] + d * 0.02, at(0.36), z, vis); put(`wrist${side}`, shP[0] + d * 0.1 * H, at(0.42), z, vis); put(`index${side}`, shP[0] + d * 0.12 * H, at(0.42), z, vis);
    }
    put('nose', earP[0] + d * 0.055 * H, at(0.085), 0);
  }
  const lm = Array.from({ length: 33 }, () => ({ x: c, y: at(0.08), z: 0, v: 0.9 }));
  let k = 1;
  const r = () => { k = (k * 16807) % 2147483647; return (k / 2147483647 - 0.5) * 2 * noise; };
  const [cx, cy] = [c, 0.5];
  for (const [name, q] of Object.entries(p)) {
    const [dx, dy] = [q.x - cx, q.y - cy];
    const [cs, sn] = [Math.cos(rad(lean)), Math.sin(rad(lean))];
    lm[J[name]] = { x: cx + dx * cs - dy * sn + r(), y: cy + dx * sn + dy * cs + r(), z: q.z, v: q.v };
  }
  return { t: 0, aspect: 0.5625, lm, world: null, mask: null };
}
// 몸 윤곽: rows(y) → [왼쪽 x, 오른쪽 x] 목록
export function maskOf(rows, w = 360, h = 640) {
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (const [a, b] of rows((j + 0.5) / h) || []) {
      for (let i = 0; i < w; i++) { const x = (i + 0.5) / h; if (x >= a && x <= b) data[j * w + i] = 1; }
    }
  }
  return { w, h, data };
}
