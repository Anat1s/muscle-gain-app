import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeForm, clean, findReps, specOf } from '../js/pose/form.js';
import { CHECKS, SPECS } from '../js/pose/form-rules.js';
import { frameAt, ghostOf, indexAt, wrongAt } from '../js/pose/form-view.js';
import { LiveCoach, doneFrames, koNum, placeOf, probeTimes, syncOffset, viewsOf } from '../js/pose/form-live.js';
import { EXERCISES } from '../js/data/exercises.js';
import { J } from '../js/pose/joints.js';
import { sideMan, proneMan, frontMan, clip } from './figure.mjs';

const mix = (a, b, k) => a + (b - a) * k;
const ids = (r) => r.issues.map((x) => x.id);
// 바른 스쿼트: 허벅지가 바닥과 나란하게
const squat = ({ thigh = 88, trunk = 38, shin = 24, heel = 0, rise = 0 } = {}) => (k, n, up) => sideMan({ shin: shin * k, thigh: thigh * k, trunk: 4 + (trunk - 4) * k + (up ? rise * Math.sin(Math.PI * k) : 0), arm: 40, elbow: 120, heel: heel * k });
const curl = ({ drift = 10, sway = 0, top = 130, bottom = 12 } = {}) => (k) => sideMan({ arm: 4 + drift * k, elbow: mix(bottom, top, k), trunk: 2 - sway * Math.sin(k * Math.PI * 0.8) });

