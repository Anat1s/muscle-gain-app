// 시연에 쓰는 운동 기구: 벤치, 케이블, 철봉, 머신 (단순한 도형을 조립)
// - makeGear(spec, mats): { group, update? } — update(mq)는 몸을 따라 움직이는 부품용
// - makeCable(spec, mats): 손에 쥐는 케이블 손잡이와 줄
// 좌표는 demos.js 와 같음 (미터, Y 위, 마네킹은 +Z)
import * as THREE from 'three';

const DEG = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);
const vec = (a) => new THREE.Vector3(...a);
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

// 모서리가 둥근 쿠션: 폭 w(x), 두께 h(y), 길이 d(z), 가운데가 원점
function pad(w, h, d, mat) {
  const b = Math.min(0.018, h * 0.35);
  const r = Math.min(0.05, w * 0.3, d * 0.3);
  const [x, z] = [w / 2 - b, d / 2 - b];
  const s = new THREE.Shape();
  s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r);
  s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z);
  s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -(h - 2 * b) / 2);
  g.rotateX(Math.PI / 2);
  return mesh(g, mat);
}
const box = (w, h, d, mat, p) => { const o = mesh(new THREE.BoxGeometry(w, h, d), mat); if (p) o.position.set(...p); return o; };
// 두 점을 잇는 막대
function rod(a, b, r, mat) {
  const o = mesh(new THREE.CylinderGeometry(r, r, 1, 16), mat);
  stretch(o, vec(a), vec(b));
  return o;
}
const _s = new THREE.Vector3();
function stretch(o, a, b) {
  _s.subVectors(b, a);
  const l = _s.length() || 1e-4;
  o.position.addVectors(a, b).multiplyScalar(0.5);
  o.scale.set(1, l, 1);
  o.quaternion.setFromUnitVectors(Y, _s.divideScalar(l));
}
// x축 방향 롤러 쿠션
function roller(r, len, mat) {
  const o = mesh(new THREE.CapsuleGeometry(r, len - r, 6, 20), mat);
  o.rotation.z = Math.PI / 2;
  return o;
}

