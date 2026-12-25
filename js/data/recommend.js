// 운동별 추천 세트·횟수·무게
// 세트 수는 주당 운동 횟수, 시작 무게는 체중·성별로 정함. 기록이 생기면 지난 기록이 기준
// 루틴에 적힌 횟수('최대', '좌우 10', '30초' 등)는 그대로 두고 세트 수와 무게만 추천함
import { EX_BY_ID } from './exercises.js';
import { currentWeight, profileReady, exerciseHistory } from '../analysis.js';
import { addDays, today } from '../store.js';

const BIG = new Set(('back-squat deadlift romanian-deadlift bench-press incline-db-press db-shoulder-press barbell-row pull-up lat-pulldown dips leg-press db-lunge barbell-ohp '
  + 'close-grip-bench db-bench push-up one-arm-row seated-row bulgarian-split-squat goblet-squat hip-thrust zercher-squat db-snatch turkish-getup towel-pullup db-thruster').split(' '));
const BODY = new Set(['pull-up', 'towel-pullup', 'dips', 'push-up', 'hanging-leg-raise', 'back-extension', 'plank']);

// 처음 시작하는 남성 기준 체중 대비 무게. 덤벨은 덤벨 1개 무게. 머신·케이블은 기구마다 달라서 숫자를 정하지 않음
// [체중 대비 비율, 가장 가벼운 무게]: 올림픽 바는 20kg, EZ바는 10kg
const BAR = {
  'back-squat': [0.6, 20], deadlift: [0.8, 20], 'romanian-deadlift': [0.6, 20], 'bench-press': [0.5, 20], 'barbell-row': [0.45, 20],
  'barbell-ohp': [0.3, 20], 'close-grip-bench': [0.4, 20], 'zercher-squat': [0.4, 20], 'hip-thrust': [0.7, 20],
  'barbell-curl': [0.25, 10], 'skull-crusher': [0.2, 10],
};
const DUMBBELL = {
  'incline-db-press': 0.17, 'db-shoulder-press': 0.13, 'db-lunge': 0.14, 'db-curl': 0.1, 'triceps-extension': 0.15, 'lateral-raise': 0.07,
  'rear-delt-fly': 0.06, shrug: 0.25, 'hammer-curl': 0.11, 'incline-curl': 0.08, 'wrist-curl': 0.08, 'db-bench': 0.2, 'db-fly': 0.11,
  'one-arm-row': 0.25, 'bulgarian-split-squat': 0.1, 'goblet-squat': 0.22, 'db-snatch': 0.15, 'turkish-getup': 0.08, 'db-thruster': 0.12,
};
const ONE_DUMBBELL = new Set(['goblet-squat', 'triceps-extension']);
const NOTES = {
  'neck-flexion': '2.5kg 원판부터 아주 천천히. 통증이 있으면 바로 멈추세요',
  'neck-extension': '2.5kg 원판부터 아주 천천히. 통증이 있으면 바로 멈추세요',
  'front-plate-raise': '5kg 원판부터 가볍게',
  'plate-halo': '5kg 원판부터 가볍게',
  'plate-steering': '5kg 원판부터 가볍게',
  'plate-pinch': '가벼운 원판 2장을 맞대고 버티세요',
  plank: '자세가 무너지기 전까지',
  'pull-up': '맨몸으로. 어려우면 랫풀다운으로 먼저 힘을 키우세요',
  'towel-pullup': '맨몸으로. 어려우면 풀업부터 하세요',
  dips: '맨몸으로. 어깨가 아프면 벤치프레스로 바꾸세요',
  'push-up': '어려우면 무릎을 대고, 쉬워지면 발을 의자에 올려요',
};
// 집에서 하는 맨몸 운동: [처음 횟수, 쉬는 시간(초), 쉽게·어렵게 하는 법]
const HOME = {
  'bw-squat': ['15-20', 60, '20번이 쉬워지면 내려갈 때 3초씩 세거나 책가방을 메고 해요'],
  'bw-lunge': ['각 10-12', 60, '휘청거리면 벽을 짚고, 쉬워지면 책가방을 메고 해요'],
  'glute-bridge': ['15-20', 45, '쉬워지면 한 발을 들고 한쪽씩 해요'],
  superman: ['12-15', 45, '위에서 1~2초 멈춰요. 허리가 아프면 낮게 들거나 쉬어요'],
  'pike-push-up': ['6-12', 60, '어려우면 무릎을 살짝 굽히고, 쉬워지면 발을 의자에 올려요'],
  'diamond-push-up': ['6-12', 60, '어려우면 무릎을 대거나 손을 조금 벌려요'],
  'hindu-push-up': ['8-12', 60, '천천히 이어서 해요. 허리가 아프면 일반 푸시업으로 바꿔요'],
  'side-plank': ['좌우 20-30초', 30, '어려우면 아래쪽 무릎을 바닥에 대요'],
  'mountain-climber': ['20-40초', 45, '빠르기보다 무릎을 끝까지 당겨요. 배에 힘이 풀리면 멈춰요'],
  sprawl: ['8-12', 60, '숨이 차면 횟수를 줄여요. 층간 소음이 걱정되면 발을 한 발씩 빼요'],
};