test('바른 스쿼트: 횟수가 맞고 잘못이 없음', () => {
  const r = analyzeForm('back-squat', clip(squat(), { reps: 5 }));
  assert.equal(r.view, 'side');
  assert.equal(r.reps.length, 5);
  assert.deepEqual(ids(r), []);
  assert.equal(r.good, 5);
  assert.equal(r.total, 5);
  assert.ok(r.checked.includes('depth') && !r.checked.includes('valgus'));
  assert.ok(r.missed.includes('valgus'), '옆에서는 무릎 모임을 볼 수 없음');
});
test('덜 앉은 스쿼트를 찾음', () => {
  const r = analyzeForm('back-squat', clip(squat({ thigh: 50, shin: 16, trunk: 24 })));
  assert.equal(r.reps.length, 5);
  assert.equal(ids(r)[0], 'depth');
  assert.equal(r.issues[0].level, 2);
  assert.equal(r.issues[0].count, 5);
  assert.equal(r.good, 0);
});
test('몇 번만 틀리면 그 횟수만 셈', () => {
  const good = squat();
  const bad = squat({ thigh: 52, shin: 16, trunk: 24 });
  const r = analyzeForm('back-squat', clip((k, n, up) => (n >= 3 ? bad : good)(k, n, up), { reps: 5 }));
  assert.deepEqual(r.issues.find((x) => x.id === 'depth').reps, [3, 4]);
  assert.equal(r.good, 3);
  assert.deepEqual(r.reps.map((x) => x.level), [0, 0, 0, 2, 2]);
});
test('숙이기, 뒤꿈치, 엉덩이 먼저 올라오기', () => {
  assert.ok(ids(analyzeForm('back-squat', clip(squat({ trunk: 62 })))).includes('trunkFwd'));
  assert.ok(ids(analyzeForm('back-squat', clip(squat({ heel: 26 })))).includes('heel'));
  assert.ok(ids(analyzeForm('back-squat', clip(squat({ rise: 42 })))).includes('hipsFirst'));
});
test('정면 스쿼트: 무릎 모임과 쏠림', () => {
  const ok = analyzeForm('back-squat', clip((k) => frontMan({ sit: k, knees: 1.25 })));
  assert.equal(ok.view, 'front');
  assert.equal(ok.reps.length, 5);
  assert.deepEqual(ids(ok), []);
  assert.deepEqual(ids(analyzeForm('back-squat', clip((k) => frontMan({ sit: k, knees: 0.62 })))), ['valgus']);
  assert.ok(ids(analyzeForm('back-squat', clip((k) => frontMan({ sit: k, knees: 1.2, shift: 0.09 * k })))).includes('shift'));
  assert.ok(ids(analyzeForm('back-squat', clip((k) => frontMan({ sit: 0.42 * k, knees: 1.2 })))).includes('depthF'));
});
test('컬: 바른 자세, 팔꿈치, 반동, 덜 올림, 덜 폄', () => {
  const ok = analyzeForm('barbell-curl', clip(curl(), { reps: 8 }));
  assert.equal(ok.reps.length, 8);
  assert.deepEqual(ids(ok), []);
  assert.ok(ids(analyzeForm('barbell-curl', clip(curl({ drift: 60 })))).includes('drift'));
  assert.ok(ids(analyzeForm('barbell-curl', clip(curl({ sway: 24 })))).includes('sway'));
  assert.ok(ids(analyzeForm('barbell-curl', clip(curl({ top: 86 })))).includes('curlTop'));
  assert.ok(ids(analyzeForm('barbell-curl', clip(curl({ bottom: 62 })))).includes('armOpen'));
});
test('너무 빨리 내리면 알려 줌', () => {
  const r = analyzeForm('barbell-curl', clip(curl(), { reps: 6, down: 1, up: 0.42, rest: 0.8 }));
  assert.deepEqual(ids(r), ['fast']);
});
test('서서 하는 프레스: 허리 젖힘, 덜 폄', () => {
  const press = ({ lean = 0, top = 6 } = {}) => (k) => sideMan({ arm: mix(48, 172, k), elbow: mix(118, top, k), trunk: 2 - lean * k });
  assert.deepEqual(ids(analyzeForm('barbell-ohp', clip(press()))), []);
  assert.ok(ids(analyzeForm('barbell-ohp', clip(press({ lean: 26 })))).includes('arch'));
  assert.ok(ids(analyzeForm('barbell-ohp', clip(press({ top: 55 })))).includes('lockArm'));
});
test('루마니안 데드리프트: 무릎을 굽히면 스쿼트처럼 보임', () => {
  const rdl = ({ knee = 34, trunk = 72 } = {}) => (k) => sideMan({ shin: 0, thigh: 6 + knee * k, trunk: 2 + trunk * k, arm: 2 + trunk * k, elbow: 4 });
  const ok = analyzeForm('romanian-deadlift', clip(rdl()));
  assert.equal(ok.reps.length, 5);
  assert.deepEqual(ids(ok), []);
  assert.ok(ids(analyzeForm('romanian-deadlift', clip(rdl({ knee: 74 })))).includes('rdlKnee'));
  assert.ok(ids(analyzeForm('romanian-deadlift', clip(rdl({ trunk: 38 })))).includes('hinge'));
});
test('푸시업과 플랭크: 처짐과 솟음', () => {
  const ok = analyzeForm('push-up', clip((k) => proneMan({ elbow: 8 + 95 * k })));
  assert.equal(ok.reps.length, 5);
  assert.deepEqual(ids(ok), []);
  assert.ok(ids(analyzeForm('push-up', clip((k) => proneMan({ elbow: 8 + 95 * k, hip: 0.09 })))).includes('sag'));
  assert.ok(ids(analyzeForm('push-up', clip((k) => proneMan({ elbow: 8 + 95 * k, hip: -0.14 })))).includes('pike'));
  const at = (t) => (t > 8 && t < 12 ? 0.09 : 0);
  const plank = analyzeForm('plank', Array.from({ length: 200 }, (_, i) => ({ t: i / 10, ...proneMan({ elbow: 60, hip: at(i / 10) }) })));
  assert.equal(plank.unit, '초');
  assert.deepEqual(ids(plank), ['sag']);
  assert.ok(Math.abs(plank.total - 19.9) < 0.5, `${plank.total}`);
  assert.ok(Math.abs(plank.issues[0].count - 4) <= 1);
  assert.ok(Math.abs(plank.good - 16) < 1);
});
test('옆으로 들기: 높이와 좌우 차이', () => {
  const raise = (l, r) => (k) => frontMan({ armL: mix(8, l, k), armR: mix(8, r, k) });
  assert.deepEqual(ids(analyzeForm('lateral-raise', clip(raise(88, 88)))), []);
  assert.ok(ids(analyzeForm('lateral-raise', clip(raise(48, 48)))).includes('raiseLow'));
  assert.ok(ids(analyzeForm('lateral-raise', clip(raise(135, 135)))).includes('raiseHigh'));
  assert.ok(ids(analyzeForm('lateral-raise', clip(raise(95, 62)))).includes('raiseUneven'));
});
test('걸어 들어오고 나가는 동안은 세지 않음', () => {
  const walk = (from, to, n) => Array.from({ length: n }, (_, i) => sideMan({ x: mix(from, to, i / n), shin: 25 * Math.sin(i), thigh: 30 * Math.abs(Math.sin(i * 0.8)), arm: 20 * Math.sin(i * 0.8), elbow: 20 }));
  const fr = [...walk(0.2, 0.8, 30), ...clip(squat(), { reps: 4 }), ...walk(0.8, 1.4, 30)].map((f, i) => ({ ...f, t: i / 12 }));
  assert.equal(analyzeForm('back-squat', fr).reps.length, 4);
});
test('찍기 전 준비 동작(숙여서 덤벨 집기)은 컬로 세지 않음', () => {
  const grabUp = Array.from({ length: 24 }, (_, i) => { const k = Math.sin((i / 23) * Math.PI); return sideMan({ trunk: 70 * k, thigh: 50 * k, shin: 15 * k, arm: 60 * k, elbow: 10 + 70 * k }); });
  const fr = [...grabUp, ...clip(curl(), { reps: 6 })].map((f, i) => ({ ...f, t: i / 12 }));
  assert.equal(analyzeForm('barbell-curl', fr).reps.length, 6);
});
test('드문드문 사람을 놓쳐도 횟수가 맞음', () => {
  const fr = clip(squat(), { reps: 5 }).filter((_, i) => i % 7 !== 3).map((f, i) => (i % 11 === 5 ? { t: f.t } : f));
  assert.equal(analyzeForm('back-squat', fr).reps.length, 5);
});
test('볼 것이 없는 영상, 자동으로 볼 수 없는 운동', () => {
  assert.equal(analyzeForm('back-squat', []).reps.length, 0);
  assert.equal(analyzeForm('back-squat', Array.from({ length: 60 }, (_, i) => ({ t: i / 12, ...sideMan() }))).reps.length, 0);
  const none = analyzeForm('wrist-curl', clip(curl()));
  assert.equal(none.reps.length, 0);
  assert.ok(none.spec.none);
  assert.equal(analyzeForm('없는-운동', clip(curl())).spec, null);
});
test('앱의 운동 54개 모두 규칙이나 안내가 있고, 규칙이 쓰는 이름이 모두 있음', () => {
  for (const e of EXERCISES) assert.ok(specOf(e.id), e.id);
  for (const [id, s] of Object.entries(SPECS)) {
    assert.ok(EXERCISES.some((e) => e.id === id), id);
    if (s.none) continue;
    for (const c of s.checks) assert.ok(CHECKS[c], `${id}: ${c}`);
    assert.ok(['side', 'front'].includes(s.view), id);
  }
  for (const [id, c] of Object.entries(CHECKS)) for (const k of ['name', 'text', 'cue', 'fix']) assert.ok(c[k], `${id}.${k}`);
});
test('바른 자리 점선이 늘 그려질 수 있는 값', () => {
  const bad = [['back-squat', squat({ thigh: 50, heel: 26, trunk: 64, rise: 24 })], ['barbell-curl', curl({ drift: 60, sway: 24, top: 86, bottom: 62 })], ['push-up', (k) => proneMan({ elbow: 60 * k, hip: 0.09 })], ['back-squat', (k) => frontMan({ sit: 0.45 * k, knees: 0.5, shift: 0.1 * k })], ['lateral-raise', (k) => frontMan({ armL: 60 * k, armR: 30 * k })]];
  let n = 0;
  for (const [id, pose] of bad) {
    const r = analyzeForm(id, clip(pose));
    for (const it of r.issues) {
      const g = ghostOf(r, it);
      if (!g) { assert.equal(it.id, 'fast'); continue; }
      n++;
      for (const p of [...g.lines.flat(), ...g.arrow]) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), it.id);
    }
  }
  assert.ok(n >= 8, `${n}`);
});
test('그 순간 틀린 곳과 사이 장면', () => {
  const r = analyzeForm('back-squat', clip(squat({ trunk: 62 })));
  const it = r.issues.find((x) => x.id === 'trunkFwd');
  assert.ok(wrongAt(r, it.worst.t).found.some((x) => x.id === 'trunkFwd'));
  assert.equal(wrongAt(r, 0).found.length, 0);
  const [a, b] = r.frames;
  const m = frameAt(r.frames, (a.t + b.t) / 2);
  assert.ok(Math.abs(m.lm[11].y - (a.lm[11].y + b.lm[11].y) / 2) < 1e-9);
  assert.equal(frameAt(r.frames, 999), null);
  assert.equal(indexAt(r.frames, r.frames[7].t), 7);
});
test('한 장만 튄 관절은 지움', () => {
  const fr = clip(squat(), { reps: 1 });
  fr[10].lm[25] = { ...fr[10].lm[25], x: 1.4 };
  assert.ok(clean(fr)[10].lm[25].x < 1.1);
});
test('횟수 신호: 도중에 끝난 것', () => {
  const t = Array.from({ length: 100 }, (_, i) => i / 10);
  const v = t.map((x) => 90 - 40 * Math.cos((x * 2 * Math.PI) / 4)); // 0초 최저 → 2초 최고
  assert.equal(findReps(t, v, { work: 1, range: 30 }).length, 2);
  assert.equal(findReps(t.slice(0, 62), v.slice(0, 62), { work: 1, range: 30, openEnd: true }).length, 2);
  assert.equal(findReps(t.slice(0, 62), v.slice(0, 62), { work: 1, range: 30 }).length, 1);
});

