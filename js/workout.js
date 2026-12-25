// 운동 기록을 만들고 읽는 도구 (여러 화면에서 같이 씀)
import { load, parseDate, dateKey, addDays } from './store.js';
import { profileReady } from './analysis.js';
import { recommend, recSets } from './data/recommend.js';
import { EX_BY_ID } from './data/exercises.js';

export function routineForDay(state, key) {
  const dow = parseDate(key).getDay();
  return state.routines.find((r) => r.days.includes(dow)) || null;
}
export function workoutOn(state, key) {
  return state.workouts.find((w) => w.date === key) || null;
}
// 지금 운동을 기록할 날. 밤 12시를 넘겨도 하던 운동(시작한 지 4시간 안, 아직 안 끝냄)을 이어서 씀
export function workDay(state, now = Date.now()) {
  const d = dateKey(new Date(now));
  const y = addDays(d, -1);
  const wo = workoutOn(state, y);
  return wo?.startedAt && !wo.endedAt && now - wo.startedAt < 4 * 3600e3 && !workoutOn(state, d) ? y : d;
}
export function lastSets(state, exId, beforeDate) {
  const wo = state.workouts
    .filter((w) => w.date < beforeDate && w.entries.some((e) => e.exId === exId && e.sets.some((s) => s.done)))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!wo) return null;
  return wo.entries.find((e) => e.exId === exId).sets.filter((s) => s.done);
}
export function setsText(sets, unit) {
  // 무게가 있으면 60×8, 맨몸이면 15회
  return sets.map((s) => (unit === 'sec' ? `${s.w ? s.w + 'kg×' : ''}${s.r}초` : Number(s.w) ? `${s.w}×${s.r}` : `${s.r}회`)).join(', ');
}
export function newEntry(exId, n = 3) {
  return { exId, sets: Array.from({ length: n }, () => ({ w: '', r: '', done: false })) };
}
// 자동 추천(기본 켜짐): 프로필이 있으면 세트 수를 추천값으로. 직접 고친 세트 수는 그대로 둠
export const autoOn = (s) => s.profile.autoSets !== false && !!profileReady(s.profile);
export const setsOf = (s, it) => (autoOn(s) && !it.custom ? recSets(s, it.exId) : it.sets);
export const shownRoutine = (s, r) => ({ ...r, items: r.items.map((it) => ({ ...it, sets: setsOf(s, it) })) });
export function routineEntry(i) {
  const s = load();
  const sets = setsOf(s, i);
  const weight = autoOn(s) ? recommend(s, i.exId, i.reps)?.weight ?? null : null;
  return { ...newEntry(i.exId, Number(sets) || 3), target: { sets, reps: i.reps, rest: i.rest || null, weight } };
}
export function addedEntry(exId) {
  const s = load();
  const r = autoOn(s) ? recommend(s, exId) : null;
  return r ? { ...newEntry(exId, r.sets), target: { sets: r.sets, reps: r.reps, rest: r.rest, weight: r.weight } } : newEntry(exId);
}

// 아직 안 한 세트의 기본값: 앞 세트에서 쓴 값 → 추천 무게 → 지난번 기록 → 목표 횟수
export function setDefaults(state, wo, ei, si) {
  const e = wo.entries[ei];
  const prev = lastSets(state, e.exId, wo.date);
  const before = e.sets[si - 1];
  const same = prev?.[si] || prev?.[prev.length - 1];
  const target = Number(String(e.target?.reps ?? '').match(/\d+/)?.[0]) || '';
  return { w: before?.w || e.target?.weight || same?.w || '', r: same?.r || before?.r || target };
}
export function completeSet(state, wo, ei, si) {
  const st = wo.entries[ei].sets[si];
  if (!st.done) {
    const d = setDefaults(state, wo, ei, si);
    if (st.w === '') st.w = d.w;
    if (st.r === '') st.r = d.r;
  }
  st.done = !st.done;
}
export const remaining = (wo) => wo.entries.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
// 이어서 할 운동: 아직 안 끝난 첫 운동 (다 끝났으면 마지막 운동)
export function focusEntry(wo) {
  const i = wo.entries.findIndex((e) => e.sets.some((s) => !s.done));
  return i < 0 ? wo.entries.length - 1 : i;
}
// 무게 버튼을 한 번 누를 때 바뀌는 kg (헬스장에 있는 무게 간격)
export function weightStep(exId, w) {
  if (!EX_BY_ID[exId]?.equip.includes('덤벨')) return 2.5;
  return Number(w) < 10 ? 1 : 2;
}
// 요일이 정해진 루틴 중 가장 오래 안 한 것 (쉬는 날이지만 운동하러 갈 때)
export function nextRoutine(state) {
  const last = (r) => state.workouts.reduce((d, w) => (w.routineId === r.id && w.date > d ? w.date : d), '');
  return state.routines.filter((r) => r.days.length && r.items.length)
    .sort((a, b) => last(a).localeCompare(last(b)) || Math.min(...a.days) - Math.min(...b.days))[0] || null;
}
