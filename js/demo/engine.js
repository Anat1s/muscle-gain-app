// 3D 마네킹 운동 시연 엔진
// - 몸통은 관절 계층(골반 > 허리 > 가슴 > 목 > 머리)으로 회전
// - 팔다리는 2관절 IK로 손/발 목표 위치를 따라감
// - 단계(step)마다 키프레임, 카메라, 표시(링/화살표/점선/라벨)를 바꿔 가며 반복 재생
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/three/addons/RoomEnvironment.js';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const RED = 0xe3262e;

// ---------- 공용 텍스처 / 지오메트리 ----------
let _glow = null;
function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,120,120,0.9)');
  grd.addColorStop(0.45, 'rgba(255,30,40,0.35)');
  grd.addColorStop(1, 'rgba(255,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  _glow = new THREE.CanvasTexture(c);
  _glow.colorSpace = THREE.SRGBColorSpace;
  return _glow;
}

let _fade = null;
function floorFadeTexture() {
  if (_fade) return _fade;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, '#fff');
  grd.addColorStop(0.45, '#bbb');
  grd.addColorStop(1, '#000');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  _fade = new THREE.CanvasTexture(c);
  return _fade;
}

const SPHERE = new THREE.SphereGeometry(1, 40, 28);

function smoothProfile(profile, n = 24) {
  const curve = new THREE.SplineCurve(profile.map(([t, r]) => new THREE.Vector2(r, t)));
  return curve.getPoints(n);
}
function latheGeo(profile) {
  return new THREE.LatheGeometry(smoothProfile(profile), 36);
}

// 팔다리 단면 프로필: [길이 비율 0..1, 반지름(m)]
const PROFILES = {
  upperArm: [[0, 0.058], [0.2, 0.063], [0.45, 0.06], [0.75, 0.049], [1, 0.042]],
  forearm: [[0, 0.043], [0.2, 0.05], [0.45, 0.045], [0.75, 0.036], [1, 0.03]],
  thigh: [[0, 0.094], [0.25, 0.092], [0.6, 0.075], [0.85, 0.06], [1, 0.054]],
  shin: [[0, 0.05], [0.2, 0.058], [0.4, 0.055], [0.7, 0.04], [1, 0.034]],
  fist: [[0, 0.03], [0.35, 0.043], [0.75, 0.042], [1, 0.022]],
  sleeve: [[0, 0.112], [0.25, 0.116], [0.44, 0.113], [0.5, 0.104], [0.52, 0.096]],
  torso: [[0, 0.128], [0.25, 0.142], [0.55, 0.168], [0.8, 0.172], [0.95, 0.14], [1, 0.09]],
  abdomen: [[0, 0.14], [0.35, 0.128], [0.7, 0.124], [1, 0.13]],
  trunks: [[0, 0.152], [0.3, 0.168], [0.7, 0.18], [1, 0.176]],
};

const LEN = { upperArm: 0.3, forearm: 0.27, thigh: 0.44, shin: 0.43 };
const SHOULDER = [0.2, 0.15, 0]; // 가슴 노드 기준
const HIP = [0.095, -0.07, 0]; // 골반 노드 기준

// 기본 자세
export const BASE_POSE = {
  root: [0, 0.97, 0],
  yaw: 0,
  pelvis: [0, 0, 0],
  spine: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [0, 0, 0],
  head: [0, 0, 0],
  footL: [0.13, 0.08, 0],
  footR: [-0.13, 0.08, 0],
  footYawL: 12,
  footYawR: -12,
  footPitchL: 0,
  footPitchR: 0,
  kneePoleL: [0.25, 0, 1],
  kneePoleR: [-0.25, 0, 1],
  handL: { space: 'hang', p: [0.03, -0.55, 0.03], pole: [0.3, -0.2, -1] },
  handR: { space: 'hang', p: [-0.03, -0.55, 0.03], pole: [-0.3, -0.2, -1] },
};

function makeMaterials() {
  return {
    skin: new THREE.MeshPhysicalMaterial({
      color: 0x9fa4ab, metalness: 0.42, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22,
    }),
    red: new THREE.MeshPhysicalMaterial({
      color: 0xa80c14, metalness: 0.1, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15,
      sheen: 0.35, sheenColor: new THREE.Color(0xff4040),
    }),
    redDark: new THREE.MeshPhysicalMaterial({ color: 0x9e1118, roughness: 0.45, clearcoat: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.25 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18191c, metalness: 0.1, roughness: 0.55 }),
    plateRed: new THREE.MeshStandardMaterial({ color: 0xb3141b, metalness: 0.2, roughness: 0.45 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x232428, metalness: 0.35, roughness: 0.5 }),
  };
}

