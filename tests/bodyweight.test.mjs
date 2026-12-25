// 맨몸 운동과 맨몸 루틴
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ROUTINES, ROUTINE_CATS, routineMinutes } from '../js/data/routines.js';
import { EXERCISES, EX_BY_ID, MUSCLES } from '../js/data/exercises.js';
import { recommend, recSets } from '../js/data/recommend.js';
import { workoutSummary } from '../js/analysis.js';
import { setsText, shownRoutine } from '../js/workout.js';
import { TARGETS } from '../js/demo/muscles.js';
import { addDays, today } from '../js/store.js';
import { sample, set, workout, migrated } from './helpers.mjs';

const BW = DEFAULT_ROUTINES.filter((r) => r.cat === 'bodyweight');
const NEW = 'bw-squat bw-lunge glute-bridge superman pike-push-up diamond-push-up hindu-push-up side-plank mountain-climber sprawl'.split(' ');

test('루틴에 적힌 운동과 분류는 모두 있는 것이고, 루틴 id는 겹치지 않음', () => {
  assert.equal(new Set(DEFAULT_ROUTINES.map((r) => r.id)).size, DEFAULT_ROUTINES.length);
  for (const r of DEFAULT_ROUTINES) {
    assert.ok(ROUTINE_CATS[r.cat], r.id);
    for (const i of r.items) assert.ok(EX_BY_ID[i.exId], `${r.id}: ${i.exId}`);
  }
});

test('맨몸 루틴 4개: 기구나 철봉이 필요 없고 15~25분이면 끝남', () => {
  assert.equal(BW.length, 4);
  for (const r of BW) {
    assert.deepEqual(r.days, [], '요일은 비워 둠');
    for (const i of r.items) assert.equal(EX_BY_ID[i.exId].equip, '맨몸', i.exId);
    const list = [r];
    for (const gymDays of [1, 2, 4, 6]) { const s = sample(); s.profile.gymDays = gymDays; list.push(shownRoutine(s, r)); } // 자동 세트 추천이 켜졌을 때
    for (const x of list) assert.ok(routineMinutes(x) >= 15 && routineMinutes(x) <= 25, `${r.name} ${routineMinutes(x)}분`);
  }
});

test('새 맨몸 운동은 근육·설명·시연이 있고, 추천에 무게 대신 쉽게·어렵게 하는 법이 나옴', () => {
  const s = sample();
  for (const id of NEW) {
    const e = EX_BY_ID[id];
    assert.equal(e.equip, '맨몸');
    assert.equal(e.cues.length, 3);
    assert.ok(e.muscles.every((m) => MUSCLES[m]), id);
    assert.ok(TARGETS[e.demo]?.main.length, id);
    const r = recommend(s, id);
    assert.equal(r.weight, null, id);
    assert.equal(r.sets, 3, id);
    assert.ok(r.rest <= 60, id);
    assert.ok(r.note.length > 10, id);
    assert.equal(r.reps.endsWith('초'), e.unit === 'sec', id);
  }
  assert.equal(recSets(s, 'push-up'), 4);
});

test('쓰던 사람에게는 맨몸 루틴만 더해지고, 쓰던 루틴은 그대로', () => {
  const mine = [{ id: 'r-a', cat: 'full', name: '내 전신', note: '', days: [1, 4], items: [{ exId: 'push-up', sets: 5, reps: '9', rest: 10, custom: true }] }];
  const s = structuredClone(migrated({ version: 3, workouts: [], routines: mine }));
  assert.deepEqual(s.routines[0], mine[0]);
  assert.deepEqual(s.routines.slice(1).map((r) => r.id), BW.map((r) => r.id), '지운 기본 루틴은 되살리지 않음');
  // 그 뒤로 지운 맨몸 루틴은 다시 생기지 않고, 고친 것도 그대로
  s.routines = s.routines.filter((r) => r.id !== 'r-bw-upper');
  s.routines[1].name = '집 운동';
  const again = migrated(s);
  assert.deepEqual(again.routines, s.routines);
  // 아주 옛날 기록에서 와도 한 번씩만 들어감
  const old = migrated({ version: 1, workouts: [], routines: [{ id: 'r-a', name: 'A', days: [1], items: [] }] });
  assert.equal(new Set(old.routines.map((r) => r.id)).size, old.routines.length);
  assert.equal(old.routines.filter((r) => r.cat === 'bodyweight').length, 4);
});

test('맨몸 운동만 한 날은 무게 대신 횟수로 비교', () => {
  const s = sample();
  const last = workout('a', addDays(today(), -3), [{ exId: 'bw-squat', sets: [set('', 15), set('', 15)] }, { exId: 'plank', sets: [set('', 30)] }], { routineId: 'r-bw-full' });
  const now = workout('b', today(), [{ exId: 'bw-squat', sets: [set('', 18), set('', 18)] }, { exId: 'plank', sets: [set('', 40)] }], { routineId: 'r-bw-full' });
  s.workouts = [last, now];
  const r = workoutSummary(s, now);
  assert.equal(r.volume, 0);
  assert.equal(r.volumeDiff, null);
  assert.equal(r.reps, 36);
  assert.equal(Math.round(r.repsDiff), 20);
  assert.deepEqual(r.records.map((x) => x.text), ['18회', '40초']);
});

test('기록 글자: 무게가 없으면 횟수만', () => {
  assert.equal(setsText([set('', 15), set(0, 12), set(5, 10)], 'reps'), '15회, 12회, 5×10');
  assert.equal(setsText([set('', 30), set(10, 20)], 'sec'), '30초, 10kg×20초');
});

test('운동 id는 겹치지 않음', () => assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length));