// ---------- 실시간 ----------
test('숫자를 우리말로', () => assert.deepEqual([1, 10, 12, 20, 35].map(koNum), ['하나', '열', '열둘', '스물', '서른다섯']));
test('어느 쪽에서 찍으면 무엇을 보는지', () => {
  assert.deepEqual(Object.keys(viewsOf('back-squat')), ['side', 'front']);
  assert.ok(viewsOf('back-squat').front.includes('무릎 방향'));
  assert.deepEqual(Object.keys(viewsOf('barbell-curl')), ['side']);
  assert.deepEqual(viewsOf('wrist-curl'), {});
});
test('자리 안내', () => {
  const s = specOf('back-squat');
  assert.equal(placeOf(null, s), 'none');
  assert.equal(placeOf(sideMan(), s, 'side'), 'ok');
  assert.equal(placeOf(sideMan(), s, 'front'), 'turnFront');
  assert.equal(placeOf(frontMan(), s, 'side'), 'turnSide');
  assert.equal(placeOf(sideMan({ y: 1.2 }), s, 'side'), 'out');
});
const run = (coach, frames, t0 = 100) => frames.map((f) => ({ t: f.t, ...coach.push(f.lm ? f : null, f.t + t0) }));
test('하면서 세고, 틀리면 말하고, 쉬면 저절로 끝남', () => {
  const good = squat();
  const bad = squat({ thigh: 50, shin: 16, trunk: 24 });
  const fr = clip((k, n, up) => (n === 2 || n === 3 ? bad : good)(k, n, up), { reps: 6, lead: 2 });
  const last = fr.at(-1);
  for (let i = 1; i < 160; i++) fr.push({ ...last, t: last.t + i / 12 });
  const c = new LiveCoach('back-squat', 'side');
  const log = run(c, fr);
  const said = log.map((x) => x.say).filter(Boolean);
  assert.equal(said[0], '시작하세요');
  assert.equal(log.filter((x) => x.start).length, 1);
  assert.deepEqual(said.slice(1, 7).map((x) => x.split('.')[0]), ['하나', '둘', '셋', '넷', '다섯', '여섯']);
  assert.match(said[3], /조금 더 깊게/);
  assert.doesNotMatch(said[4], /깊게/, '같은 말을 바로 되풀이하지 않음');
  assert.match(said[5], /좋아요/);
  assert.equal(log.at(-1).state === 'done' || log.some((x) => x.state === 'done'), true);
  assert.equal(c.count, 6);
});
test('플랭크: 초를 세고 자세가 풀리면 끝남', () => {
  const fr = Array.from({ length: 240 }, (_, i) => ({ t: i / 10, ...proneMan({ elbow: 60, hip: i > 120 && i < 160 ? 0.1 : 0 }) }));
  for (let i = 0; i < 80; i++) fr.push({ t: 24 + i / 10, ...sideMan() });
  const c = new LiveCoach('plank', 'side');
  const log = run(c, fr);
  const said = log.map((x) => x.say).filter(Boolean);
  assert.ok(said.includes('10초') && said.includes('20초'), said.join());
  assert.ok(said.includes('배에 힘'));
  const end = log.find((x) => x.state === 'done');
  assert.ok(end && end.t > 25 && end.t < 31, `${end?.t}`);
});
test('다 안 보여도 12초 뒤에는 시작', () => {
  const c = new LiveCoach('back-squat', 'side');
  const log = run(c, Array.from({ length: 160 }, (_, i) => ({ t: i / 10, ...sideMan({ y: 1.2 }) })));
  const at = log.find((x) => x.start);
  assert.ok(at && at.t > 11.5 && at.t < 13);
});
test('녹화 영상과 기록의 시각 차이를 찾음', () => {
  const fr = clip(squat(), { reps: 4, fps: 15 });
  for (const gap of [0.24, -0.3, 0]) {
    const probes = [2.1, 3.4, 5, 6.2, 7.9].map((t) => ({ ...frameAt(fr, t + gap), t }));
    assert.ok(Math.abs(syncOffset(fr, probes) - gap) < 0.045, `${gap} → ${syncOffset(fr, probes)}`);
  }
  assert.equal(syncOffset(fr, []), 0);
});

