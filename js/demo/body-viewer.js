// 몸만 보여 주는 3D 화면 (근육 지도, 몸 성장)
// - 옆으로 밀면 몸이 돌아가고, 근육을 누르면 어느 근육인지 알려 줌
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/three/addons/RoomEnvironment.js';
import { Mannequin } from './mannequin.js';
import { MUSCLE_IDS } from './muscles.js';
import { BASE_POSE } from './engine.js';

// 겨드랑이와 옆구리가 보이게 팔을 조금 벌린 자세
const POSE = {
  ...BASE_POSE,
  handL: { space: 'hang', p: [0.17, -0.52, 0.02], pole: [0.3, -0.2, -1] },
  handR: { space: 'hang', p: [-0.17, -0.52, 0.02], pole: [-0.3, -0.2, -1] },
};
const EYE = 1.02; // 카메라가 보는 높이

export class BodyViewer {
  constructor(el, { slim = false, plain = false, onPick = null, yaw = 0.35, spin = true } = {}) {
    this.el = el;
    this.onPick = onPick;
    this.yaw = yaw;
    this.vel = 0;
    this.spin = spin; // 손대기 전까지 천천히 돌아감
    this.levels = {};
    this.slimNow = 0;
    this.slimTo = 0;
    this.dirty = true;
    el.classList.add('body-view', 'demo-loading');

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(r.domElement);

    const scene = (this.scene = new THREE.Scene());
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = this.env;
    scene.environmentIntensity = 0.42;
    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x16161a, 0.35));
    const key = new THREE.SpotLight(0xffffff, 44, 16, 0.5, 0.7, 1.5);
    key.position.set(1.2, 4.8, 3.2);
    key.target.position.set(0, 0.9, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.012;
    scene.add(key, key.target);
    for (const [c, i, p] of [[0xffffff, 1.5, [-2.5, 3, -3.5]], [0xffe0e0, 0.8, [3, 1.5, -2.5]]]) {
      const l = new THREE.DirectionalLight(c, i);
      l.position.set(...p);
      scene.add(l);
    }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.ShadowMaterial({ opacity: 0.5 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    this.turn = new THREE.Group(); // 카메라 대신 몸을 돌려서 빛은 늘 앞에서 비침
    scene.add(this.turn);
    this.mq = new Mannequin({ slim, plain });
    this.turn.add(this.mq.group);
    this.mq.apply(POSE);
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);

    this.ready = this.mq.ready.then(() => {
      if (this.dead) return;
      el.classList.remove('demo-loading');
      this.setLevels(this.levels);
      this.mq.setSlim(this.slimNow);
      this.dirty = true;
    }, (e) => {
      console.error(e);
      if (this.dead) return;
      el.classList.remove('demo-loading');
      el.insertAdjacentHTML('beforeend', '<p class="demo-error">마네킹을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>');
    });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.bindTouch(r.domElement);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    // 키 전체(약 1.9m)와 팔 너비(약 1.1m)가 다 들어오는 거리
    const half = Math.tan((cam.fov / 2) * (Math.PI / 180));
    const d = Math.max(0.985 / half, 0.6 / (half * cam.aspect)) + 0.25;
    cam.position.set(0, EYE + 0.12, d);
    cam.lookAt(0, EYE - 0.09, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.dirty = true;
  }

  // 옆으로 밀면 돌리고, 위아래로 밀면 화면이 넘어감(css touch-action: pan-y). 짧게 누르면 근육 고르기
  bindTouch(c) {
    let start = null;
    c.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, moved: false };
      this.vel = 0;
      this.held = true;
      try { c.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 터치 */ }
    });
    c.addEventListener('pointermove', (e) => {
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) start.moved = true;
      const dx = e.clientX - start.lx;
      start.lx = e.clientX;
      if (!start.moved || !dx) return;
      this.spin = false;
      this.yaw += dx * 0.011;
      this.vel = dx * 0.011;
      this.dirty = true;
    });
    const end = (e) => {
      if (start && !start.moved && e.type === 'pointerup' && performance.now() - start.t < 500) this.tap(e);
      start = null;
      this.held = false;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  tap(e) {
    const b = this.renderer.domElement.getBoundingClientRect();
    const id = this.muscleAt(e.clientX - b.left, e.clientY - b.top);
    this.spin = false;
    if (id) this.pick(id);
    this.onPick?.(id);
  }

  // 화면 위치에서 가장 앞에 있는 근육. 손가락이 조금 빗나가도 되게 가까운 정점으로 찾음
  muscleAt(x, y, reach = 16) {
    const { mq } = this;
    if (!mq.muscleIds || !mq.meshes.length) return null;
    this.turn.updateMatrixWorld(true);
    if (!this.points) {
      const v = new THREE.Vector3();
      this.points = mq.meshes.map((m) => {
        const n = m.geometry.attributes.position.count;
        const out = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) m.getVertexPosition(i, v).toArray(out, i * 3);
        return out;
      });
    }
    const M = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.turn.matrixWorld).elements;
    let front = Infinity;
    const hits = [];
    let from = 0;
    for (const p of this.points) {
      for (let i = 0; i < p.length; i += 3) {
        const [a, b, c] = [p[i], p[i + 1], p[i + 2]];
        const w = M[3] * a + M[7] * b + M[11] * c + M[15];
        const d = Math.hypot(((M[0] * a + M[4] * b + M[8] * c + M[12]) / w * 0.5 + 0.5) * this.w - x, (0.5 - (M[1] * a + M[5] * b + M[9] * c + M[13]) / w * 0.5) * this.h - y);
        if (d > reach) continue;
        hits.push([d, w, mq.muscleIds[from + i / 3]]);
        if (d < 7) front = Math.min(front, w);
      }
      from += p.length / 3;
    }
    if (front === Infinity) hits.forEach((h) => { front = Math.min(front, h[1]); });
    // 맨 앞 표면(3.5cm 이내)에서 근육별로 가장 가까운 것
    const near = hits.filter((h) => h[1] < front + 0.035 && h[2]).sort((a, b) => a[0] - b[0])[0];
    return near ? MUSCLE_IDS[near[2]] : null;
  }

  // 근육별 진하기 (0~1)
  setLevels(levels) {
    this.levels = levels;
    if (this.mq.meshes.length) this.mq.setLevels(levels);
    this.dirty = true;
  }

  // 고른 근육을 잠깐 밝게
  pick(id) {
    this.mq.setLevels({ [id]: 1 }, 'aPick');
    this.pickAt = performance.now();
  }

  setSlim(v, { animate = false } = {}) {
    this.slimTo = v;
    if (!animate) { this.slimNow = v; this.mq.setSlim(v); }
    this.points = null;
    this.dirty = true;
  }

  face(yaw) {
    this.spin = false;
    this.vel = 0;
    // 가까운 쪽으로 돌아가게
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yawTo = this.yaw + d;
  }

  loop(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (document.hidden || !this.mq.meshes.length) return;
    if (this.held) this.yawTo = null;
    else if (this.yawTo != null) {
      const d = this.yawTo - this.yaw;
      this.yaw += d * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.002) this.yawTo = null;
      this.dirty = true;
    } else if (this.spin) { this.yaw += dt * 0.35; this.dirty = true; } else if (Math.abs(this.vel) > 0.0004) {
      this.yaw += this.vel;
      this.vel *= Math.exp(-dt * 4);
      this.dirty = true;
    }
    if (Math.abs(this.slimNow - this.slimTo) > 0.001) {
      this.slimNow += (this.slimTo - this.slimNow) * Math.min(1, dt * 2.6);
      if (Math.abs(this.slimNow - this.slimTo) <= 0.001) this.slimNow = this.slimTo;
      this.mq.setSlim(this.slimNow);
      this.dirty = true;
    }
    if (this.pickAt) {
      const t = (now - this.pickAt) / 900;
      const v = t >= 1 ? 0 : 0.34 * Math.sin(Math.PI * Math.min(1, t)) ** 2;
      Object.values(this.mq.mats).forEach((m) => { m.userData.pick.value = v; });
      if (t >= 1) this.pickAt = 0;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.turn.rotation.y = this.yaw;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.scene.traverse((o) => { if (o.geometry && !o.isSkinnedMesh) o.geometry.dispose(); });
    this.mq.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.el.innerHTML = '';
  }
}
