// 마네킹: 근육을 하나씩 조각한 모델(models/mannequin.glb)을 뼈대에 연결해 움직임
// - 모델 원본과 만드는 과정은 tools/sculpt/ 에 있음
// - 기준: 미터, +Z를 바라봄, 왼쪽 = +X
// - 팔다리는 2관절 IK, 관절마다 절반만 도는 보조뼈를 넣어 굽혀도 찌그러지지 않게 함
import * as THREE from 'three';
import { MUSCLE_IDS } from './muscles.js';

const DEG = Math.PI / 180;
export const LEN = { upperArm: 0.3, forearm: 0.27, thigh: 0.44, shin: 0.43 };
export const SHOULDER = [0.2, 0.15, 0]; // 가슴 노드 기준
export const HIP = [0.095, -0.07, 0]; // 골반 노드 기준
const CLAV = [0.02, 0.18, 0.03]; // 쇄골이 도는 중심 (가슴 노드 기준)
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const MODEL_URL = new URL('../../models/mannequin.glb', import.meta.url);
const MUSCLE_URL = new URL('../../models/muscles.bin', import.meta.url); // 정점마다 어느 근육인지 (tools/sculpt/muscles.py)
const SLIM_URL = new URL('../../models/slim.bin', import.meta.url); // 마른 몸과의 차이 (tools/sculpt/slim.py)

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- 모델 파일 읽기 (이 앱의 GLB만 읽는 작은 로더) ----------
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };
function parseGLB(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB 형식이 아니에요');
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bin = 28 + jl;
  const read = (i) => {
    const a = json.accessors[i];
    const bv = json.bufferViews[a.bufferView];
    const T = TYPES[a.componentType];
    const n = SIZE[a.type];
    const stride = bv.byteStride ? bv.byteStride / T.BYTES_PER_ELEMENT : n;
    return { array: new T(buf, bin + bv.byteOffset, a.count * stride), n, stride, norm: !!a.normalized };
  };
  const attr = (i) => {
    const r = read(i);
    if (r.stride === r.n) return new THREE.BufferAttribute(r.array, r.n, r.norm);
    return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(r.array, r.stride), r.n, 0, r.norm);
  };
  const skin = json.skins[0];
  const ibm = read(skin.inverseBindMatrices).array;
  const joints = skin.joints.map((j, k) => ({
    name: json.nodes[j].name,
    bind: new THREE.Matrix4().fromArray(json.nodes[j].matrix),
    inverse: new THREE.Matrix4().fromArray(ibm, k * 16),
  }));
  const meshes = json.meshes.map((m) => {
    const p = m.primitives[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(p.attributes.POSITION));
    g.setAttribute('normal', attr(p.attributes.NORMAL));
    g.setAttribute('color', attr(p.attributes.COLOR_0));
    g.setAttribute('skinIndex', attr(p.attributes.JOINTS_0));
    g.setAttribute('skinWeight', attr(p.attributes.WEIGHTS_0));
    g.setIndex(new THREE.BufferAttribute(read(p.indices).array, 1));
    const fix = m.extras?.fix;
    if (fix) { // 팔 방향별 살 모양 보정 (바뀌는 정점만 저장돼 있음)
      const at = read(fix.index).array;
      const spread = (i) => {
        const r = read(i);
        const out = new r.array.constructor(g.attributes.position.count * 3);
        at.forEach((v, j) => { for (let c = 0; c < 3; c++) out[v * 3 + c] = r.array[j * r.stride + c]; });
        return new THREE.BufferAttribute(out, 3, true);
      };
      g.morphTargetsRelative = true;
      g.morphAttributes.position = fix.position.map(spread);
      g.morphAttributes.normal = fix.normal.map(spread);
    }
    return { name: m.name, geometry: g, fix };
  });
  return { joints, meshes };
}
let modelPromise = null;
export function loadModel() {
  if (!modelPromise) {
    modelPromise = fetch(MODEL_URL)
      .then((r) => { if (!r.ok) throw new Error(`모델 파일 오류 (${r.status})`); return r.arrayBuffer(); })
      .then(parseGLB)
      .catch((e) => { modelPromise = null; throw e; });
  }
  return modelPromise;
}