test('바로 시작을 누르면 자리와 상관없이 시작하고, 끝나고 걸어오는 동안은 뺌', () => {
  const c = new LiveCoach('back-squat', 'side');
  assert.equal(c.push(null, 0).state, 'place');
  assert.equal(c.begin(0.5).start, true);
  const frames = clip(squat(), { reps: 3, lead: 0.8 });
  const end = frames.at(-1).t + 1;
  let r;
  for (const f of frames) r = c.push(f, f.t + 1);
  for (let t = end + 0.1; t < end + 8; t += 0.08) r = c.push(sideMan({ x: 0.8 + (t - end) * 0.04 }), t);
  assert.equal(c.count, 3);
  assert.equal(r.state, 'go');
  const use = doneFrames(c);
  assert.ok(use.at(-1).t <= c.lastRep + 1.2 && use.length < c.frames.length);
  assert.equal(analyzeForm('back-squat', use).total, 3);
});
test('시각 맞춰 볼 장면은 움직이는 중간', () => {
  const r = analyzeForm('back-squat', clip(squat(), { reps: 5 }));
  const at = probeTimes(r);
  assert.equal(at.length, 6);
  for (const t of at) assert.ok(r.reps.some((x) => t > x.t0 + 0.2 && t < x.t1 - 0.2));
  assert.deepEqual(probeTimes({ frames: [], reps: [] }), []);
  assert.equal(probeTimes(analyzeForm('back-squat', clip(() => sideMan(), { reps: 2 }))).length, 6);
});