function ell(mat, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(SPHERE, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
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

// ---------- 2관절 IK ----------
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Vector3();
function solveIK(a, target, l1, l2, pole, outMid, outEnd) {
  _d.subVectors(target, a);
  let dist = _d.length();
  _n.copy(_d).divideScalar(dist || 1);
  dist = THREE.MathUtils.clamp(dist, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _m.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (_m.lengthSq() < 1e-8) _m.set(0, 0, 1);
  _m.normalize();
  outMid.copy(a).addScaledVector(_n, l1 * cosA).addScaledVector(_m, l1 * sinA);
  outEnd.copy(a).addScaledVector(_n, dist);
}

const _seg = new THREE.Vector3();
function placeSeg(mesh, a, b) {
  _seg.subVectors(b, a);
  const len = _seg.length();
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(UP, _seg.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
}

// ---------- 마네킹 ----------
class Mannequin {
  constructor(mats) {
    this.mats = mats;
    const { skin, red, redDark } = mats;
    this.group = new THREE.Group();
    this.root = node(this.group, 0, 0, 0);
    this.pelvis = node(this.root, 0, 0, 0);
    this.spine = node(this.pelvis, 0, 0.12, 0);
    this.chest = node(this.spine, 0, 0.22, 0);
    this.neck = node(this.chest, 0, 0.2, 0);
    this.head = node(this.neck, 0, 0.1, 0);

    // 골반 + 헐렁한 트렁크
    const trunks = new THREE.Mesh(latheGeo(PROFILES.trunks), red);
    trunks.rotation.x = Math.PI; // 위(허리)에서 아래로
    trunks.scale.set(1, 0.2, 0.8);
    trunks.position.y = 0.075;
    trunks.castShadow = true;
    this.pelvis.add(trunks);
    this.pelvis.add(ell(red, 0.165, 0.11, 0.135, 0, -0.07, 0)); // 가랑이 덮개
    this.pelvis.add(ell(red, 0.085, 0.085, 0.07, 0.07, -0.04, -0.075)); // 둔근
    this.pelvis.add(ell(red, 0.085, 0.085, 0.07, -0.07, -0.04, -0.075));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.013, 10, 56), redDark);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1, 0.8, 1);
    band.position.y = 0.075;
    band.castShadow = true;
    this.pelvis.add(band);

    // 복부 (원통형 + 복근 6개)
    const abd = new THREE.Mesh(latheGeo(PROFILES.abdomen), skin);
    abd.scale.set(1, 0.25, 0.72);
    abd.position.y = -0.06;
    abd.castShadow = true;
    this.spine.add(abd);
    for (let r = 0; r < 3; r++) {
      for (const sx of [1, -1]) {
        this.spine.add(ell(skin, 0.033, 0.029, 0.014, sx * 0.036, 0.0 + r * 0.06, 0.08));
      }
    }
    this.spine.add(ell(skin, 0.05, 0.1, 0.06, 0.105, 0.04, 0.02)); // 복사근
    this.spine.add(ell(skin, 0.05, 0.1, 0.06, -0.105, 0.04, 0.02));

    // 가슴/등 (역삼각형 몸통)
    const torso = new THREE.Mesh(latheGeo(PROFILES.torso), skin);
    torso.scale.set(1.08, 0.27, 0.7);
    torso.position.y = -0.06;
    torso.castShadow = true;
    this.chest.add(torso);
    for (const sx of [1, -1]) {
      const pec = ell(skin, 0.088, 0.058, 0.032, sx * 0.075, 0.105, 0.088);
      pec.rotation.z = sx * 0.12;
      pec.rotation.y = sx * 0.25;
      const lat = ell(skin, 0.06, 0.13, 0.08, sx * 0.14, 0.04, -0.03); // 광배
      lat.rotation.z = sx * -0.25;
      const trap = ell(skin, 0.1, 0.042, 0.065, sx * 0.09, 0.185, -0.025); // 승모
      trap.rotation.z = sx * -0.42;
      const delt = ell(skin, 0.068, 0.088, 0.072, sx * (SHOULDER[0] + 0.008), SHOULDER[1] - 0.02, 0); // 삼각근
      delt.rotation.z = sx * 0.2;
      this.chest.add(pec, lat, trap, delt);
    }
    this.chest.add(ell(skin, 0.12, 0.1, 0.06, 0, 0.12, -0.06)); // 상부 등

    // 목/머리 (얼굴 없는 마네킹)
    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.13, 24), skin);
    neckMesh.position.y = 0.035;
    neckMesh.castShadow = true;
    this.neck.add(neckMesh);
    this.head.add(ell(skin, 0.09, 0.118, 0.104, 0, 0.1, 0.008));
    this.head.add(ell(skin, 0.07, 0.055, 0.078, 0, 0.035, 0.03)); // 턱

    // 팔다리 (월드 좌표로 배치)
    this.limbs = new THREE.Group();
    this.group.add(this.limbs);
    const geo = {
      upperArm: latheGeo(PROFILES.upperArm),
      forearm: latheGeo(PROFILES.forearm),
      thigh: latheGeo(PROFILES.thigh),
      shin: latheGeo(PROFILES.shin),
      fist: latheGeo(PROFILES.fist),
      sleeve: latheGeo(PROFILES.sleeve),
    };
    const mk = (g, mat = skin) => {
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      this.limbs.add(m);
      return m;
    };
    const joint = (r) => {
      const m = new THREE.Mesh(SPHERE, skin);
      m.scale.setScalar(r);
      m.castShadow = true;
      this.limbs.add(m);
      return m;
    };
    this.parts = {};
    for (const s of ['L', 'R']) {
      this.parts[s] = {
        upperArm: mk(geo.upperArm),
        forearm: mk(geo.forearm),
        fist: mk(geo.fist),
        thigh: mk(geo.thigh),
        sleeve: mk(geo.sleeve, red),
        shin: mk(geo.shin),
        elbow: joint(0.043),
        wrist: joint(0.031),
        knee: joint(0.054),
        ankle: joint(0.036),
        foot: this.makeFoot(),
      };
    }

    // 추적용 포인트
    this.pts = {
      head: new THREE.Vector3(), headTop: new THREE.Vector3(), chest: new THREE.Vector3(),
      pelvis: new THREE.Vector3(), handL: new THREE.Vector3(), handR: new THREE.Vector3(),
      footL: new THREE.Vector3(), footR: new THREE.Vector3(), kneeL: new THREE.Vector3(),
      kneeR: new THREE.Vector3(), shoulderL: new THREE.Vector3(), shoulderR: new THREE.Vector3(),
      toeL: new THREE.Vector3(), toeR: new THREE.Vector3(),
    };
    this._v = {
      sh: new THREE.Vector3(), el: new THREE.Vector3(), wr: new THREE.Vector3(), tgt: new THREE.Vector3(),
      pole: new THREE.Vector3(), hip: new THREE.Vector3(), kn: new THREE.Vector3(), an: new THREE.Vector3(),
      dir: new THREE.Vector3(), tip: new THREE.Vector3(),
    };
    this.yawQ = new THREE.Quaternion();
  }

  makeFoot() {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const capGeo = new THREE.CapsuleGeometry(0.045, 0.16, 8, 20);
    capGeo.rotateX(Math.PI / 2);
    const foot = new THREE.Mesh(capGeo, this.mats.skin);
    foot.scale.set(1.08, 0.74, 1);
    foot.position.set(0, -0.046, 0.07);
    foot.castShadow = true;
    const heel = ell(this.mats.skin, 0.045, 0.045, 0.055, 0, -0.04, -0.03);
    const ball = ell(this.mats.skin, 0.052, 0.03, 0.06, 0.004, -0.058, 0.15);
    const instep = ell(this.mats.skin, 0.042, 0.035, 0.08, 0, -0.03, 0.04);
    g.add(foot, heel, ball, instep);
    this.limbs.add(g);
    return g;
  }

  apply(pose) {
    const v = this._v;
    this.root.position.fromArray(pose.root);
    this.root.rotation.y = pose.yaw * DEG;
    this.yawQ.setFromAxisAngle(UP, pose.yaw * DEG);
    setRot(this.pelvis, pose.pelvis);
    setRot(this.spine, pose.spine);
    setRot(this.chest, pose.chest);
    setRot(this.neck, pose.neck);
    setRot(this.head, pose.head);
    this.group.updateMatrixWorld(true);

    this.head.localToWorld(this.pts.head.set(0, 0.1, 0.01));
    this.head.localToWorld(this.pts.headTop.set(0, 0.22, 0.01));
    this.chest.localToWorld(this.pts.chest.set(0, 0.08, 0));
    this.pelvis.localToWorld(this.pts.pelvis.set(0, 0, 0));

    for (const s of ['L', 'R']) {
      const sign = s === 'L' ? 1 : -1;
      const P = this.parts[s];
      // 팔
      this.chest.localToWorld(v.sh.set(SHOULDER[0] * sign, SHOULDER[1], SHOULDER[2]));
      this.pts['shoulder' + s].copy(v.sh);
      const h = pose['hand' + s];
      this.resolveHand(h, v.sh, v.tgt);
      this.resolvePole(h, sign, v.pole);
      solveIK(v.sh, v.tgt, LEN.upperArm, LEN.forearm, v.pole, v.el, v.wr);
      placeSeg(P.upperArm, v.sh, v.el);
      placeSeg(P.forearm, v.el, v.wr);
      P.elbow.position.copy(v.el);
      P.wrist.position.copy(v.wr);
      v.dir.subVectors(v.wr, v.el).normalize();
      v.tip.copy(v.wr).addScaledVector(v.dir, 0.085);
      placeSeg(P.fist, v.wr, v.tip);
      this.pts['hand' + s].copy(v.wr).addScaledVector(v.dir, 0.045);

      // 다리
      this.pelvis.localToWorld(v.hip.set(HIP[0] * sign, HIP[1], HIP[2]));
      v.tgt.fromArray(pose['foot' + s]);
      v.pole.fromArray(pose['kneePole' + s]).applyQuaternion(this.yawQ);
      solveIK(v.hip, v.tgt, LEN.thigh, LEN.shin, v.pole, v.kn, v.an);
      placeSeg(P.thigh, v.hip, v.kn);
      placeSeg(P.sleeve, v.hip, v.kn);
      placeSeg(P.shin, v.kn, v.an);
      P.knee.position.copy(v.kn);
      P.ankle.position.copy(v.an);
      P.foot.position.copy(v.an);
      P.foot.rotation.set(pose['footPitch' + s] * DEG, (pose.yaw + pose['footYaw' + s]) * DEG, 0);
      this.pts['knee' + s].copy(v.kn);
      this.pts['foot' + s].set(v.an.x, 0, v.an.z);
      P.foot.updateMatrixWorld();
      P.foot.localToWorld(this.pts['toe' + s].set(0, -0.08, 0.2));
      this.pts['toe' + s].y = 0;
    }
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
}

