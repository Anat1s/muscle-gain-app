// 내 몸 화면의 계산: 근육 지도(세트 수 → 진하기)와 몸 성장(체중 → 마네킹 모양)
import { addDays, today } from './store.js';
import { detailSets, gainPlan, bmi } from './analysis.js';
import { EXERCISES } from './data/exercises.js';
import { TARGETS } from './demo/muscles.js';

export const RANGES = { today: ['오늘', 0], week: ['최근 7일', 6], month: ['최근 4주', 27] };
export const FULL_SETS = 10; // 일주일에 이만큼이면 가장 진한 초록

// 기간 안의 근육별 세트 수. 4주는 일주일 평균으로
export function mapCounts(state, range) {
  const [, back] = RANGES[range];
  const counts = detailSets(state, addDays(today(), -back), today());
  if (range === 'month') for (const k of Object.keys(counts)) counts[k] /= 4;
  return counts;
}
export function mapLevels(counts) {
  return Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, n > 0 ? 0.2 + 0.8 * Math.min(1, n / FULL_SETS) : 0]));
}

// 근육마다 쓰는 운동 (주로 쓰는 것 먼저)
export function exercisesFor(muscle) {
  const has = (k) => EXERCISES.filter((e) => TARGETS[e.demo]?.[k].includes(muscle));
  return { main: has('main'), sub: has('sub') };
}

// 몸이 커 보이는 데 중요한 근육 중 가장 적게 쓴 것
const BIG = ['chest', 'lats', 'quads', 'sideDelt', 'glutes', 'hams', 'midback', 'triceps', 'biceps', 'rearDelt', 'abs', 'calves'];
export function leastUsed(counts, n = 3) {
  return [...BIG].sort((a, b) => (counts[a] || 0) - (counts[b] || 0)).slice(0, n);
}

// 마른 모양의 세기(0 = 근육이 큰 모델 그대로, 1 = 마른 몸)
export const slimFor = (v) => Math.min(1, Math.max(0, 1 - (v - 18.3) * 0.16));

// 시작 체중 → 목표 체중 사이 어디까지 왔는지와 그때의 마네킹 모양
export function growth(state) {
  const plan = gainPlan(state);
  if (plan?.progress == null) return null;
  const h = state.profile.heightCm;
  const start = slimFor(bmi(plan.start, h).v);
  // 목표 모양은 차이가 눈에 보이게 실제 BMI보다 근육을 조금 더 붙임
  const goal = Math.max(0, Math.min(start - 0.3, slimFor(bmi(plan.goal, h).v) - 0.3));
  return {
    start: plan.start, now: plan.tg.weight, goal: plan.goal, progress: plan.progress, weeks: plan.weeks, doneDate: plan.doneDate,
    slim: { start: Math.max(start, 0.3), now: Math.max(start, 0.3) + (goal - Math.max(start, 0.3)) * plan.progress, goal },
  };
}
