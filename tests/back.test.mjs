import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeForm } from '../js/pose/form.js';
import { backCurve, backMoments } from '../js/pose/back.js';
import { ghostOf } from '../js/pose/form-view.js';
import { J } from '../js/pose/joints.js';
import { sideMan, clip } from './figure.mjs';

// 몸통 윤곽: 엉덩이에서 어깨까지 굵기 thick 인 띠. bow 만큼 등 쪽으로 둥글게 휨 (몸통 길이 = 1)
function withMask(f, { bow = 0, thick = 0.22, wall = false, w = 320, h = 200 } = {}) {
  const s = f.lm[J.shoulderR];
  const p = f.lm[J.hipR];
  const L = Math.hypot(s.x - p.x, s.y - p.y);
  const u = [(s.x - p.x) / L, (s.y - p.y) / L];
  const n = [u[1], -u[0]]; // 오른쪽을 보고 숙인 사람의 등 쪽
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [x, y] = [((i + 0.5) / w) * f.aspect - p.x, (j + 0.5) / h - p.y];
    const k = (x * u[0] + y * u[1]) / L;
    const r = (x * n[0] + y * n[1]) / L;
    const top = thick + bow * Math.sin(Math.PI * Math.max(0, Math.min(1, k)));
    if (k > -0.1 && k < 1.1 && r > -thick && r < (wall ? 3 : top)) data[j * w + i] = 1;
  }
  return { ...f, mask: { w, h, data } };
}
const hinge = (trunk = 65) => sideMan({ thigh: 20, trunk, arm: trunk, noise: 0 });

test('곧은 등은 0 근처, 말린 등은 큰 값', () => {
  const flat = backCurve(withMask(hinge()));
  const mid = backCurve(withMask(hinge(), { bow: 0.08 }));
  const bent = backCurve(withMask(hinge(), { bow: 0.16 }));
  assert.ok(Math.abs(flat.v) < 0.02, `곧은 등 ${flat.v}`);
  assert.ok(mid.v > 0.04 && mid.v < bent.v, `${mid.v} ${bent.v}`);
  assert.ok(bent.v > 0.1, `말린 등 ${bent.v}`);
});
test('못 재는 경우는 null: 윤곽 없음, 뒤에 벽이나 기구가 붙음, 몸이 너무 작음', () => {
  assert.equal(backCurve(null), null);
  assert.equal(backCurve(hinge()), null);
  assert.equal(backCurve(withMask(hinge(), { wall: true })), null);
  const far = hinge();
  far.lm.forEach((p) => { p.x = 0.8 + (p.x - 0.8) * 0.2; p.y = 0.5 + (p.y - 0.5) * 0.2; });
  assert.equal(backCurve(withMask(far)), null);
});
test('루마니안 데드리프트: 가장 숙인 장면을 골라 재고, 두 번 넘게 말리면 알려 줌', () => {
  const pose = (k) => sideMan({ shin: 0, thigh: 6 + 34 * k, trunk: 4 + 68 * k, arm: 4 + 60 * k, elbow: 8 });
  const frames = clip(pose, { reps: 4 });
  const first = analyzeForm('romanian-deadlift', frames);
  assert.ok(!first.checked.includes('round'), '재지 않았으면 봤다고 하지 않음');
  const at = backMoments(first);
  assert.equal(at.length, 4);
  first.reps.forEach((r, i) => assert.ok(Math.abs(at[i] - r.tm) < 0.3, `${at[i]} ${r.tm}`));
  const chord = [{ x: 0.7, y: 0.5 }, { x: 0.9, y: 0.4 }];
  const pts = [{ x: 0.7, y: 0.5 }, { x: 0.78, y: 0.41 }, { x: 0.9, y: 0.4 }];
  const res = analyzeForm('romanian-deadlift', frames, { backs: at.map((t, i) => ({ t, v: i < 2 ? 0.02 : 0.11, pts, chord })) });
  const issue = res.issues.find((x) => x.id === 'round');
  assert.deepEqual(issue.reps, [2, 3]);
  const g = ghostOf(res, issue);
  assert.deepEqual(g.lines, [chord]);
  assert.equal(g.arrow[0], pts[1], '가장 솟은 곳에서 시작');
  assert.ok(analyzeForm('romanian-deadlift', frames, { backs: at.map((t) => ({ t, v: 0.03, pts, chord })) }).checked.includes('round'));
});
test('등을 볼 필요가 없는 운동은 재지 않음', () => {
  assert.deepEqual(backMoments(analyzeForm('back-squat', clip((k) => sideMan({ shin: 24 * k, thigh: 88 * k, trunk: 4 + 34 * k, arm: 40, elbow: 120 })))), []);
});

test('횟수가 없거나 자동으로 보지 않는 운동은 등을 볼 장면도 없음', () => {
  assert.deepEqual(backMoments(analyzeForm('farmers-carry', clip(() => sideMan(), { reps: 1 }))), []);
  assert.deepEqual(backMoments(analyzeForm('deadlift', [])), []);
});