// ---------- 소품 (바벨/덤벨/원판) ----------
function makeProp(type, mats) {
  const g = new THREE.Group();
  const cast = (m) => { m.castShadow = true; return m; };
  if (type === 'barbell') {
    const bar = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.0, 16), mats.metal));
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    for (const s of [1, -1]) {
      const sleeve = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.36, 20), mats.metal));
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.x = s * 0.8;
      const plate = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.05, 48), mats.plate));
      plate.rotation.z = Math.PI / 2;
      plate.position.x = s * 0.68;
      const plate2 = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 48), mats.plateRed));
      plate2.rotation.z = Math.PI / 2;
      plate2.position.x = s * 0.725;
      const collar = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), mats.metal));
      collar.rotation.z = Math.PI / 2;
      collar.position.x = s * 0.645;
      g.add(sleeve, plate, plate2, collar);
    }
  } else if (type === 'dumbbell') {
    const handle = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), mats.metal));
    handle.rotation.z = Math.PI / 2;
    g.add(handle);
    for (const s of [1, -1]) {
      const head = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.075, 6), mats.rubber));
      head.rotation.z = Math.PI / 2;
      head.position.x = s * 0.117;
      g.add(head);
    }
  } else if (type === 'plate') {
    const disk = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.035, 56), mats.plate));
    disk.rotation.x = Math.PI / 2;
    const rim = cast(new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.016, 10, 56), mats.plateRed));
    const hub = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.045, 24), mats.metal));
    hub.rotation.x = Math.PI / 2;
    g.add(disk, rim, hub);
    for (const s of [1, -1]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.04), mats.rubber);
      slot.position.x = s * 0.15;
      g.add(slot);
    }
  }
  return g;
}

