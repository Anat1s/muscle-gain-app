// 폰을 세워 둔 자리에서 본 3D 마네킹: 촬영 방향 안내와, 내 영상 옆에 나란히 보는 바른 자세
import * as THREE from 'three';
import { DemoPlayer } from './engine.js';
import { analyzeForm } from '../pose/form.js';
import { J } from '../pose/joints.js';

const UP = new THREE.Vector3(0, 1, 0);
const NAMES = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toe', 'heel', 'ear'];

export class GuideView extends DemoPlayer {
  // view: 'side' | 'front' | 'back', turn: 옆에서 앞쪽으로 조금 돌려 보는 각도(도)
  constructor(el, demo, { view = 'side', turn = 0 } = {}) {
    super(el, { ...demo, fit: false, intro: false, introCamera: null, camera: null, steps: demo.steps.map((s) => ({ ...s, title: '', sub: '', tag: '', markers: [], camera: null })) });
    el.classList.add('demo-guide');
    // 옆에서 보면 원판이 몸을 가려서 비쳐 보이게
    if (demo.prop?.type === 'barbell') for (const m of [this.mats.plate, this.mats.plateRed]) Object.assign(m, { transparent: true, opacity: 0.26, depthWrite: false });
    this.want = [view, turn];
    // 관절 위치는 모델을 받은 뒤에야 알 수 있음
    this.ready = this.ready.then(() => {
      if (this.disposed || !this.loaded) return;
      this.guide = true;
      this.turnTo(...this.want);
    });
  }

  // 보는 방향. 한 팔·한 다리 운동은 일하는 쪽이 보이는 옆에서 봄
  turnTo(view, turn = 0) {
    this.want = [view, turn];
    if (!this.guide) return;
    const work = this.scan().X;
    const sg = work && (work.armOnly || work.legOnly) === 'R' ? -1 : 1;
    // front: 가슴이 앞(+Z)이 아닌 곳을 보는 시연에서 그 방향 (옆으로 누운 사이드 플랭크)
    const yaw = view === 'side' ? sg * (90 - turn) : (this.demo.front || 0) + (view === 'back' ? 180 : 0);
    this.dir = new THREE.Vector3(Math.sin((yaw * Math.PI) / 180), 0.06, Math.cos((yaw * Math.PI) / 180)).normalize();
    this.faces = view === 'side' ? -sg : 0; // 화면에서 바라보는 쪽 (왼쪽 -1)
    this.fitAll();
  }

  // 시연의 관절 위치를 영상처럼 뽑아서 한 번(시작 a → 힘쓰는 끝 m → 돌아옴 b)이 언제인지 찾음
  scan() {
    if (this.beats) return this.beats;
    const FPS = 12;
    const frames = [];
    const n = Math.floor(this.total * FPS);
    const v = new THREE.Vector3();
    for (let k = 0; k < n * 2; k++) {
      const at = (k % n) / FPS;
      this.poseAt(at);
      const { M, pts } = this.mq;
      const put = (name, x, y, z) => { v.set(x, y, z).applyMatrix4(M[name]); return [v.x, v.y, v.z]; };
      const o = { nose: put('head', 0, 0.06, 0.11) };
      for (const [s, sg] of [['L', 1], ['R', -1]]) {
        Object.assign(o, { [`ear${s}`]: put('head', sg * 0.075, 0.07, 0), [`shoulder${s}`]: put(`shH${s}`, 0, 0, 0), [`elbow${s}`]: put(`elH${s}`, 0, 0, 0), [`wrist${s}`]: put(`hand${s}`, 0, 0, 0), [`hip${s}`]: put(`hipH${s}`, 0, 0, 0), [`knee${s}`]: put(`knH${s}`, 0, 0, 0), [`ankle${s}`]: put(`ft${s}`, 0, 0, 0), [`heel${s}`]: put(`ft${s}`, 0, -0.06, -0.045), [`toe${s}`]: pts[`toeTip${s}`].toArray() });
      }
      frames.push({ at, t: k / FPS, o });
    }
    const make = (side) => frames.map(({ at, t, o }) => {
      const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.1, z: 0, v: 0.9 }));
      const world = lm.map(() => ({ x: 0, y: 0, z: 0 }));
      for (const [name, [X, Y, Z]] of Object.entries(o)) {
        const [x, z] = side ? [-Z, -X] : [X, -Z];
        lm[J[name]] = { x: 0.5 + x / 2.3, y: 0.96 - Y / 2.3, z: z / 2.3, v: 0.95 };
        world[J[name]] = { x, y: -Y, z };
      }
      return { at, t, aspect: 1, lm, world };
    });
    this.boxes = frames.map((f) => f.o);
    let res = analyzeForm(this.demo.id, make(true));
    if (!res.reps?.length) res = analyzeForm(this.demo.id, make(false));
    this.beats = res;
    return res;
  }

  poseAt(at) {
    this.time = at % this.total;
    this.camT = 1;
    this.tick(0);
    this.mq.group.updateMatrixWorld(true);
  }

  // 동작 내내 몸 전체가 들어오게
  fitAll() {
    const cam = this.camera;
    if (!this.w) return;
    cam.fov = 22;
    cam.zoom = 1;
    cam.clearViewOffset();
    const right = new THREE.Vector3().crossVectors(UP, this.dir).normalize();
    const up = new THREE.Vector3().crossVectors(this.dir, right);
    const pts = this.boxes.flatMap((o) => Object.values(o).map((p) => new THREE.Vector3(...p)));
    const plate = this.demo.prop?.type === 'barbell' ? this.boxes.map((o) => new THREE.Vector3(...o.wristL).add(new THREE.Vector3(...o.wristR)).multiplyScalar(0.5)) : [];
    const span = (axis) => { const a = pts.map((p) => p.dot(axis)); const c = plate.map((p) => p.dot(axis)); return [Math.min(...a, ...c.map((v) => v - 0.1)), Math.max(...a, ...c.map((v) => v + 0.1))]; };
    const [x0, x1] = span(right);
    const [y0, y1] = span(up);
    const [w, h] = [x1 - x0 + 0.5, y1 - y0 + 0.36];
    const half = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max(h / 2 / half, w / 2 / (half * cam.aspect)) + 0.4;
    const mid = right.clone().multiplyScalar((x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2 + 0.05);
    this.fits = [-1, ...this.steps.keys()].map(() => ({ pos: mid.clone().addScaledVector(this.dir, dist).toArray(), target: mid.toArray(), drift: 0 }));
    const f = this.fits[0];
    for (const c of [this.camTo, this.camFrom]) { c.pos.fromArray(f.pos); c.tgt.fromArray(f.target); }
    this.camPos.fromArray(f.pos);
    this.camTgt.fromArray(f.target);
    this.camDrift = 0;
    cam.updateProjectionMatrix();
    this.tick(0);
    this.render();
  }

  onResize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.guide) this.fitAll();
  }
}
