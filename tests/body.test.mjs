import test from 'node:test';
import assert from 'node:assert/strict';
import { sample as state, set, workout } from './helpers.mjs';
import { addDays, today } from '../js/store.js';
import { mapCounts, mapLevels, leastUsed, exercisesFor, growth, slimFor } from '../js/body-state.js';
import { MUSCLE_KO } from '../js/demo/muscles.js';

const squat = (date, n = 4) => workout(`w${date}`, date, [{ exId: 'back-squat', sets: Array.from({ length: n }, () => set(60, 8)) }]);

test('근육 지도: 오늘 / 최근 7일 / 최근 4주(주 평균)', () => {
  const s = state({ workouts: [squat(today()), squat(addDays(today(), -5)), squat(addDays(today(), -20))] });
  assert.equal(mapCounts(s, 'today').quads, 4);
  assert.equal(mapCounts(s, 'week').quads, 8);
  assert.equal(mapCounts(s, 'month').quads, 3);
  assert.equal(mapCounts(s, 'week').hams, 4); // 돕는 근육은 절반
});
test('근육 지도: 많이 할수록 진하고, 10세트에서 가장 진함', () => {
  const l = mapLevels({ quads: 1, chest: 5, lats: 10, biceps: 30, abs: 0 });
  assert.ok(l.quads > 0.15 && l.quads < l.chest && l.chest < l.lats);
  assert.equal(l.lats, 1);
  assert.equal(l.biceps, 1);
  assert.equal(l.abs, 0);
});
test('근육 지도: 기록이 없으면 모두 회색', () => {
  assert.deepEqual(mapLevels(mapCounts(state({ workouts: [] }), 'week')), {});
});
test('덜 쓴 근육과 추천 운동', () => {
  const s = state({ workouts: [squat(today(), 5)] });
  const list = leastUsed(mapCounts(s, 'week'), 3);
  assert.equal(list.length, 3);
  assert.ok(!list.some((m) => m === 'quads' || m === 'glutes'));
  for (const m of list) assert.ok(exercisesFor(m).main.length, `${m} 주동근 운동이 있어야 함`);
});
test('정강이를 뺀 모든 근육에 운동이 하나 이상 있음', () => {
  for (const m of Object.keys(MUSCLE_KO).filter((x) => x !== 'shins')) {
    const { main, sub } = exercisesFor(m);
    assert.ok(main.length + sub.length, m);
  }
});
test('몸 성장: 시작 → 목표 체중 비율만큼', () => {
  const s = state({ profile: { sex: 'male', age: 25, heightCm: 180, weightKg: 60, goalWeightKg: 70, activity: 1.375, surplus: 350, proteinPerKg: 2 }, weights: [{ date: addDays(today(), -30), kg: 60 }, { date: today(), kg: 62.5 }] });
  const g = growth(s);
  assert.equal(g.start, 60);
  assert.equal(g.goal, 70);
  assert.equal(g.progress, 0.25);
  assert.ok(g.slim.start > g.slim.now && g.slim.now > g.slim.goal);
  assert.ok(Math.abs(g.slim.now - (g.slim.start + (g.slim.goal - g.slim.start) * 0.25)) < 1e-9);
  assert.ok(g.slim.start - g.slim.goal >= 0.3, '차이가 눈에 보여야 함');
});
test('몸 성장: 목표가 없거나 목표가 시작보다 낮으면 null', () => {
  assert.equal(growth(state({ profile: { sex: 'male', age: 25, heightCm: 180, weightKg: 60, goalWeightKg: null, activity: 1.375, surplus: 350, proteinPerKg: 2 } })), null);
  assert.equal(growth(state({ profile: { sex: 'male', age: 25, heightCm: 180, weightKg: 80, goalWeightKg: 70, activity: 1.375, surplus: 350, proteinPerKg: 2 } })), null);
});
test('마른 정도: BMI가 낮을수록 마른 모양, 0~1 안', () => {
  assert.equal(slimFor(15), 1);
  assert.equal(slimFor(30), 0);
  assert.ok(slimFor(19) > slimFor(22));
});
