// 스키닝 마네킹: 하나로 이어진 몸 메시가 뼈대를 따라 휘어짐
// - 기본(바인드) 자세: 똑바로 서서 팔을 내린 자세, +Z를 바라봄, 왼쪽 = +X
// - 모든 팔다리·몸통을 세로 방향 단면(loft)으로 만들고 근육은 단면 반지름의 굴곡으로 표현
// - 팔다리 관절 위치는 IK로 정하고, 뼈 방향을 맞춰 메시를 변형
import * as THREE from 'three';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
export const LEN = { upperArm: 0.3, forearm: 0.27, thigh: 0.44, shin: 0.43 };
export const SHOULDER = [0.2, 0.15, 0]; // 가슴 노드 기준
export const HIP = [0.095, -0.07, 0]; // 골반 노드 기준
const ROOT_Y = 0.97;

// 뼈 번호
const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  uaL: 5, faL: 6, handL: 7, uaR: 8, faR: 9, handR: 10,
  thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16,
};

// ---------- 수학 도우미 ----------
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const angDist = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const gaussA = (th, c, w) => Math.exp(-((angDist(th, c) / w) ** 2));
const ellR = (a, b, th) => (a * b) / Math.sqrt((b * Math.cos(th)) ** 2 + (a * Math.sin(th)) ** 2);
const superR = (a, b, th, n) => (Math.abs(Math.cos(th) / a) ** n + Math.abs(Math.sin(th) / b) ** n) ** (-1 / n);

// Catmull-Rom 보간 표: rows = [[x, v1, v2, ...], ...] (x 오름차순)
function table(rows) {
  const n = rows.length;
  const m = rows[0].length - 1;
  return (x) => {
    if (x <= rows[0][0]) return rows[0].slice(1);
    if (x >= rows[n - 1][0]) return rows[n - 1].slice(1);
    let i = 0;
    while (x > rows[i + 1][0]) i++;
    const t = (x - rows[i][0]) / (rows[i + 1][0] - rows[i][0]);
    const t2 = t * t;
    const t3 = t2 * t;
    const out = [];
    for (let k = 1; k <= m; k++) {
      const p0 = rows[Math.max(0, i - 1)][k];
      const p1 = rows[i][k];
      const p2 = rows[i + 1][k];
      const p3 = rows[Math.min(n - 1, i + 2)][k];
      out.push(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3));
    }
    return out;
  };
}

// 세로 구간별 뼈 가중치: segs = [[bone, yFrom, yTo]...] 위에서 아래 순서 아님, 겹치는 구간은 선형 블렌드
function blendY(y, a, b, y0, y1) {
  // y >= y1 → a, y <= y0 → b (y1 > y0)
  const t = sstep(y0, y1, y);
  return [[a, t], [b, 1 - t]];
}