const GEAR = {
  // 평벤치: 윗면 높이 h, 길이 방향 z (cross면 x)
  bench(s, m) {
    const g = new THREE.Group();
    const { h = 0.44, len = 1.2, w = 0.29 } = s;
    const top = pad(w, 0.075, len, m.pad);
    top.position.y = h - 0.0375;
    g.add(top, box(0.06, 0.04, len * 0.86, m.frame, [0, h - 0.095, 0]));
    for (const e of [1, -1]) {
      const z = e * len * 0.36;
      g.add(box(0.06, h - 0.13, 0.06, m.frame, [0, (h - 0.13) / 2 + 0.02, z]), box(0.42, 0.04, 0.07, m.frame, [0, 0.02, z]));
      for (const x of [1, -1]) g.add(box(0.03, 0.045, 0.075, m.trim, [x * 0.215, 0.0225, z]));
    }
    g.position.set(...(s.at || [0, 0, 0]));
    if (s.cross) g.rotation.y = Math.PI / 2;
    return { group: g };
  },
  // 등받이 의자: 등 기울기 pitch(음수 = 뒤로 기댐), 몸통 축이 지나는 점 root 기준으로 등에 딱 맞춤
  seat(s, m) {
    const g = new THREE.Group();
    const { h = 0.44, root, pitch, back = 0.145, len = 0.75, depth = 0.36, w = 0.29 } = s;
    const t = pitch * DEG;
    const at = (y, z) => [0, root[1] + y * Math.cos(t) - z * Math.sin(t), root[2] + y * Math.sin(t) + z * Math.cos(t)];
    const rest = pad(w, 0.07, len, m.pad);
    rest.position.set(...at(len / 2 + 0.06, -back - 0.03));
    rest.rotation.x = t + Math.PI / 2;
    const zs = root[2] + depth / 2 - 0.07;
    const seat = pad(w, 0.07, depth, m.pad);
    seat.position.set(0, h - 0.035, zs);
    const mid = at(len * 0.45, -back - 0.09);
    const foot = [0, 0.03, Math.min(mid[2], root[2] - 0.25)];
    g.add(rest, seat, box(0.06, h - 0.07, 0.06, m.frame, [0, (h - 0.07) / 2, zs]),
      box(0.06, 0.045, Math.abs(foot[2] - zs) + 0.3, m.frame, [0, 0.0225, (foot[2] + zs) / 2]),
      rod(foot, mid, 0.024, m.frame), box(0.44, 0.045, 0.07, m.frame, [0, 0.0225, foot[2] - 0.08]),
      box(0.44, 0.045, 0.07, m.frame, [0, 0.0225, zs + 0.12]));
    return { group: g };
  },
  // 케이블 기둥: at(바닥 위치), pulley(도르래 높이), 도르래 쪽 방향 dir
  tower(s, m) {
    const g = new THREE.Group();
    const [x, , z] = s.at;
    const H = 2.25;
    for (const e of [1, -1]) g.add(box(0.05, H, 0.07, m.frame, [e * 0.16, H / 2, 0]));
    g.add(box(0.37, 0.06, 0.09, m.frame, [0, H, 0]), box(0.5, 0.05, 0.5, m.frame, [0, 0.025, 0]));
    for (let i = 0; i < 11; i++) g.add(box(0.23, 0.045, 0.1, i === 5 ? m.trim : m.dark, [0, 0.1 + i * 0.05, 0]));
    g.add(rod([0.07, 0.1, 0], [0.07, H, 0], 0.008, m.metal), rod([-0.07, 0.1, 0], [-0.07, H, 0], 0.008, m.metal));
    const wheel = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 28), m.trim);
    wheel.rotation.z = Math.PI / 2;
    const ph = s.pulley - 0.0;
    wheel.position.set(0, ph, 0.13);
    g.add(wheel, box(0.05, 0.13, 0.17, m.frame, [0, ph + 0.03, 0.06]), box(0.33, 0.05, 0.05, m.frame, [0, ph + 0.03, 0]));
    if (s.reach) { // 머리 위로 뻗은 팔
      wheel.position.set(0, H - 0.05, s.reach);
      g.add(box(0.07, 0.07, s.reach + 0.06, m.frame, [0, H + 0.03, s.reach / 2]));
    }
    g.position.set(x, 0, z);
    g.rotation.y = (s.yaw || 0) * DEG;
    return { group: g };
  },
  // 철봉
  pullbar(s, m) {
    const g = new THREE.Group();
    const y = s.y;
    const bar = rod([-0.62, y, 0], [0.62, y, 0], 0.0155, m.metal);
    g.add(bar);
    for (const e of [1, -1]) {
      g.add(rod([e * 0.62, y, 0], [e * 0.62, y, -0.5], 0.026, m.frame), box(0.07, y + 0.05, 0.07, m.frame, [e * 0.62, (y + 0.05) / 2, -0.52]),
        box(0.08, 0.05, 1.0, m.frame, [e * 0.62, 0.025, -0.3]));
    }
    g.add(box(1.24, 0.06, 0.06, m.frame, [0, y, -0.52]), box(1.24, 0.05, 0.06, m.frame, [0, 0.025, -0.52]));
    return { group: g };
  },
  // 딥스 바: 높이 y, 좌우 간격 x, 앞뒤 길이
  dipbars(s, m) {
    const g = new THREE.Group();
    const { x, y } = s;
    for (const e of [1, -1]) {
      g.add(rod([e * x, y, -0.62], [e * x, y, 0.34], 0.0165, m.metal), box(0.06, y - 0.02, 0.06, m.frame, [e * x, (y - 0.02) / 2, -0.6]),
        box(0.07, 0.05, 0.95, m.frame, [e * x, 0.025, -0.3]));
      const cap = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 16), m.trim);
      cap.rotation.x = Math.PI / 2; cap.position.set(e * x, y, 0.345);
      g.add(cap);
    }
    g.add(box(x * 2, 0.06, 0.06, m.frame, [0, y * 0.6, -0.6]), box(x * 2, 0.05, 0.06, m.frame, [0, 0.025, -0.72]));
    return { group: g };
  },
  // 랫풀다운 좌석: 앉는 쿠션(높이 h) + 허벅지 롤러(roll: [y, z])
  stool(s, m) {
    const g = new THREE.Group();
    const { h, z = 0, roll, back } = s;
    const p = pad(0.34, 0.075, 0.38, m.pad);
    p.position.set(0, h - 0.0375, z);
    const r = roller(0.05, 0.5, m.pad);
    r.position.set(0, roll[0], roll[1]);
    g.add(p, r, box(0.07, h - 0.075, 0.07, m.frame, [0, (h - 0.075) / 2, z]), box(0.08, 0.05, back - z + 0.2, m.frame, [0, 0.05, (back + z) / 2]),
      box(0.5, 0.05, 0.07, m.frame, [0, 0.025, z - 0.14]), box(0.05, 0.05, back - roll[1], m.frame, [0, roll[0] + 0.02, (back + roll[1]) / 2]));
    return { group: g };
  },
  // 45도 레그프레스: 발판(발을 따라 움직임)과 레일. dir = 미는 방향, hip = 고관절 위치
  legpress(s, m) {
    const g = new THREE.Group();
    const d = vec([0, ...s.dir]).normalize();
    const n = new THREE.Vector3(0, -d.z, d.y); // 레일 아래쪽
    const hip = vec(s.hip);
    const tilt = Math.atan2(d.y, d.z);
    const at = (a, b, x = 0) => hip.clone().addScaledVector(d, a).addScaledVector(n, b).setX(x).toArray();
    for (const e of [1, -1]) {
      g.add(rod(at(0.18, 0.3, e * 0.3), at(1.32, 0.3, e * 0.3), 0.024, m.metal));
      const top = at(1.32, 0.3, e * 0.3);
      const low = at(0.18, 0.3, e * 0.3);
      g.add(box(0.06, top[1], 0.06, m.frame, [e * 0.3, top[1] / 2, top[2]]), box(0.06, low[1], 0.06, m.frame, [e * 0.3, low[1] / 2, low[2]]),
        box(0.07, 0.05, top[2] - low[2] + 0.7, m.frame, [e * 0.3, 0.025, (top[2] + low[2]) / 2 - 0.2]));
    }
    const top = at(1.32, 0.3);
    g.add(box(0.66, 0.06, 0.06, m.frame, top), box(0.66, 0.05, 0.07, m.frame, [0, 0.025, top[2]]));
    const sled = new THREE.Group();
    const plate = box(0.56, 0.46, 0.03, m.dark, [0, 0.03, 0.015]);
    sled.add(plate, box(0.5, 0.012, 0.004, m.trim, [0, 0.2, -0.002]), box(0.66, 0.07, 0.07, m.frame, [0, -0.26, 0.06]));
    for (const e of [1, -1]) {
      sled.add(box(0.05, 0.5, 0.05, m.frame, [e * 0.22, -0.02, 0.055]), rod([e * 0.3, -0.05, 0.1], [e * 0.52, -0.05, 0.1], 0.024, m.metal));
      for (let i = 0; i < 2; i++) {
        const w = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 40), i ? m.trim : m.plate || m.dark);
        w.rotation.z = Math.PI / 2; w.position.set(e * (0.37 + i * 0.045), -0.05, 0.1);
        sled.add(w);
      }
    }
    sled.rotation.x = -tilt;
    g.add(sled);
    const c = new THREE.Vector3();
    return {
      group: g,
      update(mq) { // 발바닥에 붙어서 움직임
        c.addVectors(mq.leg.L.an, mq.leg.R.an).multiplyScalar(0.5).setX(0);
        const a = c.sub(hip).dot(d) + 0.082;
        sled.position.copy(hip).addScaledVector(d, a).addScaledVector(n, -(s.lift ?? 0.05));
      },
    };
  },
  // 철봉에 걸친 수건 두 장: 손이 잡는 높이보다 아래까지 늘어짐
  towels(s, m) {
    const g = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.95 });
    for (const e of [1, -1]) {
      const pts = [[0.012, s.grip - 0.16], [0.012, s.grip], [0.017, s.y - 0.1], [0.021, s.y], [0, s.y + 0.021], [-0.021, s.y], [-0.017, s.y - 0.1], [-0.012, s.grip], [-0.014, s.grip - 0.11]]
        .map(([z, y]) => new THREE.Vector3(e * s.x, y, z));
      // 위쪽은 넓은 천, 손 쪽은 말아 쥔 모양
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const n = 60;
      const pos = [];
      const idx = [];
      const K = 10;
      for (let i = 0; i <= n; i++) {
        const p = curve.getPoint(i / n);
        const t = curve.getTangent(i / n);
        const k = Math.min(1, Math.abs(p.y - s.grip) / 0.22);
        const w = 0.016 + 0.034 * k * k; // 반폭
        const h = 0.011 - 0.005 * k;
        const nz = new THREE.Vector3(0, -t.z, t.y);
        for (let j = 0; j < K; j++) {
          const a = (j / K) * Math.PI * 2;
          pos.push(p.x + Math.cos(a) * w, p.y + nz.y * Math.sin(a) * h, p.z + nz.z * Math.sin(a) * h);
          if (i < n) { const [q, r] = [i * K + j, i * K + ((j + 1) % K)]; idx.push(q, r, q + K, r, r + K, q + K); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      cloth.side = THREE.DoubleSide;
      g.add(mesh(geo, cloth));
    }
    return { group: g, dispose: () => cloth.dispose() };
  },
  // 걷는 동작용 바닥 줄: 자세의 belt 값(m)만큼 뒤로 흘러감
  track(s, m) {
    const g = new THREE.Group();
    const bars = Array.from({ length: 9 }, () => { const o = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.004, 0.03), new THREE.MeshBasicMaterial({ color: 0x6d1216, transparent: true })); g.add(o); return o; });
    const gap = 0.3;
    return {
      group: g,
      update(mq) {
        const off = (((mq.pose.belt || 0) % gap) + gap) % gap;
        bars.forEach((o, i) => { const z = (i - 4) * gap - off + gap / 2; o.position.set(0, 0.002, z); o.material.opacity = 0.75 * Math.max(0, 1 - (z / 1.25) ** 2); });
      },
      dispose: () => bars.forEach((o) => o.material.dispose()),
    };
  },
  // 발판
  block(s, m) {
    const g = new THREE.Group();
    const { h, w = 0.52, d = 0.26, at } = s;
    const o = pad(w, h, d, m.dark);
    o.position.set(at[0], h / 2, at[2]);
    g.add(o, box(w * 0.94, 0.008, 0.02, m.trim, [at[0], h - 0.002, at[2] + d / 2 - 0.05]));
    return { group: g };
  },
  // 시티드 로우: 앉는 쿠션 + 발판
  rower(s, m) {
    const g = new THREE.Group();
    const { h, foot } = s;
    const p = pad(0.36, 0.08, 0.5, m.pad);
    p.position.set(0, h - 0.04, 0.02);
    g.add(p, box(0.07, h - 0.08, 0.07, m.frame, [0, (h - 0.08) / 2, -0.1]), box(0.09, 0.05, 1.5, m.frame, [0, 0.05, 0.55]),
      box(0.5, 0.05, 0.07, m.frame, [0, 0.025, -0.16]));
    for (const e of [1, -1]) {
      const f = box(0.15, 0.3, 0.025, m.dark, [e * 0.13, foot[1], foot[2]]);
      f.rotation.x = foot[3] * DEG;
      g.add(f, rod([e * 0.13, foot[1] - 0.03, foot[2] + 0.02], [0, 0.07, foot[2] + 0.1], 0.02, m.frame));
    }
    return { group: g };
  },
  // 45도 백 익스텐션: hip(고관절 위치)과 ankle(발목 위치)에 맞춤
  hyper(s, m) {
    const g = new THREE.Group();
    const hip = vec([0, s.hip[1], s.hip[2]]);
    const an = vec([0, s.ankle[1], s.ankle[2]]);
    const d = hip.clone().sub(an).normalize(); // 다리 방향 (발목 → 고관절)
    const f = new THREE.Vector3(0, -d.z, d.y); // 몸 앞쪽
    const at = (o, a, b) => o.clone().addScaledVector(d, a).addScaledVector(f, b);
    const ang = Math.atan2(d.z, d.y);
    for (const e of [1, -1]) {
      const p = pad(0.17, 0.09, 0.26, m.pad);
      p.position.copy(at(hip, -0.21, 0.185));
      p.position.x = e * 0.1;
      p.rotation.x = ang - Math.PI / 2;
      g.add(p);
    }
    const r = roller(0.045, 0.4, m.pad);
    r.position.copy(at(an, 0.09, -0.115));
    const plate = box(0.42, 0.025, 0.3, m.dark);
    plate.position.copy(at(an, -0.098, 0.06));
    plate.rotation.x = ang;
    const a = at(hip, -0.24, 0.27).toArray();
    const b = at(an, -0.13, 0.27).toArray();
    g.add(r, plate, rod(a, b, 0.03, m.frame), rod(a, [0, 0.03, a[2] + 0.12], 0.03, m.frame), rod(b, [0, 0.03, b[2] - 0.12], 0.03, m.frame),
      box(0.07, 0.05, Math.abs(a[2] - b[2]) + 0.5, m.frame, [0, 0.025, (a[2] + b[2]) / 2]),
      box(0.55, 0.05, 0.07, m.frame, [0, 0.025, a[2] + 0.2]), box(0.55, 0.05, 0.07, m.frame, [0, 0.025, b[2] - 0.2]));
    for (const e of [1, -1]) {
      g.add(rod(at(an, 0.09, -0.115).setX(e * 0.22).toArray(), at(an, 0.02, 0.2).setX(e * 0.22).toArray(), 0.014, m.frame));
      g.add(rod(at(hip, -0.24, 0.25).setX(e * 0.13).toArray(), at(hip, -0.06, 0.29).setX(e * 0.27).toArray(), 0.015, m.metal));
    }
    g.add(rod(at(an, 0.02, 0.2).setX(0.22).toArray(), at(an, 0.02, 0.2).setX(-0.22).toArray(), 0.014, m.frame));
    return { group: g };
  },
  // 레그 익스텐션·컬의 움직이는 팔: 무릎 축에서 발목 롤러까지. side = 롤러가 닿는 쪽(정강이 앞 1, 뒤 -1)
  lever(s, m) {
    const g = new THREE.Group();
    const r = roller(0.045, 0.36, m.pad);
    const arms = [1, -1].map(() => mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 14), m.frame));
    const hubs = [1, -1].map(() => { const h = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 28), m.trim); h.rotation.z = Math.PI / 2; return h; });
    const posts = [1, -1].map(() => mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 14), m.frame));
    g.add(r, ...arms, ...hubs, ...posts);
    const [k, a, d, n, p, q] = Array.from({ length: 6 }, () => new THREE.Vector3());
    return {
      group: g,
      update(mq) {
        k.copy(mq.leg.L.kn).setX(0);
        a.copy(mq.leg.L.an).setX(0);
        d.subVectors(a, k).normalize();
        n.set(0, d.z, -d.y).multiplyScalar(s.side); // 정강이 앞쪽(+)/뒤쪽(-)
        p.copy(a).addScaledVector(d, -0.07).addScaledVector(n, s.gap ?? 0.1);
        r.position.copy(p);
        [1, -1].forEach((e, i) => {
          stretch(arms[i], q.copy(k).setX(e * 0.24), _t.copy(p).setX(e * 0.2));
          hubs[i].position.copy(k).setX(e * 0.255);
          stretch(posts[i], q.copy(k).setX(e * 0.255), _t.set(e * 0.255, 0.03, k.z + (s.foot ?? 0)));
        });
      },
    };
  },
  // 손잡이: 좌우 대칭 막대 (a → b)
  handles(s, m) {
    const g = new THREE.Group();
    for (const e of [1, -1]) {
      const [a, b, c] = [s.a, s.b, s.to].map((p) => p && [p[0] * e, p[1], p[2]]);
      g.add(rod(a, b, 0.014, m.metal));
      if (c) g.add(rod(a, c, 0.014, m.frame));
    }
    return { group: g };
  },
};
const _t = new THREE.Vector3();
export const makeGear = (spec, mats) => GEAR[spec.type](spec, mats);

