// 옆모습 윤곽선으로 등이 둥글게 말린 정도 어림하기 (관절 위치만으로는 알 수 없어서 몸 윤곽을 씀)
import { J } from './joints.js';
import { facing } from './posture.js';
import { indexAt } from './form-view.js';

const inside = (m, a, x, y) => {
  const [i, j] = [Math.floor((x / a) * m.w), Math.floor(y * m.h)];
  return i >= 0 && j >= 0 && i < m.w && j < m.h && m.data[j * m.w + i] > 0.5;
};
// 돌려주는 값: { v: 활처럼 휜 높이 / 등 길이 (곧으면 0 근처, 말리면 +), pts: 등 윤곽, chord: [아래, 위] } 못 재면 null
export function backCurve(f, dir = 0) {
  if (!f?.mask) return null;
  const d = dir || facing(f);
  const pick = (n) => { const [l, r] = [f.lm[J[`${n}L`]], f.lm[J[`${n}R`]]]; return l.v >= r.v ? l : r; };
  const [s, h] = [pick('shoulder'), pick('hip')];
  const L = Math.hypot(s.x - h.x, s.y - h.y);
  if (L < 0.08) return null;
  const u = [(s.x - h.x) / L, (s.y - h.y) / L];
  const n = [d * u[1], -d * u[0]]; // 등 쪽
  const pts = [];
  for (let k = 0.1; k <= 0.96; k += 0.05) {
    const [x, y] = [h.x + u[0] * L * k, h.y + u[1] * L * k];
    let r = 0;
    if (!inside(f.mask, f.aspect, x, y)) continue;
    while (r < 0.9 && inside(f.mask, f.aspect, x + n[0] * L * (r + 0.01), y + n[1] * L * (r + 0.01))) r += 0.01;
    if (r >= 0.89) return null; // 뒤에 다른 것이 붙어 있음
    pts.push({ k, r, x: x + n[0] * L * r, y: y + n[1] * L * r });
  }
  if (pts.length < 14) return null;
  const mean = (l) => ({ k: l.reduce((a, q) => a + q.k, 0) / l.length, r: l.reduce((a, q) => a + q.r, 0) / l.length, x: l.reduce((a, q) => a + q.x, 0) / l.length, y: l.reduce((a, q) => a + q.y, 0) / l.length });
  const [a, b] = [mean(pts.slice(1, 4)), mean(pts.slice(-3))];
  const over = pts.slice(3, -2).map((q) => q.r - (a.r + ((b.r - a.r) * (q.k - a.k)) / (b.k - a.k)));
  // 한 점이 아니라 가운데 여러 점의 평균으로 (옷 주름에 덜 흔들리게)
  const top = [...over].sort((p, q) => q - p).slice(0, 5);
  return { v: top.reduce((p, q) => p + q, 0) / top.length / (b.k - a.k), pts, chord: [a, b] };
}

// 등을 볼 장면: 횟수마다 팔을 편 채 가장 많이 숙인 때 (팔을 당기면 팔꿈치가 등 윤곽을 가림)
export function backMoments(res, max = 8) {
  if (!res.X || !res.spec.checks?.includes('round') || res.view !== 'side') return [];
  const { M } = res.X;
  const reps = res.reps.length > max ? res.reps.filter((_, i) => i % Math.ceil(res.reps.length / max) === 0) : res.reps;
  return reps.flatMap((r) => {
    let best = -1;
    for (let i = r.a; i <= r.b; i++) if (!(M.elbow?.[i] < 135) && (best < 0 || M.trunk[i] > M.trunk[best])) best = i;
    return best < 0 || M.trunk[best] < 20 ? [] : [res.frames[best].t];
  });
}
// 잰 값(backs)을 판정에 쓰는 표로: 시각이 가장 가까운 장면 자리에 넣음
export function backSeries(frames, backs) {
  const out = new Array(frames.length).fill(NaN);
  for (const b of backs) out[indexAt(frames, b.t)] = b.v;
  return out;
}
