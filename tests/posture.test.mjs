import test from 'node:test';
import assert from 'node:assert/strict';
import { person, maskOf, H, TOP } from './person.mjs';
import { viewOf, framing, average, analyzeBody, toRecord, trend, standing, moved, pickStills, cropBox, cropFrame } from '../js/pose/posture.js';

const item = (r, id) => r.items.find((x) => x.id === id);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b}`);

test('어느 쪽을 보고 서 있는지', () => {
  assert.equal(viewOf(person()), 'front');
  assert.equal(viewOf(person({ view: 'back' })), 'back');
  assert.equal(viewOf(person({ view: 'left' })), 'left');
  assert.equal(viewOf(person({ view: 'right' })), 'right');
});
test('온몸이 화면에 들어왔는지', () => {
  assert.equal(framing(person()), 'ok');
  const cut = person(); for (const i of [27, 28, 29, 30, 31, 32]) cut.lm[i] = { ...cut.lm[i], y: 1.05, v: 0.2 };
  assert.equal(framing(cut), 'feet');
  const small = person(); small.lm = small.lm.map((p) => ({ ...p, x: 0.28 + (p.x - 0.28) * 0.4, y: 0.5 + (p.y - 0.5) * 0.4 }));
  assert.equal(framing(small), 'far');
  const high = person(); high.lm = high.lm.map((p) => ({ ...p, y: p.y - 0.14 }));
  assert.equal(framing(high), 'head');
  assert.equal(framing(null), 'none');
});
test('바른 자세는 신경 쓸 곳이 없음 (떨림이 조금 있어도)', () => {
  const r = analyzeBody({ front: person({ noise: 0.0012 }), side: person({ view: 'right', noise: 0.0012 }), back: person({ view: 'back', noise: 0.0012 }), heightCm: 180, kg: 70 });
  assert.deepEqual(r.items.filter((x) => x.level > 0).map((x) => x.id), []);
  for (const id of ['shoulder', 'pelvis', 'head', 'knees', 'neck', 'trunk', 'kneeBack']) assert.ok(item(r, id), id);
});
test('왼쪽 어깨가 높으면 그렇다고 알려 줌 (정면·뒤 모두 같은 쪽)', () => {
  const r = analyzeBody({ front: person({ shoulder: 5 }), back: person({ view: 'back', shoulder: 5 }) });
  const s = item(r, 'shoulder');
  near(s.value, 5, 0.3); assert.equal(s.level, 2); assert.match(s.text, /왼쪽/);
  const q = item(analyzeBody({ front: person({ shoulder: -3 }) }), 'shoulder');
  assert.equal(q.level, 1); assert.match(q.text, /오른쪽/);
});
test('정면과 뒤에서 잰 값이 서로 다르면 믿지 않음', () => {
  assert.equal(item(analyzeBody({ front: person({ shoulder: 3 }), back: person({ view: 'back', shoulder: -3 }) }), 'shoulder').level, 0);
});
test('폰이 기울어져 있어도 어깨가 기운 것으로 보지 않음', () => {
  assert.equal(item(analyzeBody({ front: person({ lean: 4 }) }), 'shoulder').level, 0);
  // 같은 자리에서 찍은 옆모습도 정면에서 알아낸 기울기만큼 바로잡음
  near(item(analyzeBody({ front: person({ lean: 5 }), side: person({ view: 'right', headFwd: 10, lean: 5 }) }), 'neck').value, 10, 0.5);
});
test('거북목: 어느 쪽을 보고 있어도 앞으로 나온 만큼', () => {
  for (const view of ['left', 'right']) {
    const n = item(analyzeBody({ side: person({ view, headFwd: 25 }) }), 'neck');
    near(n.value, 25, 0.5); assert.equal(n.level, 2);
  }
  assert.equal(item(analyzeBody({ side: person({ view: 'left', headFwd: 15 }) }), 'neck').level, 1);
});
test('다리 모양: X자는 +, O자는 -', () => {
  const x = item(analyzeBody({ front: person({ knee: 8 }) }), 'knees');
  assert.equal(x.level, 2); assert.match(x.text, /X자/);
  const o = item(analyzeBody({ front: person({ knee: -5.5 }) }), 'knees');
  assert.equal(o.level, 1); assert.match(o.text, /O자/);
});
test('옆모습: 몸을 뒤로 기댄 자세와 무릎이 뒤로 꺾인 것', () => {
  const r = analyzeBody({ side: person({ view: 'right', trunk: -8, sway: 7, kneeBack: 10 }) });
  assert.equal(item(r, 'trunk').level, 2); assert.equal(item(r, 'kneeBack').level, 2);
});
test('몸 너비: 윤곽과 키로 cm 계산', () => {
  const f = person();
  const cm = H / 180;
  const y = (k) => TOP + k * H;
  f.mask = maskOf((v) => {
    if (v < TOP || v > y(1)) return null;
    const bar = (w, c = 0.28) => [c - (w * cm) / 2, c + (w * cm) / 2];
    if (v < y(0.15)) return [bar(16)];
    if (v < y(0.27)) return [bar(46)];
    if (v < y(0.34)) return [bar(34), bar(9, 0.28 + 25 * cm), bar(9, 0.28 - 25 * cm)];
    if (v < y(0.46)) return [bar(28), bar(8, 0.28 + 28 * cm), bar(8, 0.28 - 28 * cm)];
    if (v < y(0.53)) return [bar(33), bar(8, 0.28 + 30 * cm), bar(8, 0.28 - 30 * cm)];
    return [bar(16, 0.28 + 10 * cm), bar(16, 0.28 - 10 * cm)];
  });
  const { widths } = analyzeBody({ front: f, heightCm: 180, kg: 65 });
  near(widths.shoulder, 46, 1); near(widths.chest, 34, 1); near(widths.waist, 28, 1); near(widths.hip, 33, 1); near(widths.thigh, 16, 1);
});
test('키를 모르면 너비를 지어내지 않음', () => {
  assert.equal(analyzeBody({ front: person() }).widths, null);
});
test('허리 뒤 틈: 등과 엉덩이를 벽에 댔을 때의 틈', () => {
  const mk = (gapCm) => {
    const s = person({ view: 'right' });
    const cm = H / 180;
    s.mask = maskOf((v) => {
      const k = (v - TOP) / H;
      if (k < 0 || k > 1) return null;
      const inn = k > 0.3 && k < 0.52 ? Math.sin(((k - 0.3) / 0.22) * Math.PI) * gapCm * cm : 0;
      return [[0.28 - 11 * cm + inn, 0.28 + 11 * cm]];
    });
    return item(analyzeBody({ side: s, heightCm: 180 }), 'lumbar');
  };
  near(mk(3).value, 3, 0.6); assert.equal(mk(3).level, 0);
  assert.equal(mk(8).level, 2);
});
test('여러 장을 평균 내면 떨림이 줄어듦', () => {
  const a = average([person({ shoulder: 2 }), person({ shoulder: 4 })]);
  near(item(analyzeBody({ front: a }), 'shoulder').value, 3, 0.2);
});
test('찍지 않은 방향은 결과에서 빠지고, 추천 운동은 앱에 있는 것만', async () => {
  const { EX_BY_ID } = await import('../js/data/exercises.js');
  const r = analyzeBody({ side: person({ view: 'left', headFwd: 25, trunk: -8 }) });
  assert.equal(item(r, 'shoulder'), undefined);
  assert.ok(r.focus.length);
  for (const f of r.focus) for (const id of f.exIds) assert.ok(EX_BY_ID[id], id);
});
test('체형 한 줄: 몸무게와 어깨·골반 비율로', () => {
  const thin = analyzeBody({ front: person(), heightCm: 180, kg: 58 }).type;
  assert.match(thin.title, /마른/); assert.ok(thin.lines.length);
  assert.equal(analyzeBody({ front: person() }).type.bmi, null);
});
test('지난 기록과 비교: 조금 다른 것은 비슷한 것으로', () => {
  const rec = (headFwd) => toRecord(analyzeBody({ side: person({ view: 'left', headFwd }) }), { id: 'a', date: '2026-01-01' });
  const old = rec(25);
  assert.equal(trend(old, 'neck', 18).state, 'better');
  assert.equal(trend(old, 'neck', 24).state, 'same');
  assert.equal(trend(old, 'neck', 30).state, 'worse');
  assert.equal(trend(old, 'shoulder', 3), null);
  assert.doesNotThrow(() => JSON.stringify(old));
});
test('서 있는지: 앉으면 아님', () => {
  assert.ok(standing(person()) && standing(person({ view: 'left' })));
  // 어깨는 왼쪽, 엉덩이는 오른쪽이 더 잘 보여도 똑바로 선 것
  const mixed = person(); mixed.lm[11].v = 1; mixed.lm[24].v = 1;
  assert.ok(standing(mixed));
  const sit = person();
  for (const s of [23, 24]) sit.lm[s] = { ...sit.lm[s], y: sit.lm[s].y + 0.22 };
  for (const s of [11, 12, 7, 8, 2, 5, 0]) sit.lm[s] = { ...sit.lm[s], y: sit.lm[s].y + 0.22 };
  assert.ok(!standing(sit));
});
test('움직인 양: 가만히 있으면 0에 가까움', () => {
  assert.ok(moved([person({ noise: 0.001 }), person({ noise: 0.001 }), person()]) < 0.01);
  assert.ok(moved([person(), person({ c: 0.33 })]) > 0.03);
});
test('영상에서 방향마다 가장 가만히 선 순간을 고름', () => {
  const frames = [];
  const seq = [['front', 2], [null, 0.5], ['right', 1.5], [null, 0.5], ['back', 2]];
  let t = 0;
  for (const [view, sec] of seq) {
    for (let k = 0; k < sec * 8; k++, t += 0.125) {
      // 첫 0.5초는 걸어 들어오는 중
      const c = 0.28 + (t < 0.5 ? (0.5 - t) * 0.3 : 0);
      const f = view ? person({ view, c }) : null;
      if (f) f.t = t;
      frames.push(f);
    }
  }
  const s = pickStills(frames);
  assert.deepEqual(Object.keys(s).sort(), ['back', 'front', 'side']);
  assert.ok(s.front.t > 0.6 && s.front.t < 2, `${s.front.t}`);
  assert.ok(s.side.t > 2.4 && s.side.t < 4.1, `${s.side.t}`);
  assert.ok(s.front.frames.length >= 4);
  assert.deepEqual(pickStills([null, null]), {});
});
test('사진 자르기: 키가 늘 같은 자리·같은 크기로', () => {
  for (const f of [person({ c: 0.2 }), person({ view: 'back', c: 0.35 })]) {
    const small = { ...f, lm: f.lm.map((p) => ({ ...p, x: p.x * 0.7 + 0.05, y: p.y * 0.7 + 0.12 })) };
    const box = cropBox(small);
    const g = cropFrame(small, box);
    near(box.w / box.h, 0.6, 0.001); near(g.aspect, 0.6, 0.001);
    const mid = (a, b, k) => (g.lm[a][k] + g.lm[b][k]) / 2;
    near(mid(23, 24, 'x'), 0.3, 0.03); near(mid(2, 5, 'y'), 0.125, 0.02); near(mid(27, 28, 'y'), 0.895, 0.02);
  }
});
