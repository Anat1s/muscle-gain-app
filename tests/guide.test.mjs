import test from 'node:test';
import assert from 'node:assert/strict';
import { person } from './person.mjs';
import { ScanGuide } from '../js/pose/guide.js';

const run = (g, make, from, sec, fps = 10) => { const out = []; for (let k = 0; k < sec * fps; k++) out.push(g.feed(make(from + k / fps), from + k / fps)); return out; };

test('정면으로 2~3초 가만히 서면 찍고 다음은 옆모습', () => {
  const g = new ScanGuide();
  const a = run(g, () => person({ noise: 0.001 }), 0, 3.2);
  const shot = a.findIndex((r) => r.frames);
  assert.ok(shot > 20 && shot < 32, `${shot}`);
  assert.deepEqual([...new Set(a.slice(0, shot).map((r) => r.count).filter(Boolean))], [3, 2, 1]);
  assert.ok(a[shot].frames.length >= 5);
  g.next();
  assert.match(run(g, () => person(), 5, 0.5).at(-1).msg, /옆으로/); // 아직 정면을 보고 있음
  assert.ok(run(g, () => person({ view: 'right' }), 6, 3.2).some((r) => r.frames));
});
test('발이 잘리거나 움직이면 찍지 않고 알려 줌', () => {
  const g = new ScanGuide();
  const cut = person(); for (const i of [27, 28, 29, 30, 31, 32]) cut.lm[i] = { ...cut.lm[i], y: 1.05, v: 0.2 };
  assert.match(g.feed(cut, 0).msg, /발이 잘려요/);
  assert.match(g.feed(null, 0.1).msg, /화면 안에/);
  const walk = run(g, (t) => person({ c: 0.2 + 0.05 * Math.sin(t * 5) }), 1, 5);
  assert.ok(walk.every((r) => !r.frames));
});
test('세다가 움직이면 처음부터 다시 셈', () => {
  const g = new ScanGuide();
  run(g, () => person(), 0, 1.5);
  assert.ok(g.feed(person({ c: 0.36 }), 1.5).hold > 0); // 한 장만 튄 것은 인식 실수일 때가 많아서 넘어감
  run(g, () => person({ c: 0.36 }), 1.6, 0.4);
  assert.equal(g.feed(person(), 2).hold, 0);
});
test('계산이 느린 폰(1초에 3장)에서도 찍힘', () => {
  assert.ok(run(new ScanGuide(), () => person({ noise: 0.001 }), 0, 5, 3).some((r) => r.frames?.length >= 3));
});
test('다 찍으면 끝', () => {
  const g = new ScanGuide(); g.next(); g.next(); g.next();
  assert.equal(g.step, null);
  assert.equal(g.feed(person(), 0).hold, 1);
});