// ---------- 케이블 손잡이 ----------
// spec: { kind: 'bar' | 'rope' | 'v' | 'single', from: 도르래 줄이 나오는 점, len }
export function makeCable(spec, m) {
  const g = new THREE.Group();
  const line = (r, mat) => { const o = mesh(new THREE.CylinderGeometry(r, r, 1, 10), mat); g.add(o); return o; };
  const from = vec(spec.from);
  const single = spec.kind === 'single';
  const cables = (single ? [1, -1] : [1]).map(() => line(0.0045, m.metal));
  const rings = cables.map(() => { const o = mesh(new THREE.SphereGeometry(0.014, 14, 10), m.metal); g.add(o); return o; });
  const grips = [];
  const straps = [];
  if (spec.kind === 'bar') {
    grips.push(line(0.0145, m.metal));
    for (let i = 0; i < 2; i++) { const o = mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.02, 18), m.rubber); g.add(o); straps.push(o); }
  } else {
    for (let i = 0; i < 2; i++) {
      grips.push(line(spec.kind === 'rope' ? 0.015 : 0.0155, m.rubber));
      const n = spec.kind === 'rope' ? 1 : 2;
      straps.push(Array.from({ length: n }, () => line(spec.kind === 'rope' ? 0.012 : 0.006, spec.kind === 'rope' ? m.rubber : m.metal)));
      if (spec.kind === 'rope') { const o = mesh(new THREE.SphereGeometry(0.026, 16, 12), m.rubber); g.add(o); straps[i].push(o); }
    }
  }
  const [mid, dir, a, b, x, ring] = Array.from({ length: 6 }, () => new THREE.Vector3());
  return {
    group: g,
    update(mq) {
      const H = [mq.pts.handL, mq.pts.handR];
      mid.addVectors(H[0], H[1]).multiplyScalar(0.5);
      dir.subVectors(from, mid).normalize();
      if (spec.kind === 'bar') {
        x.subVectors(H[0], H[1]).normalize();
        const l = spec.len / 2;
        stretch(grips[0], a.copy(mid).addScaledVector(x, l), b.copy(mid).addScaledVector(x, -l));
        straps.forEach((o, i) => { o.position.copy(i ? b : a); o.quaternion.copy(grips[0].quaternion); });
        rings[0].position.copy(ring.copy(mid).addScaledVector(dir, 0.035));
        stretch(cables[0], ring, from);
        return;
      }
      ring.copy(mid).addScaledVector(dir, spec.ring ?? 0.2);
      ['L', 'R'].forEach((s, i) => {
        const f = mq.arm[s].f;
        if (single) {
          x.copy(from); if (i) x.x *= -1;
          dir.subVectors(x, H[i]).normalize();
          ring.copy(H[i]).addScaledVector(dir, 0.12);
          rings[i].position.copy(ring);
          stretch(cables[i], ring, x);
        }
        const up = spec.near ?? 1; // 줄이 이어지는 쪽: 엄지 쪽 1, 새끼손가락 쪽 -1
        const l = spec.kind === 'rope' ? 0.07 : 0.062;
        a.copy(H[i]).addScaledVector(f, l * up);
        b.copy(H[i]).addScaledVector(f, -l * up);
        stretch(grips[i], a, b);
        stretch(straps[i][0], a, ring);
        if (spec.kind === 'rope') straps[i][1].position.copy(b); else stretch(straps[i][1], b, ring);
      });
      if (!single) { rings[0].position.copy(ring); stretch(cables[0], ring, from); }
    },
  };
}
