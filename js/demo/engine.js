// 3D 마네킹 운동 시연 엔진
// - 몸통은 관절 계층(골반 > 허리 > 가슴 > 목 > 머리)으로 회전
// - 팔다리는 2관절 IK로 손/발 목표 위치를 따라감
// - 단계(step)마다 키프레임, 카메라, 표시(링/화살표/점선/라벨)를 바꿔 가며 반복 재생
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/three/addons/RoomEnvironment.js';
import { Mannequin } from './mannequin.js';
import { makeGear, makeCable } from './gear.js';
import { TARGETS } from './muscles.js';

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

// 기본 자세
export const BASE_POSE = {
  root: [0, 1.006, 0],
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
  handL: { space: 'hang', p: [0.05, -0.55, 0.03], pole: [0.3, -0.2, -1] },
  handR: { space: 'hang', p: [-0.05, -0.55, 0.03], pole: [-0.3, -0.2, -1] },
};

function makeMaterials() {
  return {
    metal: new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.25 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18191c, metalness: 0.1, roughness: 0.55 }),
    plateRed: new THREE.MeshStandardMaterial({ color: 0xb3141b, metalness: 0.2, roughness: 0.45 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x232428, metalness: 0.35, roughness: 0.5 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x26272c, metalness: 0, roughness: 0.62 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x3b3d44, metalness: 0.55, roughness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d1e22, metalness: 0.3, roughness: 0.6 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: 0, roughness: 0.95 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xa3131a, metalness: 0.25, roughness: 0.45 }),
  };
}

const SPHERE = new THREE.SphereGeometry(1, 16, 12);