test('저절로 끝나기 전 남은 초는 깜빡이지 않고 줄어들기만 함', () => {
  const c = new LiveCoach('back-squat', 'side');
  assert.equal(c.begin(0).left, null);
  const frames = clip(squat(), { reps: 2, lead: 0.8 });
  for (const f of frames) c.push(f, f.t);
  const seen = [];
  for (let t = frames.at(-1).t + 0.05; ; t += 0.05) {
    const r = c.push(sideMan(), t);
    if (r.state === 'done') break;
    seen.push(r.left);
  }
  const from = seen.findIndex((x) => x !== null);
  assert.ok(from > 0);
  assert.deepEqual([...new Set(seen.slice(from))], [4, 3, 2, 1].filter((x) => seen.includes(x)));
  assert.ok(seen.slice(from).every((x, i, l) => x !== null && (!i || x <= l[i - 1])));
});

test('원판이 엉덩이를 가려 엉덩이 폭이 넓게 잡혀도, 옆으로 깊이 숙이면 옆모습으로 봄', () => {
  const rdl = (k) => sideMan({ shin: 0, thigh: 34 * k, trunk: 4 + 60 * k, arm: 0, elbow: 176 });
  const wide = clip(rdl, { reps: 3 }).map((f) => {
    const [l, r, s] = [J.hipL, J.hipR, J.shoulderR].map((i) => f.lm[i]);
    const T = Math.hypot(s.x - r.x, s.y - r.y);
    const up = Math.abs(s.x - r.x) < T * 0.4; // 서 있을 때만 잘못 잡힘
    return { ...f, lm: f.lm.map((p) => (up && p === l ? { ...p, x: p.x - T * 0.17 } : up && p === r ? { ...p, x: p.x + T * 0.17 } : p)) };
  });
  const res = analyzeForm('romanian-deadlift', wide);
  assert.equal(res.view, 'side');
  assert.equal(res.X.slant, false);
  assert.equal(res.total, 3);
});

