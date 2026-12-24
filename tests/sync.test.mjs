import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeForm } from '../js/pose/form.js';
import { makeSync } from '../js/pose/sync.js';
import { sideMan, proneMan, clip } from './figure.mjs';

const squat = (deep = 88) => (k) => sideMan({ shin: 24 * k, thigh: deep * k, trunk: 4 + 34 * k, arm: 40, elbow: 120 });
// 시연: 한 바퀴 3초를 두 번 이어서 뽑은 것 (at 은 한 바퀴 안의 시각)
const demoOf = (pose, total = 3) => { const f = clip(pose, { reps: 2, lead: 0, down: 1, hold: 0.2, up: 1, rest: 0.8 }); return analyzeForm('back-squat', f.map((x) => ({ ...x, at: x.t % total }))); };

test('내 동작의 시작·가장 앉은 때·일어선 때가 시연의 같은 순간과 맞음', () => {
  const mine = analyzeForm('back-squat', clip(squat(60), { reps: 4, down: 2.4, hold: 0.6, up: 1.4, rest: 1 }));
  const demo = demoOf(squat());
  const f = makeSync(mine, demo);
  const d = demo.reps[0];
  for (const r of mine.reps) {
    assert.ok(Math.abs(f(r.t0) - demo.frames[d.a].at) < 0.15, `시작 ${f(r.t0)} ${demo.frames[d.a].at}`);
    assert.ok(Math.abs(f(r.tm) - demo.frames[d.m].at) < 0.15, `아래 ${f(r.tm)} ${demo.frames[d.m].at}`);
    assert.ok(Math.abs(f(r.t1) - demo.frames[d.b].at) < 0.15, `끝 ${f(r.t1)} ${demo.frames[d.b].at}`);
  }
});
test('내려가는 동안 시연도 앞으로만 감, 쉬는 동안은 멈춤', () => {
  const mine = analyzeForm('back-squat', clip(squat(), { reps: 3, down: 2, rest: 1.5 }));
  const f = makeSync(mine, demoOf(squat()));
  const [r, next] = mine.reps;
  let last = -1;
  for (let t = r.t0; t <= r.t1; t += 0.05) { const v = f(t); assert.ok(v >= last - 0.12, `${t}: ${last} → ${v}`); last = Math.max(last, v); }
  assert.equal(f(r.t1 + 0.4), f((r.t1 + next.t0) / 2));
  assert.ok(!Number.isNaN(f(0)) && !Number.isNaN(f(999)));
});
test('플랭크는 가운데 자세로 멈춰 있고, 횟수가 없으면 맞추지 않음', () => {
  const hold = Array.from({ length: 80 }, (_, i) => ({ t: i / 12, at: i / 12, ...proneMan() }));
  const r = analyzeForm('plank', hold);
  const f = makeSync(r, r);
  assert.equal(f(1), f(5));
  assert.equal(makeSync(analyzeForm('back-squat', hold.slice(0, 20)), r), null);
});