// ---------- 소품 (바벨/덤벨/원판) ----------
function makeProp(type, mats, opt = {}) {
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
    if (opt.sleeve) { // 골반을 보호하는 스펀지
      const foam = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 28), mats.pad));
      foam.rotation.z = Math.PI / 2;
      g.add(foam);
    }
  } else if (type === 'dumbbell') {
    const k = opt.big ? 1.45 : 1; // 두 손으로 드는 큰 덤벨
    const handle = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14), mats.metal));
    handle.rotation.z = Math.PI / 2;
    g.add(handle);
    for (const s of [1, -1]) {
      const head = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.055 * k, 0.055 * k, 0.075 * k, 6), mats.rubber));
      head.rotation.z = Math.PI / 2;
      head.position.x = s * (0.08 + 0.037 * k);
      g.add(head);
    }
  } else if (type === 'pinch') { // 맞댄 원판 두 장 (매끈한 면이 바깥)
    for (const s of [1, -1]) {
      const r = opt.r || 0.16;
      const disk = cast(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.022, 48), s > 0 ? mats.plate : mats.plateRed));
      disk.rotation.x = Math.PI / 2;
      disk.position.z = s * 0.0115;
      g.add(disk);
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
    if (opt.r) g.scale.set(opt.r / 0.221, opt.r / 0.221, 1); // 작은 원판
    if (opt.towel) { // 머리와 원판 사이에 접어 댄 수건
      const cloth = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.016, 32), mats.cloth));
      cloth.rotation.x = Math.PI / 2;
      cloth.position.z = opt.towel * 0.026;
      g.add(cloth);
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
    if (spec.type === 'cable') {
      this.cable = makeCable(spec, mats);
      scene.add(this.cable.group);
      return;
    }
    if (spec.type === 'pinch') this.items = [makeProp('pinch', mats, spec), makeProp('pinch', mats, spec)];
    else if (spec.type === 'dumbbells' && spec.hand) this.items = [makeProp('dumbbell', mats)];
    else if (spec.type === 'dumbbells') {
      this.items = [makeProp('dumbbell', mats, spec), makeProp('dumbbell', mats, spec)];
    } else {
      this.items = [makeProp(spec.type, mats, spec)];
    }
    this.items.forEach((i) => scene.add(i));
  }
  update(mq) {
    const s = this.spec;
    if (!s) return;
    const L = mq.pts.handL;
    const R = mq.pts.handR;
    if (s.type === 'cable') this.cable.update(mq);
    else if (s.type === 'dumbbells' && s.axis === 'hand') { // 덤벨이 손과 같이 돌아감
      (s.hand ? [s.hand] : ['L', 'R']).forEach((k, i) => {
        const g = this.items[i];
        g.position.copy(mq.pts[`hand${k}`]);
        g.quaternion.setFromUnitVectors(_xA, _a.copy(mq.arm[k].f).normalize());
      });
    } else if (s.type === 'pinch') { // 손가락과 엄지 사이에서 아래로 매달림
      ['L', 'R'].forEach((k, i) => {
        const a = mq.arm[k];
        const g = this.items[i];
        g.position.copy(a.wr).addScaledVector(a.hd, 0.1 + (s.r || 0.16)).addScaledVector(a.palm, 0.036);
        g.quaternion.setFromUnitVectors(_c.set(0, 0, 1), _a.copy(a.palm));
      });
    } else if (s.type === 'dumbbell' && s.follow) { // 두 손바닥으로 받친 덤벨 (세로)
      const g = this.items[0];
      _a.addVectors(mq.arm.L.palm, mq.arm.R.palm).normalize();
      _b.addVectors(mq.arm.L.hd, mq.arm.R.hd).normalize();
      g.position.addVectors(mq.arm.L.wr, mq.arm.R.wr).multiplyScalar(0.5).addScaledVector(_b, s.follow[0]).addScaledVector(_a, s.follow[1]);
      g.quaternion.setFromUnitVectors(_xA, _a);
    } else if (s.type === 'barbell' && s.hold === 'elbow') { // 팔꿈치 안쪽에 걸친 바벨
      const g = this.items[0];
      const p = ['L', 'R'].map((k, i) => (i ? _b : _c).copy(mq.arm[k].el).addScaledVector(mq.arm[k].bend, -(s.gap || 0.06)));
      g.position.addVectors(p[0], p[1]).multiplyScalar(0.5);
      g.quaternion.setFromUnitVectors(_xA, _a.subVectors(p[0], p[1]).normalize());
    } else if (s.type === 'dumbbell') { // 두 손으로 받친 덤벨 하나 (가슴 기준 위치)
      const g = this.items[0];
      mq.chest.localToWorld(g.position.fromArray(s.at));
      g.quaternion.setFromUnitVectors(_xA, _a.fromArray(s.axis).transformDirection(mq.chest.matrixWorld));
    } else if (s.type === 'barbell') {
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
      _c.fromArray(s.normal || [0, 0, 1]).transformDirection((s.of === 'head' ? mq.head : mq.chest).matrixWorld); // z 후보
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
      // 글자가 화면 밖으로 잘리지 않게
      const half = (this.labelW ||= this.label.offsetWidth) / 2 + 8;
      const x = Math.min(Math.max((p.x * 0.5 + 0.5) * w, half), w - half);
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
      for (const n of ['thumb', 'hd', 'palm']) if (x[n]) o[k][n] = y[n] ? lerpArr(x[n], y[n], t) : x[n];
      for (const n of ['roll', 'wrist']) if (x[n] !== undefined) o[k][n] = x[n] + ((y[n] ?? x[n]) - x[n]) * t;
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
const SHORT = 300; // 운동 중 화면처럼 이보다 낮은 칸에서는 첫 제목을 한 줄로 (demo.css .demo-short)

// 두 시점 사이를 각도·거리·높이로 나눠 이음 (보는 점에서 잰 자리). 곧장 이으면 앞에서 뒤로 넘어갈 때 카메라가 몸을 뚫고 지나감
function orbit(out, from, to, e) {
  const a = from.pos.clone().sub(from.tgt);
  const b = to.pos.clone().sub(to.tgt);
  const start = Math.atan2(a.x, a.z);
  const turn = Math.atan2(b.x, b.z) - start;
  const ang = start + Math.atan2(Math.sin(turn), Math.cos(turn)) * e; // 가까운 쪽으로 돎
  const mix = THREE.MathUtils.lerp;
  const r = mix(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z), e);
  return out.set(Math.sin(ang) * r, mix(a.y, b.y, e), Math.cos(ang) * r);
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
    scene.environmentIntensity = 0.3;

    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x101012, 0.22));
    const key = new THREE.SpotLight(0xffffff, 50, 16, 0.5, 0.7, 1.5);
    key.position.set(1.3, 5.6, 2.3);
    key.target.position.set(0, 0.9, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 2.5;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xffffff, 1.7);
    rim.position.set(-2.5, 3, -3.5);
    scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffe0e0, 0.9);
    rim2.position.set(3, 1.5, -2.5);
    scene.add(rim2);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({
        color: 0x060607, roughness: 0.85, metalness: 0, envMapIntensity: 0, transparent: true, alphaMap: floorFadeTexture(),
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    this.mats = makeMaterials();
    this.mq = new Mannequin();
    this.mq.grip = demo.grip || null;
    this.mq.targets = TARGETS[demo.id];
    scene.add(this.mq.group);
    this.loaded = false;
    this.container.classList.add('demo-loading');
    this.ready = this.mq.ready.then(() => {
      this.loaded = true;
      this.container.classList.remove('demo-loading');
      this.render();
    }, (e) => {
      console.error(e);
      this.container.classList.remove('demo-loading');
      if (!this.disposed) this.showError();
    });
    this.props = new Props(demo.prop, this.mats, scene);
    this.gear = (demo.gear || []).map((g) => makeGear(g, this.mats));
    this.gear.forEach((g) => scene.add(g.group));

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
    // 다른 앱에 갔다 오면 보고 있던 상태 그대로 (멈춰 뒀으면 멈춘 채로)
    this.onVis = () => {
      if (document.hidden) {
        if (this.running) { this.resume = true; this.pause(); }
      } else if (this.resume) { this.resume = false; this.play(); }
    };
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

  showError() {
    const el = document.createElement('div');
    el.className = 'demo-error';
    el.textContent = '마네킹을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.';
    this.container.appendChild(el);
  }

  onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 폴드·태블릿처럼 가로로 넓은 화면: 제목이 머리를 가리지 않게 인물을 조금 아래로
    const wide = w / h > 0.85;
    this.container.classList.toggle('demo-wide', wide);
    this.container.classList.toggle('demo-short', h < SHORT);
    this.camera.zoom = wide ? 0.94 : 1;
    if (wide) this.camera.setViewOffset(w, h, 0, -0.045 * h, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.demo.fit) this.fitCameras();
    if (this.stepIndex >= -1) this.tick(0); // 멈춘 채 화면 크기가 바뀌어도 (폴드를 펼 때) 카메라와 이름표가 제자리에
    this.render();
  }

  // 화면 비율에 맞춰 카메라 거리와 중심을 정함: 동작 내내 몸이 제목과 겹치지 않고 화면 안에 들어오게
  fitCameras() {
    const cam = this.camera;
    const keep = this.mq.pose;
    const all = ['headTop', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR', 'pelvis', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeTipL', 'toeTipR'];
    const wide = this.w / this.h > 0.85;
    const [plain, tagged] = this.h < SHORT ? [0.44, 0.32] : [wide ? 0.5 : 0.53, 0.46]; // 제목 아래 (꼬리표가 있으면 더 아래)
    this.fits = [-1, ...this.steps.keys()].map((i) => {
      const cs = this.cameraFor(i);
      const st = this.steps[Math.max(0, i)];
      const pts = [];
      const names = st.focus && i >= 0 ? st.focus : all; // focus: 이 부위만 크게 보여 줌
      const n = i < 0 ? 1 : 7;
      // ahead: 바로 다음 동작이 빨라서 카메라가 못 따라가는 단계는 다음 동작까지 들어오게 미리 넓게 잡음
      const runs = st.ahead && i >= 0 ? [st, this.steps[i + 1]] : [st];
      for (let k = 0; k < n * runs.length; k++) {
        const { kfs } = runs[Math.floor(k / n)];
        this.mq.apply(samplePose(kfs, ((k % n) / Math.max(1, n - 1)) * kfs[kfs.length - 1].t));
        for (const m of names) pts.push(this.mq.pts[m].clone());
        if (this.demo.prop?.type === 'barbell' && names === all) {
          const elbow = this.demo.prop.hold === 'elbow';
          const mid = this.mq.pts[elbow ? 'elbowL' : 'handL'].clone().add(this.mq.pts[elbow ? 'elbowR' : 'handR']).multiplyScalar(0.5);
          for (const e of [-0.72, 0.72]) for (const y of [-0.2, 0.2]) pts.push(mid.clone().add(new THREE.Vector3(e, y, 0)));
        }
      }
      const tgt = new THREE.Vector3(...cs.target);
      const dir = new THREE.Vector3(...cs.pos).sub(tgt);
      let dist = dir.length();
      dir.normalize();
      const right = new THREE.Vector3().crossVectors(UP, dir).normalize();
      const up = new THREE.Vector3().crossVectors(dir, right);
      const top = st.tag && i >= 0 ? tagged : plain;
      const box = { x0: -0.86, x1: 0.86, y0: -0.86, y1: top };
      const v = new THREE.Vector3();
      for (let it = 0; it < 7; it++) {
        cam.position.copy(tgt).addScaledVector(dir, dist);
        cam.lookAt(tgt);
        cam.updateMatrixWorld();
        const b = { x0: 9, x1: -9, y0: 9, y1: -9 };
        for (const p of pts) {
          v.copy(p).project(cam);
          b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y);
        }
        const k = Math.max((b.x1 - b.x0) / (box.x1 - box.x0), (b.y1 - b.y0) / (box.y1 - box.y0));
        const half = (dist * Math.tan((cam.fov / 2) * DEG)) / cam.zoom;
        tgt.addScaledVector(right, ((b.x0 + b.x1 - box.x0 - box.x1) / 2) * half * cam.aspect);
        tgt.addScaledVector(up, ((b.y0 + b.y1 - box.y0 - box.y1) / 2) * half);
        dist = THREE.MathUtils.clamp(dist * k, names === all ? 4.4 : 1.9, 9.5);
      }
      return { pos: tgt.clone().addScaledVector(dir, dist).toArray(), target: tgt.toArray(), drift: cs.drift ?? 0.06 };
    });
    if (keep) this.mq.apply(keep);
    if (this.stepIndex >= -1) {
      const f = this.fits[this.stepIndex + 1];
      this.camTo.pos.fromArray(f.pos);
      this.camTo.tgt.fromArray(f.target);
      if (this.camT >= 1 || this.stepIndex < 0) { this.camFrom.pos.copy(this.camTo.pos); this.camFrom.tgt.copy(this.camTo.tgt); }
      this.camPos.copy(this.camTo.pos);
      this.camTgt.copy(this.camTo.tgt);
    }
  }

  cameraFor(i) {
    return i === -1 ? this.demo.introCamera || this.cameraSpec(0) : this.cameraSpec(i);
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
    const cs = this.fits?.[i + 1] || this.cameraFor(i);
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
    this.gear.forEach((g) => g.update?.(this.mq));

    // 카메라: 인물 둘레를 돌며 부드럽게 이동 + 느린 드리프트
    this.camT = Math.min(1, this.camT + dt / 1.1);
    const e = EASE.inOut(this.camT);
    this.camTgt.lerpVectors(this.camFrom.tgt, this.camTo.tgt, e);
    orbit(this.camPos, this.camFrom, this.camTo, e).add(this.camTgt);
    const drift = Math.sin(this.time * 0.35) * this.camDrift;
    const p = this.camPos.clone().sub(this.camTgt).applyAxisAngle(UP, drift).add(this.camTgt);
    this.camera.position.copy(p);
    this.camera.lookAt(this.camTgt);
    this.camera.updateMatrixWorld();

    this.markers.forEach((m) => m.update(dt, this.camera, this.w || 1, this.h || 1));
    this.progressEl.style.width = `${(this.time / this.total) * 100}%`;
  }

  render() {
    if (this.disposed || !this.loaded) return;
    this.renderer.render(this.scene, this.camera);
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (this.loaded) { // 모델을 다 받은 뒤 처음부터 시작
      this.tick(dt * (this.speed || 1)); // speed: 느리게 보기 (0.5, 0.25)
      this.render();
    }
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
    this.gear.forEach((g) => g.dispose?.());
    this.scene.traverse((o) => {
      if (o.geometry && o.geometry !== SPHERE && !o.isSkinnedMesh) o.geometry.dispose();
    });
    Object.values(this.mats).forEach((m) => m.dispose());
    this.mq.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.container.innerHTML = '';
  }
}