const _xA = new THREE.Vector3(1, 0, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
class Props {
  constructor(spec, mats, scene) {
    this.spec = spec;
    this.items = [];
    if (!spec) return;
    if (spec.type === 'dumbbells') {
      this.items = [makeProp('dumbbell', mats), makeProp('dumbbell', mats)];
    } else {
      this.items = [makeProp(spec.type, mats)];
    }
    this.items.forEach((i) => scene.add(i));
  }
  update(mq) {
    const s = this.spec;
    if (!s) return;
    const L = mq.pts.handL;
    const R = mq.pts.handR;
    if (s.type === 'barbell') {
      const g = this.items[0];
      g.position.addVectors(L, R).multiplyScalar(0.5);
      _a.subVectors(L, R).normalize();
      g.quaternion.setFromUnitVectors(_xA, _a);
    } else if (s.type === 'dumbbells') {
      [L, R].forEach((p, i) => {
        const g = this.items[i];
        g.position.copy(p);
        _a.fromArray(s.axis || [1, 0, 0]).transformDirection(mq.chest.matrixWorld);
        g.quaternion.setFromUnitVectors(_xA, _a);
      });
    } else if (s.type === 'plate') {
      const g = this.items[0];
      g.position.addVectors(L, R).multiplyScalar(0.5);
      _a.subVectors(L, R).normalize(); // x
      _c.fromArray(s.normal || [0, 0, 1]).transformDirection(mq.chest.matrixWorld); // z 후보
      _c.addScaledVector(_a, -_c.dot(_a)).normalize();
      _b.crossVectors(_c, _a); // y
      _mat4.makeBasis(_a, _b, _c);
      g.quaternion.setFromRotationMatrix(_mat4);
    }
  }
  dispose(scene) {
    this.items.forEach((i) => scene.remove(i));
  }
}

// ---------- 표시(마커) ----------
function glowMats(opacity = 1) {
  return {
    core: new THREE.MeshBasicMaterial({ color: 0xffe3e3, transparent: true, opacity, toneMapped: false }),
    glow: new THREE.MeshBasicMaterial({
      color: RED, transparent: true, opacity: 0.45 * opacity, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    }),
    red: new THREE.MeshBasicMaterial({ color: 0xff3b42, transparent: true, opacity, toneMapped: false }),
  };
}

class Marker {
  constructor(spec, engine) {
    this.spec = spec;
    this.engine = engine;
    this.group = new THREE.Group();
    this.t = 0;
    this.mats = glowMats(0);
    this.drawables = []; // {geo, count}
    this.label = null;
    this.labelPos = new THREE.Vector3();
    this.build();
    engine.scene.add(this.group);
    if (spec.label) {
      const el = document.createElement('div');
      el.className = 'demo-label' + (spec.labelColor === 'red' ? ' red' : '');
      el.textContent = spec.label;
      engine.labelLayer.appendChild(el);
      this.label = el;
    }
  }

  anchor(a, out) {
    if (typeof a === 'string') return out.copy(this.engine.mq.pts[a]);
    return out.set(a[0], a[1], a[2]);
  }

  addTube(points, { radius = 0.005, closed = false, arrow = false, dashed = false } = {}) {
    const curve = new THREE.CatmullRomCurve3(points, closed);
    if (dashed) {
      const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(80));
      const mat = new THREE.LineDashedMaterial({
        color: 0xff4048, dashSize: 0.035, gapSize: 0.03, transparent: true, opacity: 0, toneMapped: false,
      });
      const line = new THREE.Line(g, mat);
      line.computeLineDistances();
      this.group.add(line);
      this.lineMats = (this.lineMats || []).concat(mat);
      const dots = [points[0], points[points.length - 1]];
      if (!closed) dots.forEach((p) => this.addDot(p, 0.06));
      return;
    }
    const segs = Math.max(24, points.length * 24);
    const core = new THREE.TubeGeometry(curve, segs, radius, 8, closed);
    const glow = new THREE.TubeGeometry(curve, segs, radius * 3.2, 8, closed);
    const coreMesh = new THREE.Mesh(core, this.mats.core);
    const glowMesh = new THREE.Mesh(glow, this.mats.glow);
    coreMesh.renderOrder = glowMesh.renderOrder = 5;
    this.group.add(glowMesh, coreMesh);
    this.drawables.push({ geo: core, count: core.index.count }, { geo: glow, count: glow.index.count });
    if (arrow) {
      const end = curve.getPoint(1);
      const tan = curve.getTangent(1);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 4.2, radius * 11, 16), this.mats.red);
      cone.position.copy(end);
      cone.quaternion.setFromUnitVectors(UP, tan);
      this.arrowHead = cone;
      this.group.add(cone);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
      }));
      halo.position.copy(end);
      halo.scale.setScalar(0.12);
      this.group.add(halo);
      this.sprites = (this.sprites || []).concat(halo);
    }
  }

  addRing(r, tube = 0.0045) {
    const core = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 72), this.mats.core);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(r, tube * 3.4, 10, 72), this.mats.glow);
    core.rotation.x = glow.rotation.x = Math.PI / 2;
    const g = new THREE.Group();
    g.add(glow, core);
    this.group.add(g);
    return g;
  }

  addDot(p, size = 0.09) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0,
    }));
    s.position.copy(p);
    s.scale.setScalar(size);
    this.group.add(s);
    this.sprites = (this.sprites || []).concat(s);
    return s;
  }

  build() {
    const s = this.spec;
    const v = new THREE.Vector3();
    if (s.type === 'ring') {
      // 바닥 링(발) 또는 몸통을 두르는 링(골반 등)
      this.ring = this.addRing(s.r || 0.09);
      if (s.ellipse) this.ring.scale.set(1, 1, s.ellipse);
      if (s.floor !== false) {
        this.center = this.addDot(new THREE.Vector3(), 0.05);
      }
    } else if (s.type === 'path') {
      const pts = s.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      this.addTube(pts, { arrow: s.arrow !== false, dashed: s.dashed, radius: s.radius || 0.005 });
      if (s.endRing) {
        const r = this.addRing(0.06);
        r.position.copy(pts[pts.length - 1]);
        r.position.y = Math.max(0.004, r.position.y);
      }
    } else if (s.type === 'arc') {
      // 수평 원호: 중심(앵커) 기준 반지름 r, 각도 from→to (도, +Z 기준 +X 방향)
      const pts = [];
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const a = (s.from + ((s.to - s.from) * i) / n) * DEG;
        pts.push(new THREE.Vector3(Math.sin(a) * s.r, 0, Math.cos(a) * s.r * (s.ellipse || 1)));
      }
      this.arcGroup = new THREE.Group();
      this.group.add(this.arcGroup);
      const holder = this.group;
      this.group = this.arcGroup;
      this.addTube(pts, { arrow: s.arrow !== false, radius: s.radius || 0.005 });
      this.group = holder;
    } else if (s.type === 'line') {
      // 두 지점(몸 부위 추적 가능)을 잇는 점선
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = new THREE.LineDashedMaterial({
        color: 0xff4048, dashSize: s.solid ? 10 : 0.03, gapSize: s.solid ? 0 : 0.025, transparent: true,
        opacity: 0, toneMapped: false,
      });
      this.line = new THREE.Line(g, mat);
      this.lineMats = [mat];
      this.group.add(this.line);
      this.endDots = [this.addDot(v, s.fromDot === false ? 0.0001 : 0.07), this.addDot(v, 0.07)];
    } else if (s.type === 'dot') {
      this.dot = this.addDot(v, s.size || 0.1);
    } else if (s.type === 'trail') {
      // 몸 부위가 지나간 궤적을 점선으로 그림
      this.trailPts = [];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 200), 3));
      g.setDrawRange(0, 0);
      const mat = new THREE.LineDashedMaterial({
        color: 0xff5058, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0, toneMapped: false,
      });
      this.line = new THREE.Line(g, mat);
      this.line.frustumCulled = false;
      this.lineMats = [mat];
      this.group.add(this.line);
      this.dot = this.addDot(v, 0.09);
    }
  }

  update(dt, camera, w, h) {
    const s = this.spec;
    this.t += dt;
    const delay = s.delay || 0;
    const tt = Math.max(0, this.t - delay);
    const fade = Math.min(1, tt / 0.35);
    const draw = Math.min(1, tt / (s.drawTime || 0.6));
    const pulse = 0.85 + 0.15 * Math.sin(this.t * 5);
    this.mats.core.opacity = fade;
    this.mats.glow.opacity = 0.45 * fade * pulse;
    this.mats.red.opacity = fade;
    (this.lineMats || []).forEach((m) => (m.opacity = 0.9 * fade));
    (this.sprites || []).forEach((sp) => (sp.material.opacity = fade * pulse));
    this.drawables.forEach((d) => {
      const c = Math.floor((d.count * draw) / 3) * 3;
      d.geo.setDrawRange(0, c);
    });
    if (this.arrowHead) this.arrowHead.visible = draw >= 1;

    const v = new THREE.Vector3();
    if (s.type === 'ring') {
      this.anchor(s.at, v);
      if (s.floor !== false) v.y = 0.006;
      else v.y += s.dy || 0;
      this.ring.position.copy(v);
      if (s.spin) this.ring.rotation.y += dt * s.spin;
      if (this.center) this.center.position.copy(v);
      this.labelPos.copy(v).add(new THREE.Vector3(...(s.labelOffset || [0, -0.07, 0.12])));
    } else if (s.type === 'arc') {
      this.anchor(s.at, v);
      v.y += s.dy || 0;
      this.arcGroup.position.copy(v);
      const lo = s.labelOffset || [0, 0.05, 0];
      const a = s.from * DEG;
      this.labelPos.set(Math.sin(a) * s.r, 0, Math.cos(a) * s.r).add(v).add(new THREE.Vector3(...lo));
    } else if (s.type === 'path') {
      const p = s.pts[s.labelAt === 'start' ? 0 : s.pts.length - 1];
      this.labelPos.set(p[0], p[1], p[2]).add(new THREE.Vector3(...(s.labelOffset || [0, -0.07, 0])));
    } else if (s.type === 'line') {
      const a = this.anchor(s.from, new THREE.Vector3());
      const b = this.anchor(s.to, new THREE.Vector3());
      const pos = this.line.geometry.attributes.position;
      pos.setXYZ(0, a.x, a.y, a.z);
      const e = a.clone().lerp(b, draw);
      pos.setXYZ(1, e.x, e.y, e.z);
      pos.needsUpdate = true;
      this.line.geometry.computeBoundingSphere();
      this.line.computeLineDistances();
      this.endDots[0].position.copy(a);
      this.endDots[1].position.copy(e);
      this.labelPos.copy(s.labelAt === 'from' ? a : b).add(new THREE.Vector3(...(s.labelOffset || [0, 0.06, 0])));
    } else if (s.type === 'dot') {
      this.anchor(s.at, v);
      this.dot.position.copy(v).add(new THREE.Vector3(...(s.offset || [0, 0, 0])));
      this.labelPos.copy(this.dot.position).add(new THREE.Vector3(...(s.labelOffset || [0, 0.08, 0])));
    } else if (s.type === 'trail') {
      this.anchor(s.at, v);
      v.add(new THREE.Vector3(...(s.offset || [0, 0, 0])));
      this.dot.position.copy(v);
      const last = this.trailPts[this.trailPts.length - 1];
      if (tt > 0 && (!last || last.distanceTo(v) > 0.01) && this.trailPts.length < 200) {
        this.trailPts.push(v.clone());
        const pos = this.line.geometry.attributes.position;
        const i = this.trailPts.length - 1;
        pos.setXYZ(i, v.x, v.y, v.z);
        pos.needsUpdate = true;
        this.line.geometry.setDrawRange(0, this.trailPts.length);
        this.line.computeLineDistances();
      }
      this.labelPos.copy(v).add(new THREE.Vector3(...(s.labelOffset || [0, 0.1, 0])));
    }

    if (this.label) {
      const p = this.labelPos.clone().project(camera);
      const x = (p.x * 0.5 + 0.5) * w;
      const y = (-p.y * 0.5 + 0.5) * h;
      this.label.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`;
      this.label.style.opacity = p.z < 1 ? fade : 0;
    }
  }

  dispose() {
    this.engine.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry && o.geometry !== SPHERE) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    if (this.label) this.label.remove();
  }
}

// ---------- 포즈 보간 ----------
const EASE = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
};
function lerpArr(a, b, t) {
  return a.map((x, i) => x + (b[i] - x) * t);
}
function lerpPose(a, b, t) {
  const o = {};
  for (const k of Object.keys(a)) {
    const x = a[k];
    const y = b[k];
    if (typeof x === 'number') o[k] = x + (y - x) * t;
    else if (Array.isArray(x)) o[k] = lerpArr(x, y, t);
    else if (x && typeof x === 'object') {
      o[k] = { space: x.space, p: lerpArr(x.p, y.p, t), pole: lerpArr(x.pole || [0, -1, 0], y.pole || x.pole || [0, -1, 0], t) };
    } else o[k] = x;
  }
  return o;
}
function fullPose(kf, base) {
  const o = { ...base };
  for (const k of Object.keys(kf)) if (k !== 't' && k !== 'ease') o[k] = kf[k];
  if (o.handL && !o.handL.pole) o.handL = { ...o.handL, pole: [0.3, -0.2, -1] };
  if (o.handR && !o.handR.pole) o.handR = { ...o.handR, pole: [-0.3, -0.2, -1] };
  return o;
}
function samplePose(kfs, t) {
  if (t <= kfs[0].t) return kfs[0].pose;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (t <= b.t) {
      const u = (t - a.t) / (b.t - a.t || 1);
      return lerpPose(a.pose, b.pose, (EASE[b.ease] || EASE.inOut)(u));
    }
  }
  return kfs[kfs.length - 1].pose;
}

// ---------- 플레이어 ----------
export class DemoPlayer {
  constructor(container, demo) {
    this.container = container;
    this.demo = demo;
    this.running = false;
    this.disposed = false;
    this.buildDom();

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.canvasWrap.appendChild(r.domElement);

    const scene = (this.scene = new THREE.Scene());
    const pmrem = new THREE.PMREMGenerator(r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = this.envTex;
    scene.environmentIntensity = 0.4;

    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x101012, 0.35));
    const key = new THREE.SpotLight(0xffffff, 70, 16, 0.5, 0.7, 1.5);
    key.position.set(1.6, 5.2, 3.0);
    key.target.position.set(0, 0.9, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.radius = 6;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xffffff, 2.6);
    rim.position.set(-2.5, 3, -3.5);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffe0e0, 1.4);
    rim2.position.set(3, 1.5, -2.5);
    scene.add(rim2);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0e0f12, roughness: 0.85, metalness: 0, envMapIntensity: 0, transparent: true, alphaMap: floorFadeTexture(),
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    this.mats = makeMaterials();
    this.mq = new Mannequin(this.mats);
    scene.add(this.mq.group);
    this.props = new Props(demo.prop, this.mats, scene);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    this.camPos = new THREE.Vector3();
    this.camTgt = new THREE.Vector3();
    this.camFrom = { pos: new THREE.Vector3(), tgt: new THREE.Vector3() };
    this.camTo = { pos: new THREE.Vector3(), tgt: new THREE.Vector3() };

    // 단계 준비
    const base = { ...BASE_POSE, ...(demo.base || {}) };
    this.steps = demo.steps.map((st) => {
      const kfs = st.keys.map((k) => ({ t: k.t, ease: k.ease, pose: fullPose(k, base) }));
      const dur = (st.hold ?? 0.5) + kfs[kfs.length - 1].t;
      return { ...st, kfs, dur };
    });
    this.introDur = demo.intro === false ? 0 : 2.2;
    this.total = this.introDur + this.steps.reduce((s, x) => s + x.dur, 0);
    this.markers = [];
    this.stepIndex = -2;
    this.time = 0;

    this.onResize = this.onResize.bind(this);
    this.ro = new ResizeObserver(this.onResize);
    this.ro.observe(container);
    this.onResize();
    this.loop = this.loop.bind(this);
    this.onVis = () => (document.hidden ? this.pause() : this.play());
    document.addEventListener('visibilitychange', this.onVis);
    this.setStep(-1);
    this.tick(0);
    this.render();
  }

  buildDom() {
    const c = this.container;
    c.classList.add('demo');
    c.innerHTML = `
      <div class="demo-canvas"></div>
      <div class="demo-labels"></div>
      <div class="demo-head">
        <div class="demo-intro"><div class="l1"></div><div class="l2"></div></div>
        <div class="demo-step">
          <div class="l1"><span class="num"></span><span class="ttl"></span></div>
          <div class="sub"></div>
          <div class="rule"></div>
          <div class="tag"></div>
        </div>
      </div>
      <div class="demo-progress"><i></i></div>`;
    this.canvasWrap = c.querySelector('.demo-canvas');
    this.labelLayer = c.querySelector('.demo-labels');
    this.introEl = c.querySelector('.demo-intro');
    this.stepEl = c.querySelector('.demo-step');
    this.progressEl = c.querySelector('.demo-progress i');
    this.introEl.querySelector('.l1').textContent = this.demo.title;
    this.introEl.querySelector('.l2').textContent = this.demo.subtitle || '';
  }

  onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  cameraSpec(i) {
    const st = this.steps[Math.max(0, i)];
    return st.camera || this.demo.camera || { pos: [1.5, 1.35, 3.6], target: [0, 0.95, 0] };
  }

  setStep(i) {
    if (i === this.stepIndex) return;
    this.stepIndex = i;
    this.markers.forEach((m) => m.dispose());
    this.markers = [];
    // 카메라 전환
    this.camFrom.pos.copy(this.camPos);
    this.camFrom.tgt.copy(this.camTgt);
    const cs = i === -1 ? this.demo.introCamera || this.cameraSpec(0) : this.cameraSpec(i);
    this.camTo.pos.fromArray(cs.pos);
    this.camTo.tgt.fromArray(cs.target);
    this.camDrift = cs.drift ?? 0.08;
    if (i <= -1 && this.camPos.lengthSq() === 0) {
      this.camPos.copy(this.camTo.pos);
      this.camTgt.copy(this.camTo.tgt);
      this.camFrom.pos.copy(this.camPos);
      this.camFrom.tgt.copy(this.camTgt);
    }
    this.camT = 0;

    if (i === -1) {
      this.introEl.classList.add('show');
      this.stepEl.classList.remove('show');
      return;
    }
    this.introEl.classList.remove('show');
    const st = this.steps[i];
    const el = this.stepEl;
    el.classList.remove('show');
    void el.offsetWidth;
    el.querySelector('.num').textContent = String(i + 1).padStart(2, '0');
    el.querySelector('.ttl').textContent = st.title;
    el.querySelector('.sub').textContent = st.sub || '';
    const tag = el.querySelector('.tag');
    tag.textContent = st.tag || '';
    tag.style.display = st.tag ? '' : 'none';
    el.classList.add('show');
    (st.markers || []).forEach((ms) => this.markers.push(new Marker(ms, this)));
  }

  tick(dt) {
    this.time = (this.time + dt) % this.total;
    let t = this.time;
    let idx = -1;
    let local = 0;
    if (t >= this.introDur) {
      t -= this.introDur;
      for (let i = 0; i < this.steps.length; i++) {
        if (t < this.steps[i].dur || i === this.steps.length - 1) {
          idx = i;
          local = Math.min(t, this.steps[i].dur);
          break;
        }
        t -= this.steps[i].dur;
      }
    }
    this.setStep(idx);
    const pose = idx === -1 ? this.steps[0].kfs[0].pose : samplePose(this.steps[idx].kfs, local);
    this.mq.apply(pose);
    this.props.update(this.mq);

    // 카메라: 부드럽게 이동 + 느린 드리프트
    this.camT = Math.min(1, this.camT + dt / 1.1);
    const e = EASE.inOut(this.camT);
    this.camPos.lerpVectors(this.camFrom.pos, this.camTo.pos, e);
    this.camTgt.lerpVectors(this.camFrom.tgt, this.camTo.tgt, e);
    const drift = Math.sin(this.time * 0.35) * this.camDrift;
    const p = this.camPos.clone().sub(this.camTgt).applyAxisAngle(UP, drift).add(this.camTgt);
    this.camera.position.copy(p);
    this.camera.lookAt(this.camTgt);
    this.camera.updateMatrixWorld();

    this.markers.forEach((m) => m.update(dt, this.camera, this.w || 1, this.h || 1));
    this.progressEl.style.width = `${(this.time / this.total) * 100}%`;
  }

  render() {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    this.tick(dt);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  }

  play() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.loop);
  }

  pause() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  // 테스트/미리보기용: 특정 시간으로 이동
  seek(sec) {
    this.time = 0;
    this.tick(0);
    const step = 1 / 30;
    for (let s = 0; s < sec; s += step) this.tick(step);
    this.render();
  }

  dispose() {
    this.pause();
    this.disposed = true;
    this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    this.markers.forEach((m) => m.dispose());
    this.scene.traverse((o) => {
      if (o.geometry && o.geometry !== SPHERE) o.geometry.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.container.innerHTML = '';
  }
}