// 근육 지도. 못 받아도 시연은 색 없이 그대로 나옴
let musclePromise = null;
function loadMuscles() {
  if (!musclePromise) {
    musclePromise = fetch(MUSCLE_URL)
      .then((r) => { if (!r.ok) throw new Error(`근육 지도 오류 (${r.status})`); return r.arrayBuffer(); })
      .then((b) => new Uint8Array(b))
      .catch((e) => { musclePromise = null; console.warn(e); return null; });
  }
  return musclePromise;
}
// 마른 몸 모양을 덧붙인 지오메트리. 시연에서 쓰는 원본은 건드리지 않음
let slimPromise = null;
function loadSlim() {
  slimPromise ||= fetch(SLIM_URL)
    .then((r) => { if (!r.ok) throw new Error(`몸 모양 파일 오류 (${r.status})`); return r.arrayBuffer(); })
    .catch((e) => { slimPromise = null; console.warn(e); return null; });
  return slimPromise;
}
function withSlim(meshes, buf) {
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  let from = 0;
  return meshes.map((m) => {
    const n = m.geometry.attributes.position.count;
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, a);
    g.setIndex(m.geometry.index);
    g.morphTargetsRelative = true;
    const add = (key, arr) => { g.morphAttributes[key] = [...(m.geometry.morphAttributes[key] || []), new THREE.BufferAttribute(arr, 3, true)]; };
    add('position', new Int16Array(buf, from * 6, n * 3));
    add('normal', new Int8Array(buf, total * 6 + from * 3, n * 3));
    from += n;
    return { ...m, geometry: g };
  });
}
// 근육 번호 → 색 진하기(0~1). 경계가 톱니처럼 보이지 않게 이웃 정점과 섞음
function targetLevels(ids, index, level) {
  const n = ids.length;
  let a = Float32Array.from(ids, (i) => level[i]);
  if (a.some((x) => x > 0)) {
    const cnt = new Float32Array(n);
    for (let i = 0; i < index.length; i++) cnt[index[i]] += 2;
    for (let pass = 0; pass < 3; pass++) {
      const b = new Float32Array(n);
      for (let i = 0; i < index.length; i += 3) {
        const [p, q, r] = [index[i], index[i + 1], index[i + 2]];
        b[p] += a[q] + a[r]; b[q] += a[p] + a[r]; b[r] += a[p] + a[q];
      }
      for (let i = 0; i < n; i++) b[i] = cnt[i] ? a[i] * 0.4 + (b[i] / cnt[i]) * 0.6 : a[i];
      a = b;
    }
  }
  return Uint8Array.from(a, (x) => Math.round(x * 255));
}
const TARGET_GREEN = { value: new THREE.Color(0x12c94a) };
// 타겟 근육을 초록으로 칠함 (근육 결과 그림자는 그대로 보임)
// pick: 손으로 고른 근육을 밝게 깜빡임 (근육 지도에서만 씀)
function paintTargets(mat, cloth = false) {
  mat.userData.pick = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGreen = TARGET_GREEN;
    sh.uniforms.uPick = mat.userData.pick;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTarget;\nattribute float aPick;\nvarying float vTarget;\nvarying float vPick;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTarget = aTarget;\nvPick = aPick;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTarget;\nvarying float vPick;\nuniform float uPick;\nuniform vec3 uGreen;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${cloth ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uGreen * vColor.rgb * mix(0.22, 0.72, vTarget), smoothstep(0.08, 0.34, vTarget));' // 빨강과 섞이면 누래지므로 진하기는 밝기로 표현
    : 'diffuseColor.rgb = mix(diffuseColor.rgb, uGreen * vColor.rgb, vTarget);'}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGreen * vColor.rgb * vTarget * ${cloth ? '0.05' : '0.16'} + vec3(0.75, 1.0, 0.8) * vPick * uPick;`);
  };
  return mat;
}

function makeMaterials(plain) {
  return {
    body: paintTargets(new THREE.MeshPhysicalMaterial({
      color: 0x9293a0, roughness: 0.4, metalness: 0, vertexColors: true,
      clearcoat: 0.42, clearcoatRoughness: 0.34,
    })),
    shorts: plain ? paintTargets(new THREE.MeshPhysicalMaterial({
      color: 0x62636d, roughness: 0.5, metalness: 0, vertexColors: true, clearcoat: 0.2, clearcoatRoughness: 0.4,
    })) : paintTargets(new THREE.MeshPhysicalMaterial({
      color: 0xb80a14, roughness: 0.32, metalness: 0, vertexColors: true,
      clearcoat: 0.5, clearcoatRoughness: 0.24, sheen: 0.2, sheenColor: new THREE.Color(0xff4a4a), sheenRoughness: 0.5,
    }), true),
  };
}

// ---------- IK ----------
const _d = V();
const _n = V();
function solveIK(a, target, l1, l2, pole, outMid, outEnd, outBend) {
  _d.subVectors(target, a);
  let dist = _d.length();
  _n.copy(_d).divideScalar(dist || 1);
  dist = clamp(dist, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  outBend.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (outBend.lengthSq() < 1e-8) outBend.set(0, 0, 1);
  outBend.normalize();
  outMid.copy(a).addScaledVector(_n, l1 * cosA).addScaledVector(outBend, l1 * sinA);
  outEnd.copy(a).addScaledVector(_n, dist);
}

// y축 = 부모 쪽, z축 = 앞(굽는 쪽) 인 회전
const _x = V();
const _y = V();
const _z = V();
const _bm = new THREE.Matrix4();
function frameQ(yDir, zHint, out) {
  _y.copy(yDir).normalize();
  _z.copy(zHint).addScaledVector(_y, -zHint.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_bm.makeBasis(_x, _y, _z));
}

function node(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.rotation.order = 'YXZ';
  parent.add(o);
  return o;
}
const setRot = (o, r) => o.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG);
const ONE = V(1, 1, 1);

// 손 모양 (각도: 손가락 뿌리, 가운데, 끝 마디 / 엄지: 벌림, 뿌리, 가운데, 끝)
const HANDS = {
  relax: { f: [16, 24, 12], step: 5, thumb: [10, 6, 8, 10] },
  // 바를 감싸는 각도: 손가락마다 바 표면에 닿도록 계산한 값 (검지, 중지, 약지, 새끼)
  bar: {
    f: [[55, 72, 34], [66, 75, 43], [55, 73, 40], [30, 57, 33]],
    thumbBase: [16.3, 38.5, -9.1], thumbAxis: [0.077, -0.394, -0.657], thumb: [0, 37.7], // 손 좌표 (손끝, 엄지쪽, 손등)
  },
  plate: { f: [38, 46, 24], step: 1, thumb: [6, 0, 12, 14] },
  flat: { f: [10, 16, 10], step: 1, thumb: [4, 0, 8, 10] },
  fist: { f: [58, 78, 44], step: 1, thumb: [8, 30, 22, 26] }, // 가볍게 쥔 주먹
  floor: { f: [2, 3, 2], step: 0, thumb: [22, 0, 2, 2] },
  diamond: { f: [2, 3, 2], step: 0, thumb: [44, 0, 2, 2] }, // 두 손을 모아 짚을 때: 엄지를 더 벌림
  pinch: { f: [4, 6, 4], step: 0, thumb: [0, 0, 0, 0] },
};

export class Mannequin {
  // slim: 마른 몸 ↔ 지금 모델 사이를 섞을 수 있게 모양 파일을 더 받음 (몸 성장 화면)
  // plain: 반바지도 회색으로 해서 초록 진하기를 몸과 똑같이 읽을 수 있게 함 (근육 지도)
  constructor({ slim = false, plain = false } = {}) {
    this.group = new THREE.Group();
    this.root = node(this.group, 0, 1.016, 0);
    this.pelvis = node(this.root, 0, 0, 0);
    this.spine = node(this.pelvis, 0, 0.12, 0);
    this.chest = node(this.spine, 0, 0.22, 0);
    this.neck = node(this.chest, 0, 0.2, 0);
    this.head = node(this.neck, 0, 0.1, 0);
    this.mats = makeMaterials(plain);
    this.meshes = [];
    this.M = null; // 뼈 이름 → 행렬 (모델을 읽은 뒤 채움)
    this.grip = null;
    this.pose = null;
    this.yawQ = new THREE.Quaternion();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');

    const names = ['head', 'headTop', 'chest', 'pelvis'];
    for (const s of ['L', 'R']) names.push(`toeTip${s}`, `hand${s}`, `elbow${s}`, `foot${s}`, `knee${s}`, `ankle${s}`, `shoulder${s}`, `toe${s}`);
    this.pts = Object.fromEntries(names.map((n) => [n, V()]));

    // 바인드 자세(모델을 만든 자세)의 방향
    const a = 50 * DEG;
    const l = 5.5 * DEG;
    const Q = () => new THREE.Quaternion();
    this.arm = {};
    this.leg = {};
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1;
      const d = V(Math.cos(a) * k, -Math.sin(a), 0);
      const o = V(Math.sin(a) * k, Math.cos(a), 0);
      this.arm[s] = {
        k, d, o, bindQ: frameQ(d.clone().negate(), V(0, 0, 1), Q()),
        sh0: V(), sh: V(), el: V(), wr: V(), tgt: V(), pole: V(), bend: V(), grip: V(), goal: V(), fd: V(), f: V(), hd: V(), palm: V(),
        clav: Q(), clavW: Q(), swing: Q(), ua: Q(), fa: Q(), hand: Q(), q: Q(),
      };
      const ld = V(Math.sin(l) * k, -Math.cos(l), 0);
      this.leg[s] = { k, bindQ: frameQ(ld.clone().negate(), V(0, 0, 1), Q()), hip: V(), kn: V(), an: V(), tgt: V(), pole: V(), bend: V(), th: Q(), sh: Q(), ft: Q(), q: Q() };
    }
    this.ready = Promise.all([loadModel(), loadMuscles(), slim ? loadSlim() : null]).then(([m, ids, buf]) => {
      this.muscleIds = ids;
      this.hasSlim = !!buf;
      this.attach(buf ? { ...m, meshes: withSlim(m.meshes, buf) } : m);
    });
  }

  // 0 = 원래 모델, 1 = 마른 몸
  setSlim(v) {
    this.slim = v;
    if (this.hasSlim) this.meshes.forEach((m) => { m.morphTargetInfluences[m.morphTargetInfluences.length - 1] = v; });
  }

  // 타겟 근육: { main: [...], sub: [...] }
  setTargets(t) {
    this.targets = t || null;
    this.setLevels(Object.fromEntries([...(t?.sub || []).map((m) => [m, 0.42]), ...(t?.main || []).map((m) => [m, 1])]));
  }

  // 근육마다 초록색 진하기(0~1)
  setLevels(levels, attr = 'aTarget') {
    let from = 0;
    const level = MUSCLE_IDS.map((id) => (id && levels[id]) || 0);
    for (const mesh of this.meshes) {
      const g = mesh.geometry;
      const n = g.attributes.position.count;
      const ids = this.muscleIds?.subarray(from, from + n);
      from += n;
      g.setAttribute(attr, new THREE.BufferAttribute(ids?.length === n ? targetLevels(ids, g.index.array, level) : new Uint8Array(n), 1, true));
    }
  }

  attach(model) {
    if (this.disposed) return;
    this.bones = model.joints.map((j) => {
      const b = new THREE.Bone();
      b.name = j.name;
      b.matrixAutoUpdate = false;
      b.matrix.copy(j.bind);
      this.group.add(b);
      return b;
    });
    this.M = Object.fromEntries(this.bones.map((b) => [b.name, b.matrix]));
    this.bind = Object.fromEntries(model.joints.map((j) => [j.name, j.bind]));
    this.handInv = { L: this.bind.handL.clone().invert(), R: this.bind.handR.clone().invert() };
    this.fingerSetup();
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones, model.joints.map((j) => j.inverse));
    for (const m of model.meshes) {
      const mesh = new THREE.SkinnedMesh(m.geometry, this.mats[m.name]);
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (m.fix) { this.fixMesh = mesh; this.fix = m.fix; }
      this.group.add(mesh);
      this.meshes.push(mesh);
    }
    this.setTargets(this.targets);
    if (this.slim != null) this.setSlim(this.slim);
    if (this.pose) this.apply(this.pose);
  }

  // 손가락 마디마다 굽히는 축 (바인드 자세 기준)
  fingerSetup() {
    this.fing = {};
    const pos = (n) => V().setFromMatrixPosition(this.bind[n]);
    for (const s of ['L', 'R']) {
      const { d, o, k } = this.arm[s];
      const f = V(0, 0, 1);
      const palm = o.clone().negate();
      const axis = d.clone().cross(palm).normalize();
      const list = FINGERS.map((n) => [0, 1, 2].map((i) => ({ name: `${n}${i}${s}`, p: pos(`${n}${i}${s}`), axis })));
      const tn = f.clone().multiplyScalar(0.75).addScaledVector(o, 0.65).normalize(); // 엄지 손톱 방향
      const tp = [0, 1, 2].map((i) => pos(`thumb${i}${s}`));
      const thumb = tp.map((p, i) => {
        const dir = i < 2 ? tp[i + 1].clone().sub(p).normalize() : p.clone().sub(tp[1]).normalize();
        return { name: `thumb${i}${s}`, p, axis: dir.cross(tn.clone().negate()).normalize() };
      });
      this.fing[s] = { list, thumb, twist: d.clone().multiplyScalar(k), d, o, k };
    }
  }

  // 손별 잡는 방법: grip 하나를 양손이 같이 쓰거나 { L, R } 로 따로 지정
  gripOf(s) {
    const g = this.grip;
    return g && ('L' in g || 'R' in g) ? g[s] || null : g;
  }

  apply(pose) {
    this.pose = pose;
    this.root.position.fromArray(pose.root);
    this.root.rotation.y = pose.yaw * DEG;
    this.yawQ.setFromAxisAngle(V(0, 1, 0), pose.yaw * DEG);
    for (const n of ['pelvis', 'spine', 'chest', 'neck', 'head']) setRot(this[n], pose[n]);
    this.root.updateMatrixWorld(true);
    this.pelvisQ = this.pelvis.getWorldQuaternion(this.pelvisQ || new THREE.Quaternion());
    this.chestQ = this.chest.getWorldQuaternion(this.chestQ || new THREE.Quaternion());

    this.head.localToWorld(this.pts.head.set(0, 0.105, 0.01));
    this.head.localToWorld(this.pts.headTop.set(0, 0.22, 0.01));
    this.chest.localToWorld(this.pts.chest.set(0, 0.08, 0));
    this.pelvis.localToWorld(this.pts.pelvis.set(0, 0, 0));

    this.solveArms(pose);
    this.solveLeg(pose, 'L');
    this.solveLeg(pose, 'R');
    if (this.M) this.writeBones();
    this.group.updateMatrixWorld(true);
  }

  // ---------- 팔 ----------
  solveArms(pose) {
    const A = this.arm;
    for (const s of ['L', 'R']) {
      const a = A[s];
      const g = this.gripOf(s);
      a.h = pose[`hand${s}`];
      a.shrug = pose.shrug || 0;
      this.chest.localToWorld(a.sh0.set(SHOULDER[0] * a.k, SHOULDER[1], SHOULDER[2]));
      const h = a.h;
      this.resolveHand(h, a.sh0, a.tgt);
      this.resolvePole(h, a.k, a.pole);
      solveIK(a.sh0, a.tgt, LEN.upperArm, LEN.forearm, a.pole, a.el, a.wr, a.bend);
      this.clavicle(a);
      // 손에 쥐는 물건의 중심 (손목에서 5cm 앞)
      solveIK(a.sh, a.tgt, LEN.upperArm, LEN.forearm, a.pole, a.el, a.wr, a.bend);
      a.fd.subVectors(a.wr, a.el).normalize();
      a.grip.copy(g ? a.tgt : a.wr).addScaledVector(a.fd, g?.exact || g?.thumb === 'rim' ? 0 : 0.05);
    }
    const plate = this.grip?.plate;
    if (plate) {
      // 원판은 손바닥이 테두리에 닿도록 벌림
      _x.subVectors(A.L.grip, A.R.grip);
      const mid = V().addVectors(A.L.grip, A.R.grip).multiplyScalar(0.5);
      _x.normalize();
      const nrm = this.grip.plateOf === 'head' ? V(...(this.grip.normal || [0, 0, 1])).transformDirection(this.head.matrixWorld) : V(0, 0, 1).applyQuaternion(this.chestQ);
      nrm.addScaledVector(_x, -nrm.dot(_x)).normalize();
      this.plateUp = V().crossVectors(nrm, _x).normalize();
      this.plateN = nrm;
      A.L.grip.copy(mid).addScaledVector(_x, plate);
      A.R.grip.copy(mid).addScaledVector(_x, -plate);
      this.plateMid = mid;
    }
    for (const s of ['L', 'R']) {
      const a = A[s];
      const g = this.gripOf(s);
      a.goal.copy(a.tgt);
      for (let i = 0; i < (g ? 5 : 1); i++) {
        solveIK(a.sh, a.goal, LEN.upperArm, LEN.forearm, a.pole, a.el, a.wr, a.bend);
        a.fd.subVectors(a.wr, a.el).normalize();
        if (!g) break;
        this.handFrame(a, g);
        if (g.at === 'wrist') break; // 손목 위치를 고정 (바닥 짚기, 손목만 움직이기)
        a.goal.copy(a.grip).addScaledVector(a.hd, -(g.along ?? 0.085)).addScaledVector(a.palm, -(g.palm ?? 0.0285));
      }
      // 팔이 안 닿는 거리면 물건이 손을 따라오게 함
      if (g && !plate) a.grip.copy(a.wr).addScaledVector(a.hd, g.along ?? 0.085).addScaledVector(a.palm, g.palm ?? 0.0285);
      // 위팔·아래팔 회전
      frameQ(_d.subVectors(a.sh, a.el), _n.copy(a.bend).negate(), a.ua);
      const armZ = V(0, 0, 1).applyQuaternion(a.ua);
      const armX = V(1, 0, 0).applyQuaternion(a.ua);
      const back = a.fd.clone().negate();
      const front = V().crossVectors(armX.addScaledVector(back, -armX.dot(back)).normalize(), back);
      if (front.lengthSq() < 1e-6) front.copy(armZ);
      frameQ(back, front, a.fa);
      if (!g) {
        a.hd.copy(a.fd);
        a.f.copy(front).applyAxisAngle(a.fd, a.k * 0.5); // 편하게 살짝 안쪽으로
        a.palm.crossVectors(a.hd, a.f).multiplyScalar(a.k);
        a.grip.copy(a.wr).addScaledVector(a.hd, 0.05);
      }
      frameQ(_d.copy(a.hd).negate(), a.f, a.hand);
      // 아래팔 비틀림 각도
      const fp = a.f.clone().addScaledVector(a.fd, -a.f.dot(a.fd)).normalize();
      const fr = V(0, 0, 1).applyQuaternion(a.fa);
      a.twist = Math.atan2(V().crossVectors(fr, fp).dot(a.fd), fr.dot(fp));
      this.pts[`shoulder${s}`].copy(a.sh);
      this.pts[`hand${s}`].copy(a.grip);
      this.pts[`elbow${s}`].copy(a.el);
    }
  }

  // 팔을 들면 쇄골·견갑골이 함께 올라감
  clavicle(a) {
    const u = _d.subVectors(a.el, a.sh0).normalize().applyQuaternion(_q.copy(this.chestQ).invert());
    const elev = Math.acos(clamp(-u.y, -1, 1)) / DEG;
    const up = (31 * sstep(40, 165, elev) + a.shrug) * DEG * a.k;
    const fwd = -14 * clamp(u.z, -0.6, 1) * sstep(20, 85, elev) * DEG * a.k;
    a.clav.setFromEuler(_euler.set(0, fwd, up, 'ZYX'));
    a.clavW.copy(this.chestQ).multiply(a.clav);
    const piv = V(CLAV[0] * a.k, CLAV[1], CLAV[2]);
    a.sh.set(SHOULDER[0] * a.k, SHOULDER[1], SHOULDER[2]).sub(piv).applyQuaternion(a.clav).add(piv);
    this.chest.localToWorld(a.sh);
  }

  // 물건을 쥔 손의 방향: 엄지 방향(f)은 물건 축, 손끝(hd)은 되도록 아래팔 방향
  handFrame(a, g) {
    if (g.thumb === 'rim') { // 손바닥은 늘 원판 중심을 향하고, 손끝은 테두리를 따라 아래팔 방향으로
      const p = a.palm.subVectors(this.plateMid, a.grip).normalize();
      a.hd.copy(a.fd).addScaledVector(p, -a.fd.dot(p)).normalize();
      const bend = Math.acos(clamp(a.hd.dot(a.fd), -1, 1));
      const lim = 62 * DEG; // 손목이 젖혀지는 한계
      if (bend > lim) a.hd.lerp(a.fd, 1 - lim / bend).normalize();
      p.addScaledVector(a.hd, -p.dot(a.hd)).normalize();
      a.f.crossVectors(a.palm, a.hd).multiplyScalar(a.k);
      return;
    }
    const h = a.h;
    if (h.hd) { // 손 방향을 직접 지정 (손끝 hd, 손바닥 palm)
      const dir = (v, out) => (g.space === 'chest' ? out.fromArray(v).applyQuaternion(this.chestQ) : out.fromArray(v).applyQuaternion(this.yawQ)).normalize();
      dir(h.hd, a.hd);
      dir(h.palm, a.palm);
      a.palm.addScaledVector(a.hd, -a.palm.dot(a.hd)).normalize();
      a.f.crossVectors(a.palm, a.hd).multiplyScalar(a.k);
      return;
    }
    if (g.thumb === 'flex') { // 엄지가 팔꿈치 굽는 쪽(망치 쥐듯), roll 은 바깥으로 돌린 각도
      a.f.copy(a.bend).negate().addScaledVector(a.fd, a.bend.dot(a.fd)).normalize().applyAxisAngle(a.fd, -(h.roll ?? g.roll ?? 0) * DEG * a.k);
    } else if (g.thumb === 'plateUp') a.f.copy(this.plateUp);
    else if (g.thumb === 'plateBack') a.f.copy(this.plateN).negate();
    else {
      const t = h.thumb || g.thumb;
      a.f.set(t[0] * a.k, t[1], t[2]).normalize().applyQuaternion(g.space === 'world' ? this.yawQ : this.chestQ);
    }
    const c = a.f.dot(a.fd);
    const lim = 0.55; // 손목이 꺾이는 한계
    if (Math.abs(c) > lim) {
      a.f.addScaledVector(a.fd, -c).normalize().multiplyScalar(Math.sqrt(1 - lim * lim)).addScaledVector(a.fd, Math.sign(c) * lim).normalize();
    }
    a.hd.copy(a.fd).addScaledVector(a.f, -a.fd.dot(a.f)).normalize();
    a.palm.crossVectors(a.hd, a.f).multiplyScalar(a.k); // 손바닥이 향하는 쪽
    const ext = (g.extend || 0) + (h.wrist || 0); // 손목 젖힘(+) / 굽힘(-)
    if (ext) a.hd.applyAxisAngle(a.f, ext * DEG * a.k);
    a.palm.crossVectors(a.hd, a.f).multiplyScalar(a.k);
  }

  // ---------- 다리 ----------
  solveLeg(pose, s) {
    const l = this.leg[s];
    this.pelvis.localToWorld(l.hip.set(HIP[0] * l.k, HIP[1], HIP[2]));
    l.tgt.fromArray(pose[`foot${s}`]);
    l.pole.fromArray(pose[`kneePole${s}`]).applyQuaternion(this.yawQ);
    solveIK(l.hip, l.tgt, LEN.thigh, LEN.shin, l.pole, l.kn, l.an, l.bend);
    frameQ(_d.subVectors(l.hip, l.kn), l.bend, l.th);
    const x = V(1, 0, 0).applyQuaternion(l.th);
    const back = V().subVectors(l.kn, l.an).normalize();
    frameQ(back, V().crossVectors(x.addScaledVector(back, -x.dot(back)).normalize(), back), l.sh);
    this._e.set(pose[`footPitch${s}`] * DEG, (pose.yaw + pose[`footYaw${s}`]) * DEG, (pose[`footRoll${s}`] || 0) * DEG); // 옆으로 눕는 자세만 footRoll 을 씀
    l.ft.setFromEuler(this._e);
    this.pts[`knee${s}`].copy(l.kn);
    this.pts[`ankle${s}`].copy(l.an);
    this.pts[`foot${s}`].set(l.an.x, 0, l.an.z);
    this.pts[`toeTip${s}`].set(0, -0.08, 0.2).applyQuaternion(l.ft).add(l.an);
    this.pts[`toe${s}`].set(0, -0.08, 0.2).applyQuaternion(l.ft).add(l.an).setY(0);
  }

  // ---------- 뼈 행렬 쓰기 ----------
  // 팔 방향(가슴 기준)에 맞춰 어깨·겨드랑이·광배의 살 모양 보정을 섞음
  shapeFix() {
    const { dirs, solve } = this.fix; // 기준 방향들, 가우스 보간 계수
    const n = dirs.length;
    const inf = this.fixMesh.morphTargetInfluences;
    ['L', 'R'].forEach((s, side) => {
      const a = this.arm[s];
      const u = _d.subVectors(a.el, a.sh).normalize().applyQuaternion(_q.copy(this.chestQ).invert());
      const phi = dirs.map((d) => Math.exp(-((Math.acos(clamp(d[0] * u.x * a.k + d[1] * u.y + d[2] * u.z, -1, 1)) / this.fix.width) ** 2)));
      const w = solve.map((row) => Math.max(0, row.reduce((t, c, j) => t + c * phi[j], 0)));
      const sum = w.reduce((t, x) => t + x, 0) || 1;
      const keys = this.fix.keys; // 보정이 있는 방향만 (나머지는 원래 모양 그대로)
      for (let i = 0, j = 0; i < n; i++) if (keys[i]) inf[side * this.fix.count + j++] = w[i] / sum;
    });
  }

  writeBones() {
    if (this.fix) this.shapeFix();
    const M = this.M;
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) M[n].copy((n === 'hips' ? this.pelvis : this[n]).matrixWorld);
    const put = (n, p, q) => M[n].compose(p, q, ONE);
    for (const s of ['L', 'R']) {
      const a = this.arm[s];
      put(`clav${s}`, this.chest.localToWorld(V(CLAV[0] * a.k, CLAV[1], CLAV[2])), a.clavW);
      // 비틀림 없이 방향만 따라가는 어깨 회전 → 중간 단계를 만듦
      const rest = _q.copy(a.clavW).multiply(a.bindQ);
      const d0 = a.d.clone().applyQuaternion(a.clavW);
      a.swing.setFromUnitVectors(d0, _d.subVectors(a.el, a.sh).normalize()).multiply(rest);
      const mid = new THREE.Quaternion().slerpQuaternions(a.swing, a.ua, 0.35);
      put(`uaS${s}`, a.sh, mid);
      put(`shH${s}`, a.sh, a.q.slerpQuaternions(rest, mid, 0.5));
      put(`ua${s}`, a.sh, a.ua);
      put(`elH${s}`, a.el, a.q.slerpQuaternions(a.ua, a.fa, 0.5));
      put(`faA${s}`, a.el, a.fa);
      const tw = (t) => a.q.setFromAxisAngle(a.fd, a.twist * t).multiply(a.fa);
      put(`faB${s}`, a.el, tw(0.5));
      put(`faC${s}`, a.el, tw(0.96));
      put(`hand${s}`, a.wr, a.hand);
      this.writeFingers(s);

      const l = this.leg[s];
      const lr = _q.copy(this.pelvisQ).multiply(l.bindQ);
      put(`hipH${s}`, l.hip, l.q.slerpQuaternions(lr, l.th, 0.5));
      put(`th${s}`, l.hip, l.th);
      put(`knH${s}`, l.kn, l.q.slerpQuaternions(l.th, l.sh, 0.5));
      put(`sh${s}`, l.kn, l.sh);
      put(`ft${s}`, l.an, l.ft);
    }
  }

  writeFingers(s) {
    const shape = HANDS[this.gripOf(s)?.hand || 'relax'];
    const { list, thumb, twist, d, o, k } = this.fing[s];
    const base = _m1.multiplyMatrices(this.M[`hand${s}`], this.handInv[s]);
    const chain = (joints, rots) => {
      const D = _m2.copy(base);
      joints.forEach((j, i) => {
        D.multiply(_m3.makeTranslation(j.p.x, j.p.y, j.p.z)).multiply(rots[i]);
        this.M[j.name].copy(D);
        D.multiply(_m3.makeTranslation(-j.p.x, -j.p.y, -j.p.z));
      });
    };
    const R = (ax, deg) => new THREE.Matrix4().makeRotationAxis(ax, deg * DEG);
    list.forEach((f, n) => chain(f, f.map((j, i) => R(j.axis, shape.step === undefined ? shape.f[n][i] : shape.f[i] + n * shape.step))));
    const t = shape.thumb;
    if (shape.thumbBase) {
      const rot = (v, deg) => { // 손 좌표의 회전축 → 바인드 자세의 축 (왼손은 거울상이라 부호가 반대)
        const ax = d.clone().multiplyScalar(v[0]).addScaledVector(o, v[2]);
        ax.z += v[1];
        return R(ax.normalize(), -k * deg);
      };
      chain(thumb, [rot(shape.thumbBase, Math.hypot(...shape.thumbBase)), rot(shape.thumbAxis, t[0]), rot(shape.thumbAxis, t[1])]);
      return;
    }
    chain(thumb, [R(twist, -t[0]).multiply(R(thumb[0].axis, t[1])), R(thumb[1].axis, t[2]), R(thumb[2].axis, t[3])]);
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
    this.disposed = true;
    Object.values(this.mats).forEach((m) => m.dispose());
    this.meshes.forEach((m) => m.geometry.dispose()); // GPU 메모리만 비움 (데이터는 다음 시연에서 재사용)
    this.skeleton?.dispose();
  }
}
const _q = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _m3 = new THREE.Matrix4();