// ---------- 인식이 잠깐 틀릴 때 ----------
// 팔이 몸에 겹쳐 안 보일 때처럼, 한쪽 팔꿈치·손목이 어깨 근처로 쭈그러든 장면
const crumple = (f, sides) => {
  const lm = f.lm.map((p) => ({ ...p }));
  for (const s of sides) {
    const a = lm[J[`shoulder${s}`]];
    Object.assign(lm[J[`elbow${s}`]], { x: a.x - 0.03, y: a.y + 0.05 });
    Object.assign(lm[J[`wrist${s}`]], { x: a.x + 0.005, y: a.y + 0.04 });
  }
  return { ...f, lm };
};
test('팔이 몸에 겹쳐 잠깐 엉뚱하게 잡혀도 횟수가 늘거나 틀렸다고 하지 않음', () => {
  const down = (k) => sideMan({ arm: 8, elbow: mix(98, 6, k), trunk: 6 });
  const frames = clip(down, { reps: 4, hold: 0.8 });
  const deep = frames.map((f) => Math.abs(f.lm[J.wristR].y - f.lm[J.shoulderR].y) > 0.26);
  for (const sides of [['R'], ['L', 'R']]) {
    let n = 0;
    const r = analyzeForm('cable-pushdown', frames.map((f, i) => (deep[i] && ++n % 7 > 2 ? crumple(f, sides) : f)));
    assert.equal(r.total, 4, sides.join());
    assert.deepEqual(ids(r), [], sides.join());
  }
});
test('원판에 가려 무릎 점이 앞으로 튀어도 무릎을 굽혔다고 하지 않음', () => {
  const rdl = (knee) => (k) => sideMan({ shin: 0, thigh: 6 + knee * k, trunk: 2 + 72 * k, arm: 2 + 72 * k, elbow: 4 });
  const hide = (f) => (f.lm[J.shoulderR].x - f.lm[J.hipR].x > 0.15 ? { ...f, lm: f.lm.map((p, i) => (i === J.kneeR || i === J.kneeL ? { ...p, x: p.x + 0.09 } : p)) } : f);
  assert.deepEqual(ids(analyzeForm('romanian-deadlift', clip(rdl(26)).map(hide))), []);
  // 발목까지 같이 가려서 위로 잡혀도 마찬가지
  const all = (f) => { const h = hide(f); return h === f ? f : { ...h, lm: h.lm.map((p, i) => (i === J.ankleR || i === J.ankleL ? { ...p, y: p.y - 0.09 } : p)) }; };
  assert.deepEqual(ids(analyzeForm('romanian-deadlift', clip(rdl(26)).map(all))), []);
  assert.ok(ids(analyzeForm('romanian-deadlift', clip(rdl(80)))).includes('rdlKnee'), '정말 굽힌 것은 찾음');
});
test('원암 로우: 손이 몸통 가까이 오는지로 세고 판단함', () => {
  const pull = (top) => (k) => {
    const f = sideMan({ trunk: 76, thigh: 20, shin: 4, arm: mix(78, -8, Math.min(1, k * top)), elbow: mix(6, 95, Math.min(1, k * top)) });
    // 왼손은 벤치를 짚고 가만히
    const a = f.lm[J.shoulderL];
    Object.assign(f.lm[J.elbowL], { x: a.x + 0.01, y: a.y + 0.15 });
    Object.assign(f.lm[J.wristL], { x: a.x + 0.012, y: a.y + 0.285 });
    return f;
  };
  const ok = analyzeForm('one-arm-row', clip(pull(1), { reps: 4 }));
  assert.equal(ok.total, 4);
  assert.deepEqual(ids(ok), []);
  assert.equal(ok.X.armOnly, 'R');
  assert.ok(ids(analyzeForm('one-arm-row', clip(pull(0.7), { reps: 4 }))).includes('pullShort'));
  // 맨 위에서 팔꿈치만 잘못 잡혀도 괜찮음
  const lost = clip(pull(1), { reps: 4 }).map((f) => { const [a, w] = [f.lm[J.shoulderR], f.lm[J.wristR]]; return { ...f, lm: f.lm.map((p, i) => (i === J.elbowR ? { ...p, x: (a.x + w.x) / 2, y: (a.y + w.y) / 2 } : p)) }; });
  assert.equal(analyzeForm('one-arm-row', lost).total, 4);
  assert.deepEqual(ids(analyzeForm('one-arm-row', lost)), []);
});
test('케이블 크로스오버: 두 손이 모였을 때의 팔 각도는 앞에서 재기 어려워서 벌렸을 때만 봄', () => {
  const cross = (open, shut) => (k) => {
    const f = frontMan({ armL: mix(80, 12, k), armR: mix(80, 12, k), elbow: 0 });
    f.world = f.lm.map((p) => ({ x: p.x, y: p.y, z: 0 }));
    for (const s of ['L', 'R']) { // 3D 좌표에서 팔꿈치를 굽힌 만큼 앞뒤로 꺾음
      const [a, b, c] = ['shoulder', 'elbow', 'wrist'].map((n) => f.world[J[n + s]]);
      const bend = ((180 - mix(open, shut, k)) * Math.PI) / 180;
      const L = Math.hypot(c.x - b.x, c.y - b.y);
      const u = [(b.x - a.x) / 0.15, (b.y - a.y) / 0.15];
      Object.assign(c, { x: b.x + u[0] * L * Math.cos(bend), y: b.y + u[1] * L * Math.cos(bend), z: L * Math.sin(bend) });
    }
    return f;
  };
  const ok = analyzeForm('cable-crossover', clip(cross(158, 112), { reps: 3 }));
  assert.equal(ok.total, 3);
  assert.deepEqual(ids(ok), []);
  assert.ok(ids(analyzeForm('cable-crossover', clip(cross(100, 100), { reps: 3 }))).includes('flyBend'));
});
test('슈러그: 귀 위치가 같이 따라 올라가도 어깨가 오르내리면 셈', () => {
  const up = (k) => { const f = frontMan({ armL: 6, armR: 6, elbow: 4, noise: 0.0015 }); for (const n of ['shoulder', 'elbow', 'wrist']) for (const s of ['L', 'R']) f.lm[J[n + s]].y -= 0.016 * k; for (const s of ['L', 'R']) f.lm[J[`ear${s}`]].y -= 0.012 * k; return f; };
  assert.equal(analyzeForm('shrug', clip(up, { reps: 5 })).total, 5);
  assert.equal(analyzeForm('shrug', clip(() => up(0), { reps: 5 })).total, 0, '가만히 서 있으면 세지 않음');
});