// ---------- 지오메트리 빌더 ----------
class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.skinI = [];
    this.skinW = [];
    this.idx = [];
  }

  // 로프트: point(u, th) → [x,y,z], u: 0..1 (rings+1개), th: 0..2π (seg개, 이음새 없음)
  loft({ rings, seg = 36, point, weights, capStart = false, capEnd = false, mirror = false, open = false }) {
    const P = [];
    const W = [];
    for (let i = 0; i <= rings; i++) {
      const u = i / rings;
      for (let j = 0; j < seg; j++) {
        const th = (j / seg) * TAU;
        const p = point(u, th);
        if (mirror) p[0] = -p[0];
        P.push(p);
        W.push(weights(u, th, p));
      }
    }
    const I = [];
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        const c = (i + 1) * seg + j;
        const d = (i + 1) * seg + ((j + 1) % seg);
        I.push(a, b, c, b, d, c);
      }
    }
    const ringCenter = (i) => {
      const c = [0, 0, 0];
      for (let j = 0; j < seg; j++) { const p = P[i * seg + j]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      return c.map((v) => v / seg);
    };
    if (capStart) {
      const ci = P.length;
      P.push(ringCenter(0));
      W.push(W[0]);
      for (let j = 0; j < seg; j++) I.push(ci, (j + 1) % seg, j);
    }
    if (capEnd) {
      const ci = P.length;
      P.push(ringCenter(rings));
      W.push(W[rings * seg]);
      const o = rings * seg;
      for (let j = 0; j < seg; j++) I.push(ci, o + j, o + ((j + 1) % seg));
    }
    // 바깥을 향하도록 방향 자동 보정 (가운데 링의 삼각형 법선과 축→정점 방향 비교)
    const mid = Math.floor(rings / 2);
    const cm = ringCenter(mid);
    const t0 = I.slice(mid * seg * 6, mid * seg * 6 + 3).map((k) => new THREE.Vector3(...P[k]));
    const nrm = new THREE.Vector3().subVectors(t0[1], t0[0]).cross(new THREE.Vector3().subVectors(t0[2], t0[0]));
    const out = new THREE.Vector3().subVectors(t0[0], new THREE.Vector3(...cm));
    if (nrm.dot(out) < 0) for (let k = 0; k < I.length; k += 3) { const tmp = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = tmp; }
    this.addPart(P, W, I, open);
  }

  addPart(P, W, I) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
    g.setIndex(I);
    g.computeVertexNormals();
    const n = g.attributes.normal.array;
    const base = this.pos.length / 3;
    P.forEach((p) => this.pos.push(p[0], p[1], p[2]));
    for (let k = 0; k < n.length; k++) this.nor.push(n[k]);
    W.forEach((w) => {
      const pairs = w.filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const s = pairs.reduce((t, x) => t + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        this.skinI.push(pairs[k] ? pairs[k][0] : 0);
        this.skinW.push(pairs[k] ? pairs[k][1] / s : 0);
      }
    });
    I.forEach((k) => this.idx.push(k + base));
    g.dispose();
  }

  // 타원체 (구 로프트 + 변형)
  blob({ center, scale, rotZ = 0, displace = null, weights, rings = 20, seg = 28, mirror = false }) {
    const [a, b, c] = scale;
    const cz = Math.cos(rotZ);
    const sz = Math.sin(rotZ);
    this.loft({
      rings, seg, mirror, capStart: true, capEnd: true,
      point: (u, th) => {
        const ph = lerp(0.02, 0.98, u) * Math.PI;
        const n = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
        let p = [n[0] * a, n[1] * b, n[2] * c];
        if (displace) {
          const d = displace(n);
          p = [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
        }
        const x = p[0] * cz - p[1] * sz;
        const y = p[0] * sz + p[1] * cz;
        return [center[0] + x, center[1] + y, center[2] + p[2]];
      },
      weights: (u, th) => weights(Math.cos(lerp(0.02, 0.98, u) * Math.PI), th),
    });
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinW, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// ---------- 몸 형태 ----------
// 몸통 단면 표: y, 반폭(W), 반깊이(D), 중심 z
const TORSO = table([
  [0.8, 0.158, 0.106, -0.005], [0.9, 0.172, 0.118, -0.01], [0.98, 0.163, 0.11, -0.004],
  [1.05, 0.146, 0.102, 0.004], [1.12, 0.149, 0.105, 0.008], [1.2, 0.166, 0.114, 0.01],
  [1.28, 0.183, 0.123, 0.012], [1.35, 0.196, 0.128, 0.014], [1.41, 0.206, 0.124, 0.01],
  [1.455, 0.198, 0.112, 0.0], [1.49, 0.176, 0.098, -0.012], [1.52, 0.13, 0.082, -0.014], [1.55, 0.07, 0.064, -0.008],
]);
const FRONT = Math.PI / 2;
const BACK = Math.PI * 1.5;

function torsoRadius(y, th) {
  const [W, D] = TORSO(y);
  let r = superR(W, D, th, 2.35);
  // 가슴 (아래쪽 경계가 더 선명하도록 비대칭)
  const pecY = y < 1.39 ? gauss(y, 1.39, 0.03) : gauss(y, 1.39, 0.05);
  r += 0.032 * pecY * (gaussA(th, FRONT - 0.58, 0.45) + gaussA(th, FRONT + 0.58, 0.45));
  r -= 0.006 * pecY * gaussA(th, FRONT, 0.08); // 가슴 가운데 골
  // 복근 3줄 + 가운데 선
  if (y > 1.0 && y < 1.31) {
    const absW = gaussA(th, FRONT - 0.2, 0.15) + gaussA(th, FRONT + 0.2, 0.15);
    const rows = Math.abs(Math.sin(((y - 1.025) / 0.083) * Math.PI));
    r += 0.011 * absW * rows ** 0.7 * sstep(1.0, 1.06, y) * sstep(1.31, 1.26, y);
    r -= 0.004 * gaussA(th, FRONT, 0.05) * sstep(1.0, 1.05, y);
  }
  // 외복사근, 광배근, 척추 골, 승모근
  r += 0.007 * gauss(y, 1.08, 0.05) * (gaussA(th, 0.35, 0.3) + gaussA(th, Math.PI - 0.35, 0.3));
  r += 0.028 * gauss(y, 1.3, 0.07) * (gaussA(th, BACK - 0.95, 0.45) + gaussA(th, BACK + 0.95, 0.45));
  r -= 0.006 * gaussA(th, BACK, 0.07) * sstep(1.0, 1.1, y) * sstep(1.48, 1.4, y);
  r += 0.02 * gauss(y, 1.49, 0.04) * (gaussA(th, BACK - 0.7, 0.5) + gaussA(th, BACK + 0.7, 0.5));
  return r;
}

const ARM = table([
  [0.89, 0.033], [0.94, 0.037], [1.0, 0.047], [1.07, 0.056], [1.13, 0.052], [1.17, 0.049],
  [1.22, 0.058], [1.3, 0.065], [1.38, 0.064], [1.44, 0.05],
]);
function armRadius(y, th) {
  let r = ARM(y)[0];
  r += 0.017 * gauss(y, 1.27, 0.055) * gaussA(th, FRONT, 0.75); // 이두
  r += 0.014 * gauss(y, 1.33, 0.07) * gaussA(th, BACK, 0.85); // 삼두
  r += 0.008 * gauss(y, 1.09, 0.05) * gaussA(th, 0.5, 0.6); // 상완요골근
  const flat = sstep(1.0, 0.93, y); // 손목은 납작하게
  return r * (1 + 0.1 * flat * Math.cos(th) ** 2) * (1 - 0.22 * flat * Math.sin(th) ** 2);
}

const LEG = table([
  [0.03, 0.033], [0.06, 0.034], [0.12, 0.038], [0.2, 0.047], [0.3, 0.058], [0.36, 0.061],
  [0.43, 0.055], [0.47, 0.057], [0.52, 0.068], [0.6, 0.081], [0.7, 0.092], [0.8, 0.1], [0.9, 0.104], [0.99, 0.1],
]);
function legRadius(y, th) {
  let r = LEG(y)[0];
  r += 0.016 * gauss(y, 0.68, 0.1) * gaussA(th, FRONT, 0.7); // 대퇴사두
  r += 0.012 * gauss(y, 0.56, 0.045) * gaussA(th, Math.PI * 0.85, 0.35); // 내측광근 (안쪽 위 물방울)
  r += 0.009 * gauss(y, 0.7, 0.1) * gaussA(th, 0.15, 0.5); // 외측광근
  r += 0.008 * gauss(y, 0.72, 0.1) * gaussA(th, BACK, 0.7); // 햄스트링
  r += 0.011 * gauss(y, 0.475, 0.022) * gaussA(th, FRONT, 0.45); // 무릎뼈
  const calf = y < 0.34 ? gauss(y, 0.34, 0.075) : gauss(y, 0.34, 0.045);
  r += 0.025 * calf * (gaussA(th, BACK - 0.45, 0.45) + gaussA(th, BACK + 0.45, 0.45)); // 종아리
  r -= 0.004 * gauss(y, 0.24, 0.08) * gaussA(th, FRONT, 0.4); // 정강이 앞은 평평
  return r;
}

// 발 (발목 기준 좌표, +Z 방향): z, 반폭, 윗면 y, 바닥 y
const FOOT = table([
  [-0.065, 0.024, -0.035, -0.07], [-0.045, 0.034, -0.005, -0.077], [-0.01, 0.037, 0.012, -0.078],
  [0.04, 0.039, -0.008, -0.078], [0.1, 0.047, -0.033, -0.078], [0.145, 0.05, -0.048, -0.077],
  [0.18, 0.046, -0.056, -0.076], [0.205, 0.032, -0.062, -0.074],
]);

// 몸통 세로 위치별 뼈 가중치 (골반 → 허리 → 가슴 → 목)
function torsoWeights(y) {
  const wn = sstep(1.5, 1.55, y);
  const tc = sstep(1.17, 1.3, y);
  const ts = sstep(0.96, 1.06, y);
  return [[B.neck, wn], [B.chest, tc * (1 - wn)], [B.spine, ts * (1 - tc)], [B.hips, 1 - ts]];
}

function buildSkin() {
  const b = new Builder();
  for (const side of ['L', 'R']) {
    const m = side === 'R';
    const ua = m ? B.uaR : B.uaL;
    const fa = m ? B.faR : B.faL;
    const th = m ? B.thR : B.thL;
    const sh = m ? B.shR : B.shL;
    const ft = m ? B.ftR : B.ftL;
    const ax = SHOULDER[0];
    // 팔 (어깨 → 손목)
    b.loft({
      rings: 56, seg: 32, mirror: m, capStart: true,
      point: (u, t) => { const y = lerp(1.44, 0.885, u); const r = armRadius(y, t); return [ax + Math.cos(t) * r, y, Math.sin(t) * r]; },
      weights: (u) => { const y = lerp(1.44, 0.885, u); return blendY(y, ua, fa, 1.12, 1.2); },
    });
    // 삼각근 (위는 가슴, 아래는 위팔을 따라감)
    b.blob({
      center: [0.208, 1.415, 0.0], scale: [0.064, 0.088, 0.074], rotZ: 0.22, mirror: m, rings: 22, seg: 30,
      displace: (n) => 0.006 * gauss(n[2], 0.6, 0.4) - 0.004 * gauss(n[2], -0.6, 0.4),
      weights: (ny) => { const t = sstep(-0.55, 0.45, ny); return [[B.chest, 0.15 + 0.6 * t], [ua, 0.85 - 0.6 * t]]; },
    });
    // 다리 (엉덩이 → 발목)
    const lx = HIP[0];
    b.loft({
      rings: 70, seg: 32, mirror: m,
      point: (u, t) => { const y = lerp(0.99, 0.03, u); const r = legRadius(y, t); return [lx + Math.cos(t) * r, y, Math.sin(t) * r]; },
      weights: (u) => {
        const y = lerp(0.99, 0.03, u);
        if (y > 0.86) { const t = sstep(0.86, 0.99, y); return [[B.hips, t * 0.6], [th, 1 - t * 0.6]]; }
        return blendY(y, th, sh, 0.43, 0.51);
      },
    });
    // 발
    b.loft({
      rings: 28, seg: 24, mirror: m, capStart: true, capEnd: true,
      point: (u, t) => {
        const z = lerp(-0.065, 0.208, u);
        const [w, top, bot] = FOOT(z);
        const mid = (top + bot) / 2;
        const h = (top - bot) / 2;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const k = superR(1, 1, t, 2.6);
        let x = c * k * w;
        let y = mid + s * k * h;
        if (y < bot + 0.004) y = bot + 0.004 * (1 + s);
        x += 0.006 * gauss(z, 0.16, 0.05) * (c > 0 ? 1 : -0.4); // 발 볼은 바깥쪽으로
        return [lx + x, 0.03 + y, z];
      },
      weights: () => [[ft, 1]],
    });
  }
  // 몸통
  b.loft({
    rings: 90, seg: 48,
    point: (u, t) => {
      const y = lerp(1.55, 0.93, u);
      const r = torsoRadius(y, t);
      const zc = TORSO(y)[2];
      return [Math.cos(t) * r, y, zc + Math.sin(t) * r];
    },
    capEnd: true,
    weights: (u) => torsoWeights(lerp(1.55, 0.93, u)),
  });
  // 목
  b.loft({
    rings: 20, seg: 32,
    point: (u, t) => {
      const y = lerp(1.67, 1.5, u);
      const r = ellR(lerp(0.054, 0.064, u), lerp(0.052, 0.062, u), t) + 0.006 * gaussA(t, FRONT - 0.7, 0.3) * gauss(y, 1.56, 0.04) + 0.006 * gaussA(t, FRONT + 0.7, 0.3) * gauss(y, 1.56, 0.04);
      return [Math.cos(t) * r, y, 0.004 + Math.sin(t) * r];
    },
    weights: (u) => {
      const y = lerp(1.67, 1.5, u);
      if (y > 1.6) return blendY(y, B.head, B.neck, 1.62, 1.67);
      return blendY(y, B.neck, B.chest, 1.51, 1.56);
    },
  });
  // 머리 (얼굴 없는 마네킹: 이마, 눈두덩, 코, 광대, 턱, 귀 윤곽만)
  b.blob({
    center: [0, 1.705, 0.012], scale: [0.086, 0.114, 0.099], rings: 36, seg: 44,
    displace: (n) => {
      const [x, y, z] = n;
      const fz = Math.max(0, z);
      let d = 0;
      d += 0.008 * gauss(y, 0.22, 0.09) * fz ** 3; // 이마/눈썹뼈
      d -= 0.006 * gauss(y, 0.07, 0.08) * gauss(Math.abs(x), 0.33, 0.13) * fz ** 2; // 눈두덩
      d += 0.014 * gauss(x, 0, 0.1) * gauss(y, -0.06, 0.17) * fz ** 5; // 코
      d += 0.006 * gauss(Math.abs(x), 0.55, 0.15) * gauss(y, -0.05, 0.12) * fz; // 광대
      d += 0.012 * gauss(y, -0.82, 0.18) * fz ** 2; // 턱 끝
      d -= 0.03 * sstep(-0.2, -0.95, y) * (Math.abs(x) ** 1.5) * (0.4 + 0.6 * fz); // 아래턱이 좁아짐
      d += 0.013 * gauss(Math.abs(x), 0.97, 0.07) * gauss(y, 0.02, 0.18) * gauss(z, -0.08, 0.25); // 귀
      d += 0.008 * gauss(y, 0.3, 0.4) * Math.max(0, -z); // 뒤통수
      return d;
    },
    weights: () => [[B.head, 1]],
  });
  return b.geometry();
}

function buildRed() {
  const b = new Builder();
  // 트렁크: 허리(타원) → 아래로 갈수록 두 다리 구멍으로 갈라지는 하나의 천
  const TR = table([[0.6, 0.232, 0.152], [0.86, 0.232, 0.152], [0.9, 0.226, 0.15], [0.95, 0.205, 0.142], [1.0, 0.176, 0.128], [1.035, 0.166, 0.12]]);
  const shortsPoint = (u, t) => {
    const y = lerp(1.035, 0.6, u);
    const [W, D] = TR(y);
    let r = superR(W, D, t, 2.4);
    r += 0.018 * gauss(y, 0.92, 0.06) * (gaussA(t, BACK - 0.55, 0.5) + gaussA(t, BACK + 0.55, 0.5)); // 엉덩이
    const top = [Math.cos(t) * r, Math.sin(t) * r - 0.006];
    // 다리 구멍 (왼쪽: cos>0, 오른쪽: cos<0) — 반 바퀴를 한 바퀴로 펼쳐 두 개의 원을 만듦
    const c = Math.cos(t);
    const left = c >= 0;
    let phi = left ? 2 * Math.atan2(Math.sin(t), c) : 2 * Math.atan2(Math.sin(t), -c);
    const flare = lerp(0.124, 0.136, sstep(0.86, 0.6, y));
    const cx = 0.1;
    const lx = cx - Math.cos(phi) * flare * -1;
    let leg = [lx, Math.sin(phi) * flare * 1.12 - 0.004];
    if (!left) leg = [-leg[0], leg[1]];
    const k = sstep(0.95, 0.82, y);
    let x = lerp(top[0], leg[0], k);
    let z = lerp(top[1], leg[1], k);
    const wr = 0.003 * Math.sin(t * 9 + y * 25) + 0.0025 * Math.sin(t * 15 - y * 40) * k; // 주름
    x += Math.cos(t) * wr;
    z += Math.sin(t) * wr;
    return [x, y, z];
  };
  b.loft({
    rings: 60, seg: 72, point: shortsPoint,
    weights: (u, t) => {
      const y = lerp(1.035, 0.6, u);
      const k = sstep(0.95, 0.82, y);
      const wl = k * (0.3 + 0.62 * sstep(0.86, 0.64, y));
      const c = Math.cos(t);
      const side = sstep(-0.25, 0.25, c); // 1이면 왼쪽 다리
      const ts = sstep(0.98, 1.04, y);
      return [[B.spine, 0.35 * ts], [B.hips, (1 - wl) * (1 - 0.35 * ts)], [B.thL, wl * side], [B.thR, wl * (1 - side)]];
    },
  });
  // 손 랩 (손목 커프 + 주먹)
  for (const side of ['L', 'R']) {
    const m = side === 'R';
    const fa = m ? B.faR : B.faL;
    const hd = m ? B.handR : B.handL;
    b.loft({
      rings: 16, seg: 28, mirror: m,
      point: (u, t) => {
        const y = lerp(0.99, 0.875, u);
        const r = armRadius(Math.max(y, 0.89), t) + 0.006 + 0.0008 * Math.sin(y * 260);
        return [SHOULDER[0] + Math.cos(t) * r, y, Math.sin(t) * r];
      },
      weights: (u) => { const y = lerp(0.99, 0.875, u); return blendY(y, fa, hd, 0.875, 0.9); },
    });
    b.blob({
      center: [SHOULDER[0], 0.835, 0.006], scale: [0.031, 0.06, 0.049], mirror: m, rings: 18, seg: 24,
      displace: (n) => 0.006 * gauss(n[1], -0.55, 0.3) * Math.max(0, n[2]) + 0.009 * gauss(n[0], -0.8, 0.3) * gauss(n[1], 0.15, 0.4) * gauss(n[2], 0.5, 0.5),
      weights: () => [[hd, 1]],
    });
  }
  return b.geometry();
}

function buildBand() {
  const b = new Builder();
  b.loft({
    rings: 14, seg: 48,
    point: (u, t) => {
      const y = lerp(1.07, 0.995, u);
      const W = lerp(0.158, 0.17, u) + 0.006;
      const D = lerp(0.112, 0.122, u) + 0.006;
      const r = superR(W, D, t, 2.4) + 0.0007 * Math.sin(y * 420);
      return [Math.cos(t) * r, y, -0.002 + Math.sin(t) * r];
    },
    weights: () => [[B.spine, 0.45], [B.hips, 0.55]],
  });
  return b.geometry();
}

function makeMaterials() {
  return {
    skin: new THREE.MeshPhysicalMaterial({
      color: 0x8d9299, roughness: 0.5, metalness: 0.04,
      clearcoat: 0.2, clearcoatRoughness: 0.45, sheen: 0.3, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.55,
    }),
    red: new THREE.MeshPhysicalMaterial({
      color: 0xc0101a, roughness: 0.3, metalness: 0.05, clearcoat: 0.45, clearcoatRoughness: 0.25,
      sheen: 0.45, sheenColor: new THREE.Color(0xff4a4a), sheenRoughness: 0.4, side: THREE.DoubleSide,
    }),
    band: new THREE.MeshPhysicalMaterial({
      color: 0xc8202a, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(0xff7070),
    }),
  };
}

// ---------- IK ----------
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
function solveIK(a, target, l1, l2, pole, outMid, outEnd, outBend) {
  _d.subVectors(target, a);
  let dist = _d.length();
  _n.copy(_d).divideScalar(dist || 1);
  dist = THREE.MathUtils.clamp(dist, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  outBend.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (outBend.lengthSq() < 1e-8) outBend.set(0, 0, 1);
  outBend.normalize();
  outMid.copy(a).addScaledVector(_n, l1 * cosA).addScaledVector(outBend, l1 * sinA);
  outEnd.copy(a).addScaledVector(_n, dist);
}

function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.rotation.order = 'YXZ';
  parent.add(o);
  return o;
}
function setRot(o, r) {
  o.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG);
}

// 공유 지오메트리 (한 번만 생성)
let GEO = null;
function geometries() {
  if (!GEO) GEO = { skin: buildSkin(), red: buildRed(), band: buildBand() };
  return GEO;
}

export class Mannequin {
  constructor() {
    this.group = new THREE.Group();
    // 몸통 회전을 계산하는 보이지 않는 노드
    this.root = node(this.group, 0, ROOT_Y, 0);
    this.pelvis = node(this.root, 0, 0, 0);
    this.spine = node(this.pelvis, 0, 0.12, 0);
    this.chest = node(this.spine, 0, 0.22, 0);
    this.neck = node(this.chest, 0, 0.2, 0);
    this.head = node(this.neck, 0, 0.1, 0);

    // 뼈 (평평한 구조: 각 뼈의 행렬을 직접 지정)
    const bind = [
      [0, ROOT_Y, 0], [0, ROOT_Y + 0.12, 0], [0, ROOT_Y + 0.34, 0], [0, ROOT_Y + 0.54, 0], [0, ROOT_Y + 0.64, 0],
      [0.2, 1.46, 0], [0.2, 1.16, 0], [0.2, 0.89, 0], [-0.2, 1.46, 0], [-0.2, 1.16, 0], [-0.2, 0.89, 0],
      [0.095, 0.9, 0], [0.095, 0.46, 0], [0.095, 0.03, 0], [-0.095, 0.9, 0], [-0.095, 0.46, 0], [-0.095, 0.03, 0],
    ];
    this.bones = bind.map((p) => {
      const bone = new THREE.Bone();
      bone.matrixAutoUpdate = false;
      bone.matrix.makeTranslation(p[0], p[1], p[2]);
      this.group.add(bone);
      return bone;
    });
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    this.mats = makeMaterials();
    const g = geometries();
    this.meshes = [
      new THREE.SkinnedMesh(g.skin, this.mats.skin),
      new THREE.SkinnedMesh(g.red, this.mats.red),
      new THREE.SkinnedMesh(g.band, this.mats.band),
    ];
    for (const m of this.meshes) {
      m.bind(this.skeleton, new THREE.Matrix4());
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }

    this.pts = {
      head: new THREE.Vector3(), headTop: new THREE.Vector3(), chest: new THREE.Vector3(),
      pelvis: new THREE.Vector3(), handL: new THREE.Vector3(), handR: new THREE.Vector3(),
      footL: new THREE.Vector3(), footR: new THREE.Vector3(), kneeL: new THREE.Vector3(),
      kneeR: new THREE.Vector3(), shoulderL: new THREE.Vector3(), shoulderR: new THREE.Vector3(),
      toeL: new THREE.Vector3(), toeR: new THREE.Vector3(),
    };
    const V = () => new THREE.Vector3();
    this._v = { sh: V(), el: V(), wr: V(), tgt: V(), pole: V(), bend: V(), hip: V(), kn: V(), an: V(), x: V(), y: V(), z: V() };
    this._m = new THREE.Matrix4();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.yawQ = new THREE.Quaternion();
  }

  // 위쪽(관절 → 몸 쪽)을 y축으로, 굽힘 방향을 z축으로 하는 뼈 행렬
  limb(bone, pos, yDir, zHint) {
    const { x, y, z } = this._v;
    y.copy(yDir).normalize();
    z.copy(zHint).addScaledVector(y, -zHint.dot(y)).normalize();
    x.crossVectors(y, z);
    this.bones[bone].matrix.makeBasis(x, y, z).setPosition(pos);
    return x.clone();
  }
  hinge(bone, pos, xAxis, yDir) {
    const { y, z } = this._v;
    y.copy(yDir).normalize();
    const x = xAxis.clone().addScaledVector(y, -xAxis.dot(y)).normalize();
    z.crossVectors(x, y);
    this.bones[bone].matrix.makeBasis(x, y, z).setPosition(pos);
  }

  apply(pose) {
    const v = this._v;
    this.root.position.fromArray(pose.root);
    this.root.rotation.y = pose.yaw * DEG;
    this.yawQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw * DEG);
    setRot(this.pelvis, pose.pelvis);
    setRot(this.spine, pose.spine);
    setRot(this.chest, pose.chest);
    setRot(this.neck, pose.neck);
    setRot(this.head, pose.head);
    this.root.updateMatrixWorld(true);
    // 몸통 뼈 = 노드 행렬
    [this.pelvis, this.spine, this.chest, this.neck, this.head].forEach((n, i) => this.bones[i].matrix.copy(n.matrixWorld));

    this.head.localToWorld(this.pts.head.set(0, 0.105, 0.01));
    this.head.localToWorld(this.pts.headTop.set(0, 0.22, 0.01));
    this.chest.localToWorld(this.pts.chest.set(0, 0.08, 0));
    this.pelvis.localToWorld(this.pts.pelvis.set(0, 0, 0));

    for (const s of ['L', 'R']) {
      const sign = s === 'L' ? 1 : -1;
      const ua = s === 'L' ? B.uaL : B.uaR;
      // 팔
      this.chest.localToWorld(v.sh.set(SHOULDER[0] * sign, SHOULDER[1], SHOULDER[2]));
      this.pts['shoulder' + s].copy(v.sh);
      const h = pose['hand' + s];
      this.resolveHand(h, v.sh, v.tgt);
      this.resolvePole(h, sign, v.pole);
      solveIK(v.sh, v.tgt, LEN.upperArm, LEN.forearm, v.pole, v.el, v.wr, v.bend);
      const armX = this.limb(ua, v.sh, v.sh.clone().sub(v.el), v.bend.clone().negate());
      this.hinge(ua + 1, v.el, armX, v.el.clone().sub(v.wr));
      this.hinge(ua + 2, v.wr, armX, v.el.clone().sub(v.wr));
      const dir = v.wr.clone().sub(v.el).normalize();
      this.pts['hand' + s].copy(v.wr).addScaledVector(dir, 0.05);

      // 다리
      const th = s === 'L' ? B.thL : B.thR;
      this.pelvis.localToWorld(v.hip.set(HIP[0] * sign, HIP[1], HIP[2]));
      v.tgt.fromArray(pose['foot' + s]);
      v.pole.fromArray(pose['kneePole' + s]).applyQuaternion(this.yawQ);
      solveIK(v.hip, v.tgt, LEN.thigh, LEN.shin, v.pole, v.kn, v.an, v.bend);
      const legX = this.limb(th, v.hip, v.hip.clone().sub(v.kn), v.bend);
      this.hinge(th + 1, v.kn, legX, v.kn.clone().sub(v.an));
      this._e.set(pose['footPitch' + s] * DEG, (pose.yaw + pose['footYaw' + s]) * DEG, 0);
      this.bones[th + 2].matrix.makeRotationFromEuler(this._e).setPosition(v.an);
      this.pts['knee' + s].copy(v.kn);
      this.pts['foot' + s].set(v.an.x, 0, v.an.z);
      this.pts['toe' + s].set(0, -0.08, 0.2).applyEuler(this._e).add(v.an);
      this.pts['toe' + s].y = 0;
    }
    this.group.updateMatrixWorld(true);
  }

  resolveHand(h, shoulder, out) {
    const p = h.p;
    if (h.space === 'chest') return this.chest.localToWorld(out.set(p[0], p[1], p[2]));
    if (h.space === 'hang') return out.set(p[0], p[1], p[2]).applyQuaternion(this.yawQ).add(shoulder);
    return out.set(p[0], p[1], p[2]);
  }

  resolvePole(h, sign, out) {
    const p = h.pole || [0.3 * sign, -0.2, -1];
    out.set(p[0], p[1], p[2]);
    if (h.space === 'chest') return out.transformDirection(this.chest.matrixWorld);
    return out.applyQuaternion(this.yawQ).normalize();
  }

  dispose() {
    Object.values(this.mats).forEach((m) => m.dispose());
    this.skeleton.dispose();
  }
}