export const gymDays = (s) => s.profile.gymDays || 2;

const isNeck = (id) => id.startsWith('neck-');

// 주 1~2회면 큰 근육 운동은 한 번에 한 세트 더
export const recSets = (state, exId) => (isNeck(exId) ? 2 : BIG.has(exId) && gymDays(state) <= 2 ? 4 : 3);

function defaultReps(e) {
  if (HOME[e.id]) return HOME[e.id][0];
  if (e.unit === 'sec') return '20-40초';
  if (isNeck(e.id)) return '12-15';
  if (e.id === 'db-snatch' || e.id === 'turkish-getup') return '3-5';
  if (['pull-up', 'towel-pullup', 'dips'].includes(e.id)) return '5-10';
  if (e.id === 'push-up' || e.id === 'hanging-leg-raise') return '8-15';
  return BIG.has(e.id) ? '6-10' : '10-15';
}

const round = (v, step) => Math.round(v / step) * step;

// 지난번 가장 무거운 세트들을 보고 다음 무게를 정함
function fromHistory(last, reps, sets, step, unit) {
  const w = Math.max(...last.sets.map((x) => Number(x.w) || 0));
  if (!w) return null;
  const nums = String(reps).match(/\d+/g)?.map(Number); // '최대'처럼 숫자가 없으면 무게를 바꾸지 않음
  const done = last.sets.filter((x) => Number(x.w) === w).map((x) => Number(x.r) || 0);
  const [lo, hi] = nums ? [nums[0], nums[nums.length - 1]] : [null, null];
  if (hi && done.length >= Math.min(sets, 3) && done.every((r) => r >= hi)) return { weight: w + step, note: `지난번 ${w}kg을 다 채워서 올려요` };
  if (lo && done.every((r) => r > 0 && r < lo - 1) && w > step) return { weight: w - step, note: `지난번 ${w}kg은 ${unit}가 모자라서 낮춰요` };
  return { weight: w, note: hi ? `지난번 무게로 ${hi}${unit === '시간' ? '초' : '회'}까지 늘려요` : '지난번 무게 그대로' };
}

// 최근 자세 체크에서 많이 틀렸으면 그 이유 (이때는 횟수를 채웠어도 무게를 올리지 않음)
export function formHold(state, exId) {
  const last = state.forms.filter((f) => f.exId === exId && f.total && f.date >= addDays(today(), -21)).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).pop();
  return last && last.good / last.total < 0.6 ? last.issues[0]?.name || '고칠 점' : null;
}

export function recommend(state, exId, reps) {
  const e = EX_BY_ID[exId];
  const w = currentWeight(state);
  if (!e || !profileReady(state.profile) || !w) return null;
  const sec = e.unit === 'sec';
  const rec = { sets: recSets(state, exId), reps: String(reps || defaultReps(e)), rest: HOME[exId]?.[1] || (BIG.has(exId) ? 150 : 75), weight: null, note: '' };

  const bar = BAR[exId];
  const db = DUMBBELL[exId];
  const last = exerciseHistory(state, exId, 1)[0];
  const lastW = last ? Math.max(...last.sets.map((x) => Number(x.w) || 0)) : 0;
  const step = db && lastW < 10 ? 1 : db ? 2 : 2.5;
  // 트레이너 제안으로 정한 무게는 다음 한 번만 씀
  const plan = state.nextKg?.[exId];
  if (plan && exerciseHistory(state, exId, Infinity).length <= plan.n) return Object.assign(rec, { weight: plan.kg, note: '트레이너와 정한 무게예요' });
  const past = last && fromHistory(last, rec.reps, rec.sets, step, sec ? '시간' : '횟수');
  const hold = past?.weight > lastW && formHold(state, exId);
  if (hold) return Object.assign(rec, { weight: lastW, note: `자세 체크에서 고칠 점(${hold})이 있어서 무게는 그대로 두고 자세부터 잡아요` });
  if (past) return Object.assign(rec, past);

  if (bar || db) {
    const base = w * (bar ? bar[0] : db) * (state.profile.sex === 'female' ? 0.6 : 1);
    rec.weight = bar ? Math.max(bar[1], round(base, 2.5)) : Math.max(2, round(base, base < 10 ? 1 : 2));
    const kind = bar ? (bar[1] === 10 ? 'EZ바 무게 포함' : '바 20kg 포함') : ONE_DUMBBELL.has(exId) ? '덤벨 1개' : '덤벨 한쪽 무게';
    rec.note = `처음 시작 기준 (${kind}). 빈 바나 가벼운 무게로 자세부터 확인하세요`;
  } else {
    rec.note = HOME[exId]?.[2] || NOTES[exId] || (BODY.has(exId) ? '맨몸으로. 다 채우기 쉬워지면 무게를 더해요' : '여유 있게 채울 수 있는 가벼운 무게부터 올려 보세요');
  }
  return rec;
}
