import test from 'node:test';
import assert from 'node:assert/strict';
import { RestClock, clock } from '../js/rest-clock.js';
import { completeSet, setDefaults, nextRoutine, weightStep, focusEntry, remaining, workDay } from '../js/workout.js';
import { today, addDays } from '../js/store.js';
import { sample, set, workout } from './helpers.mjs';

// ---------- 쉬는 시간 ----------
test('쉬는 시간: 줄고, 늘리고, 끝난다', () => {
  let t = 1_000_000;
  const c = new RestClock(() => t);
  assert.equal(c.left(), null);
  c.start(90, '다음 세트');
  assert.equal(c.left(), 90);
  t += 30_400;
  assert.equal(c.left(), 60);
  c.add(15);
  assert.equal(c.left(), 75);
  assert.equal(c.total, 90);
  c.add(60);
  assert.equal(c.total, 135, '처음보다 길어지면 막대 기준도 늘어남');
  t += 200_000;
  assert.equal(c.left(), 0);
  c.stop();
  assert.equal(c.left(), null);
});
test('쉬는 시간: 남은 시간보다 많이 빼면 바로 끝난다', () => {
  let t = 0;
  const c = new RestClock(() => t);
  c.start(10, '');
  c.add(-15);
  assert.equal(c.left(), 0);
});
test('쉬는 시간: 앱을 다시 열어도 이어지고, 이미 끝난 것은 버린다', () => {
  let t = 5_000;
  const c = new RestClock(() => t);
  c.start(60, '벤치프레스 2세트');
  const saved = JSON.parse(JSON.stringify(c));
  t += 20_000;
  const again = new RestClock(() => t, saved);
  assert.equal(again.left(), 40);
  assert.equal(again.label, '벤치프레스 2세트');
  t += 100_000;
  assert.equal(new RestClock(() => t, saved).left(), null);
  assert.equal(new RestClock(() => t, { nonsense: 1 }).left(), null);
});
test('남은 시간 표시', () => {
  assert.equal(clock(90), '1:30');
  assert.equal(clock(5), '0:05');
  assert.equal(clock(0), '0:00');
});

// ---------- 세트 ----------
const d = today();
test('세트 기본값: 앞 세트 → 추천 무게 → 지난 기록 순서', () => {
  const s = sample();
  s.workouts = [workout('p', addDays(d, -3), [{ exId: 'back-squat', sets: [set(40, 8), set(40, 7)] }])];
  const wo = workout('n', d, [{ exId: 'back-squat', sets: [set('', '', false), set('', '', false)], target: { sets: 2, reps: '6-10', weight: 42.5 } }]);
  s.workouts.push(wo);
  assert.deepEqual(setDefaults(s, wo, 0, 0), { w: 42.5, r: 8 });
  wo.entries[0].sets[0] = set(45, 6);
  assert.deepEqual(setDefaults(s, wo, 0, 1), { w: 45, r: 7 });
});
test('세트 기본값: 처음 하는 운동은 목표 횟수, 숫자가 없으면 빈 칸', () => {
  const s = sample();
  const wo = workout('n', d, [
    { exId: 'back-squat', sets: [set('', '', false)], target: { sets: 1, reps: '6-10', weight: 35 } },
    { exId: 'pull-up', sets: [set('', '', false)], target: { sets: 1, reps: '최대', weight: null } },
    { exId: 'plank', sets: [set('', '', false)], target: { sets: 1, reps: '30초', weight: null } },
    { exId: 'plate-halo', sets: [set('', '', false)] },
  ]);
  s.workouts = [wo];
  assert.deepEqual(wo.entries.map((_, i) => setDefaults(s, wo, i, 0)), [{ w: 35, r: 6 }, { w: '', r: '' }, { w: '', r: 30 }, { w: '', r: '' }]);
});
test('세트 완료는 빈 칸을 채우고, 다시 누르면 되돌린다', () => {
  const s = sample();
  const wo = workout('n', d, [{ exId: 'back-squat', sets: [set('', '', false)], target: { sets: 1, reps: '6-10', weight: 35 } }]);
  s.workouts = [wo];
  completeSet(s, wo, 0, 0);
  assert.deepEqual(wo.entries[0].sets[0], { w: 35, r: 6, done: true });
  completeSet(s, wo, 0, 0);
  assert.equal(wo.entries[0].sets[0].done, false);
});
test('운동 중 화면은 아직 안 끝난 첫 운동부터', () => {
  const wo = workout('n', d, [{ exId: 'back-squat', sets: [set(1, 1)] }, { exId: 'plank', sets: [set('', 1), set('', '', false)] }, { exId: 'dips', sets: [set('', '', false)] }]);
  assert.equal(focusEntry(wo), 1);
  assert.equal(remaining(wo), 2);
  wo.entries.forEach((e) => e.sets.forEach((x) => { x.done = true; }));
  assert.equal(focusEntry(wo), 2);
  assert.equal(remaining(wo), 0);
});
test('무게 조절 간격은 기구에 맞춘다', () => {
  assert.equal(weightStep('back-squat', 40), 2.5);
  assert.equal(weightStep('db-curl', 6), 1);
  assert.equal(weightStep('db-bench', 14), 2);
});
test('쉬는 날에는 오래 안 한 루틴을 다음 차례로', () => {
  const s = sample();
  s.routines = [{ id: 'a', days: [1], items: [{ exId: 'plank' }] }, { id: 'b', days: [4], items: [{ exId: 'plank' }] }, { id: 'c', days: [], items: [{ exId: 'plank' }] }];
  assert.equal(nextRoutine(s).id, 'a');
  s.workouts = [workout('1', addDays(d, -3), [], { routineId: 'a' })];
  assert.equal(nextRoutine(s).id, 'b');
  s.workouts.push(workout('2', addDays(d, -1), [], { routineId: 'b' }));
  assert.equal(nextRoutine(s).id, 'a');
  s.routines.forEach((r) => { r.days = []; });
  assert.equal(nextRoutine(s), null);
});

// ---------- 밤 12시를 넘긴 운동 ----------
const at = (d, h, m = 0) => new Date(2026, 4, d, h, m).getTime();
const late = (extra) => sample({ workouts: [workout('a', '2026-05-10', [{ exId: 'db-curl', sets: [set(8, 10), set('', '', false)] }], extra)] });
test('밤 12시를 넘겨도 하던 운동을 이어서 기록한다', () => {
  const s = late({ startedAt: at(10, 23, 30) });
  assert.equal(workDay(s, at(10, 23, 50)), '2026-05-10');
  assert.equal(workDay(s, at(11, 0, 20)), '2026-05-10', '20분이 지난 다음 날');
  assert.equal(workDay(s, at(11, 9)), '2026-05-11', '다음 날 아침은 새 날');
});
test('끝낸 운동이나 새로 시작한 날은 오늘로 본다', () => {
  assert.equal(workDay(late({ startedAt: at(10, 23, 30), endedAt: at(11, 0, 10) }), at(11, 0, 20)), '2026-05-11');
  assert.equal(workDay(late({}), at(11, 0, 20)), '2026-05-11', '시작 시각을 모르는 예전 기록');
  const s = late({ startedAt: at(10, 23, 30) });
  s.workouts.push(workout('b', '2026-05-11', []));
  assert.equal(workDay(s, at(11, 0, 20)), '2026-05-11', '오늘 기록이 따로 있음');
  assert.equal(workDay(sample({ workouts: [] }), at(11, 0, 20)), '2026-05-11');
});
