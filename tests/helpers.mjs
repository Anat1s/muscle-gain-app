// 테스트용 상태 만들기 (실제 사용자 값이 아니라 예시 숫자)
import { load, importJSON, addDays, today } from '../js/store.js';

export function sample(patch = {}) {
  const s = structuredClone(load());
  Object.assign(s.profile, { sex: 'male', age: 30, heightCm: 180, weightKg: 60, goalWeightKg: 68, activity: 1.375, gymDays: 2 });
  return Object.assign(s, patch);
}
// 하루씩 perWeek kg/주로 늘어나는 체중 기록
export function rising(from, perWeek, days = 28) {
  return Array.from({ length: days }, (_, i) => ({ date: addDays(today(), i - days + 1), kg: from + (perWeek / 7) * i }));
}
export const eaten = (kcal, days = 10) => Array.from({ length: days }, (_, i) => ({ id: `m${i}`, date: addDays(today(), -i - 1), name: '밥', qty: 1, kcal, p: 80, c: 0, f: 0 }));
export const set = (w, r, done = true) => ({ w, r, done });
export const workout = (id, date, entries, extra = {}) => ({ id, date, name: '전신', routineId: null, entries, ...extra });
export const migrated = (data) => { importJSON(JSON.stringify(data)); return load(); };
