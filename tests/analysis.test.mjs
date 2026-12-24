import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, gainPlan, weeklyWeights, targets, workoutSummary, scheduledDays, RATE_BAND } from '../js/analysis.js';
import { lineChart } from '../js/charts.js';
import { load, resetAll, today, addDays } from '../js/store.js';
import { DEFAULT_ROUTINES, WEEK_PLANS } from '../js/data/routines.js';
import { EX_BY_ID } from '../js/data/exercises.js';
import { sample, rising, eaten, set, workout, migrated } from './helpers.mjs';

test('계획의 주당 증량이 목표 속도 범위 안에 있다', () => {
  const s = sample();
  const g = gainPlan(s);
  assert.ok(g.perWeek > g.tg.weight * RATE_BAND[0] && g.perWeek < g.tg.weight * RATE_BAND[1], `${g.perWeek}`);
});
test('계획대로 늘면 분석과 주별 표가 모두 적정으로 본다', () => {
  const s = sample({ weights: rising(60, 0.35) });
  s.meals = eaten(targets(s).kcal);
  const a = analyze(s);
  assert.equal(a.level, 'good');
  assert.ok(a.rate.kgPerWeek <= a.band[1], '적정이면 표시되는 목표 범위 안이어야 함');
  assert.ok(weeklyWeights(s).slice(0, 2).every((r) => r.judge === 'good'));
});
test('범위를 넘으면 두 곳 모두 빠르다고 본다', () => {
  const s = sample({ weights: rising(60, 0.6) });
  s.meals = eaten(targets(s).kcal);
  assert.equal(analyze(s).level, 'down');
  assert.equal(weeklyWeights(s)[1].judge, 'fast');
});
test('그래프 양 끝 글자가 잘리지 않는다', () => {
  const svg = lineChart({ series: [{ points: [{ x: 0, y: 1 }, { x: 1, y: 2 }], color: 'red' }], labels: [{ x: 0, text: '1/1' }, { x: 0.5, text: '1/9' }, { x: 1, text: '2/1' }] });
  assert.match(svg, /text-anchor="start">1\/1</);
  assert.match(svg, /text-anchor="middle">1\/9</);
  assert.match(svg, /text-anchor="end">2\/1</);
});

test('처음 쓰는 사람은 주 2회 일정으로 시작한다', () => {
  resetAll();
  assert.equal(scheduledDays(load()).length, 2);
});
test('쓰던 사람의 요일은 그대로 두고 새 루틴만 더한다', () => {
  const old = { version: 2, workouts: [], routines: [{ id: 'r-a', cat: 'full', name: '내 전신', days: [1, 4], items: [] }] };
  const s = migrated(old);
  assert.deepEqual(s.routines.find((r) => r.id === 'r-a').days, [1, 4]);
  assert.equal(s.routines.find((r) => r.id === 'r-a').name, '내 전신');
  for (const id of ['r-w2-a', 'r-w2-b', 'r-w1']) assert.deepEqual(s.routines.find((r) => r.id === id)?.days, [], id);
  assert.ok(!s.routines.some((r) => r.id === 'r-b'), '지운 루틴은 되살리지 않음');
  assert.deepEqual([s.scans, s.forms, s.chat], [[], [], []]);
  resetAll();
});
test('루틴과 요일 계획에 쓰인 운동·루틴이 모두 있다', () => {
  const ids = new Set(DEFAULT_ROUTINES.map((r) => r.id));
  assert.equal(ids.size, DEFAULT_ROUTINES.length);
  for (const r of DEFAULT_ROUTINES) for (const i of r.items) assert.ok(EX_BY_ID[i.exId], `${r.id} ${i.exId}`);
  for (const p of WEEK_PLANS) for (const id of Object.keys(p.days)) assert.ok(ids.has(id), `${p.id} ${id}`);
});

test('운동 마무리: 세트·무게 합계와 지난번 비교', () => {
  const d = today();
  const s = sample();
  const prev = workout('w1', addDays(d, -7), [{ exId: 'back-squat', sets: [set(40, 8), set(40, 8)] }], { routineId: 'r-w2-a' });
  const other = workout('w0', addDays(d, -3), [{ exId: 'db-curl', sets: [set(8, 10)] }], { routineId: 'r-w2-b' });
  const now = workout('w2', d, [{ exId: 'back-squat', sets: [set(42.5, 8), set(42.5, 8), set(42.5, 8, false)] }, { exId: 'plank', sets: [set('', 40)] }],
    { routineId: 'r-w2-a', startedAt: 1000, endedAt: 1000 + 45 * 60000 });
  s.workouts = [prev, other, now];
  const r = workoutSummary(s, now);
  assert.equal(r.sets, 3);
  assert.equal(r.volume, 680);
  assert.equal(r.minutes, 45);
  assert.equal(r.last.id, 'w1');
  assert.equal(Math.round(r.volumeDiff), 6);
  assert.deepEqual(r.muscles.slice(0, 2).sort(), ['glutes', 'quads']);
});
test('운동 마무리: 최고 기록은 예전 기록이 있을 때만', () => {
  const d = today();
  const s = sample();
  const now = workout('n', d, [
    { exId: 'back-squat', sets: [set(45, 8)] }, { exId: 'bench-press', sets: [set(30, 8)] },
    { exId: 'pull-up', sets: [set('', 9)] }, { exId: 'plank', sets: [set('', 50)] }, { exId: 'db-curl', sets: [set(8, 10)] },
  ]);
  s.workouts = [now, workout('p', addDays(d, -2), [
    { exId: 'back-squat', sets: [set(40, 8)] }, { exId: 'bench-press', sets: [set(30, 8)] },
    { exId: 'pull-up', sets: [set('', 7)] }, { exId: 'plank', sets: [set('', 40)] },
  ])];
  const r = workoutSummary(s, now);
  assert.deepEqual(r.records.map((x) => x.exId), ['back-squat', 'pull-up', 'plank']);
  assert.equal(r.records[0].text, '45kg × 8회');
  assert.equal(r.records[1].text, '9회');
  assert.equal(r.records[2].text, '50초');
  assert.deepEqual(r.firsts, ['db-curl']);
  assert.equal(r.last, null); // 같은 루틴이 아니면 비교하지 않음
});
