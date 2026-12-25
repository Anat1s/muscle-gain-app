// 증량 목표 계산과 진행 분석
// 근거:
// - 기초대사량: Mifflin-St Jeor 공식
// - 린벌크 증가 속도: 주당 체중의 약 0.25~0.75% (초보자·마른 사람은 위쪽, 경력자는 아래쪽)
// - 단백질: 체중 1kg당 1.6~2.2g
// - 근비대 세트 수: 부위별 주 10~20세트
import { EX_BY_ID } from './data/exercises.js';
import { TARGETS } from './demo/muscles.js';
import { addDays, parseDate, today } from './store.js';

export const ACTIVITY = [
  { v: 1.375, label: '가벼움 (운동 주 1~3회)' },
  { v: 1.55, label: '보통 (운동 주 3~5회)' },
  { v: 1.725, label: '많음 (운동 주 6~7회 또는 몸 쓰는 일)' },
];

export const RATE_BAND = [0.0025, 0.0075]; // 주당 체중 대비 증가율 (이 범위가 '적정')

export function currentWeight(state) {
  const w = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
  return w.length ? w[w.length - 1].kg : state.profile.weightKg;
}

export function profileReady(p) {
  return p.age && p.heightCm && p.weightKg;
}

export function bmr(p, weight) {
  const base = 10 * weight + 6.25 * p.heightCm - 5 * p.age;
  return p.sex === 'female' ? base - 161 : base + 5;
}

export function targets(state) {
  const p = state.profile;
  const w = currentWeight(state);
  if (!profileReady(p) || !w) return null;
  const tdee = bmr(p, w) * p.activity;
  const auto = Math.round((tdee + p.surplus) / 10) * 10;
  const kcal = state.kcalOverride || auto;
  const protein = Math.round(w * p.proteinPerKg);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { tdee: Math.round(tdee), auto, kcal, protein, fat, carbs, weight: w };
}

export function dayTotals(state, date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, n: 0 };
  for (const m of state.meals) {
    if (m.date !== date) continue;
    t.kcal += m.kcal; t.p += m.p; t.c += m.c || 0; t.f += m.f || 0; t.n++;
  }
  return t;
}

// 체중: 날짜별 마지막 기록 + 7일 이동평균
export function weightSeries(state, days = 60) {
  const end = today();
  const start = addDays(end, -days + 1);
  const byDate = new Map();
  [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).forEach((w) => byDate.set(w.date, w.kg));
  const pts = [];
  for (const [date, kg] of byDate) if (date >= start && date <= end) pts.push({ date, kg });
  const avg = pts.map((p) => {
    const from = addDays(p.date, -6);
    const win = pts.filter((q) => q.date >= from && q.date <= p.date);
    return { date: p.date, kg: win.reduce((s, q) => s + q.kg, 0) / win.length };
  });
  return { pts, avg };
}

// 최근 21일 체중의 선형 회귀 기울기 (kg/주)
export function weightRate(state) {
  const end = today();
  const from = addDays(end, -20);
  const pts = state.weights.filter((w) => w.date >= from && w.date <= end);
  if (pts.length < 4) return null;
  const xs = pts.map((p) => (parseDate(p.date) - parseDate(from)) / 86400000);
  const span = Math.max(...xs) - Math.min(...xs);
  if (span < 7) return null;
  const ys = pts.map((p) => p.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  const perDay = den ? num / den : 0;
  return { kgPerWeek: perDay * 7, span: Math.round(span), n: pts.length };
}

export function recentIntake(state, days = 14) {
  const end = addDays(today(), -1); // 오늘은 아직 진행 중이라 제외
  const res = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(end, -i);
    const t = dayTotals(state, d);
    res.push({ date: d, ...t });
  }
  const logged = res.filter((r) => r.n > 0);
  const avgKcal = logged.length ? logged.reduce((s, r) => s + r.kcal, 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((s, r) => s + r.p, 0) / logged.length : 0;
  return { days: res, logged: logged.length, avgKcal, avgP };
}

// 분석 결과 + 다음 행동 추천
export function analyze(state) {
  const tg = targets(state);
  if (!tg) {
    return { level: 'setup', title: '프로필을 먼저 입력하세요', text: '설정에서 나이·키·체중을 입력하면 목표 칼로리와 단백질을 계산해요.' };
  }
  const rate = weightRate(state);
  const intake = recentIntake(state);
  const w = tg.weight;
  const lo = w * RATE_BAND[0];
  const hi = w * RATE_BAND[1];
  const base = { rate, intake, band: [lo, hi], targets: tg };

  if (!rate) {
    return { ...base, level: 'info', title: '체중 기록이 더 필요해요', text: '아침 공복, 화장실 다녀온 뒤 주 3회 이상 재 주세요. 7일 이상 기록이 쌓이면 증가 속도를 분석해요.' };
  }
  if (intake.logged < 5) {
    return { ...base, level: 'info', title: '식단 기록이 더 필요해요', text: `최근 2주 중 ${intake.logged}일만 기록했어요. 5일 이상 기록하면 칼로리 조정을 추천할 수 있어요.` };
  }
  const adherence = intake.avgKcal / tg.kcal;
  const r = rate.kgPerWeek;
  const pct = ((r / w) * 100).toFixed(2);
  if (r < lo) {
    if (adherence < 0.9) {
      return { ...base, level: 'warn', title: '목표 칼로리를 다 못 먹고 있어요', text: `최근 평균 ${Math.round(intake.avgKcal)}kcal로 목표의 ${Math.round(adherence * 100)}%예요. 칼로리를 올리기 전에 먼저 목표를 채워 보세요. 우유·땅콩버터·밥 반 공기 추가가 쉬워요.` };
    }
    return { ...base, level: 'up', delta: 150, title: '증가 속도가 느려요', text: `주당 ${r.toFixed(2)}kg (${pct}%)로 목표 범위(${lo.toFixed(2)}~${hi.toFixed(2)}kg)보다 느려요. 하루 150kcal를 더해 보세요.` };
  }
  if (r > hi) {
    return { ...base, level: 'down', delta: -150, title: '너무 빨리 늘고 있어요', text: `주당 ${r.toFixed(2)}kg (${pct}%)예요. 이 속도면 지방이 많이 붙을 수 있어요. 하루 150kcal를 줄여 보세요.` };
  }
  return { ...base, level: 'good', title: '좋은 속도예요', text: `주당 ${r.toFixed(2)}kg (${pct}%)로 목표 범위 안이에요. 지금 식단과 운동을 그대로 유지하세요.` };
}

// 주간 운동 분석
export function weekStart(key) {
  const d = parseDate(key);
  const day = (d.getDay() + 6) % 7; // 월요일 시작
  return addDays(key, -day);
}

export function setVolume(s) {
  return (Number(s.w) || 0) * (Number(s.r) || 0);
}

export function weeklyVolume(state, weeks = 8) {
  const thisWeek = weekStart(today());
  const res = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i);
    const we = addDays(ws, 6);
    let vol = 0;
    let sets = 0;
    for (const wo of state.workouts) {
      if (wo.date < ws || wo.date > we) continue;
      for (const e of wo.entries) {
        for (const s of e.sets) {
          if (!s.done) continue;
          sets++;
          if ((EX_BY_ID[e.exId]?.unit || 'reps') === 'reps') vol += setVolume(s);
        }
      }
    }
    res.push({ week: ws, vol, sets });
  }
  return res;
}

// 부위별 세트 수. 기본은 이번 주 월요일부터 (주동근은 1세트, 보조근은 0.5세트로 계산)
export function muscleSets(state, ws = weekStart(today())) {
  const counts = {};
  for (const wo of state.workouts) {
    if (wo.date < ws) continue;
    for (const e of wo.entries) {
      const ex = EX_BY_ID[e.exId];
      if (!ex) continue;
      const done = e.sets.filter((s) => s.done).length;
      ex.muscles.forEach((m, i) => { counts[m] = (counts[m] || 0) + done * (i === 0 ? 1 : 0.5); });
    }
  }
  return counts;
}

// 세부 근육별 세트 수 (3D 근육 지도용). 주로 쓰는 근육은 1세트, 돕는 근육은 0.5세트로 계산
export function detailSets(state, from = weekStart(today()), to = today()) {
  const counts = {};
  for (const wo of state.workouts) if (wo.date >= from && wo.date <= to) addDetail(counts, wo);
  return counts;
}
function addDetail(counts, wo) {
  for (const e of wo.entries) {
    const t = TARGETS[EX_BY_ID[e.exId]?.demo];
    const done = e.sets.filter((s) => s.done).length;
    if (!t || !done) continue;
    t.main.forEach((m) => { counts[m] = (counts[m] || 0) + done; });
    t.sub.forEach((m) => { counts[m] = (counts[m] || 0) + done * 0.5; });
  }
}

// 요일이 정해진 날 (0=일). 주당 운동 횟수와 비교할 때 씀
export const scheduledDays = (state) => [...new Set(state.routines.flatMap((r) => r.days))].sort();

// 운동 마무리: 세트·무게 합계, 같은 루틴 지난번과 비교, 최고 기록
export function workoutSummary(state, wo) {
  const doneOf = (w, exId) => w.entries.filter((e) => !exId || e.exId === exId).flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ...s, exId: e.exId })));
  const isSec = (id) => EX_BY_ID[id]?.unit === 'sec';
  const volumeOf = (w) => doneOf(w).reduce((t, s) => t + (isSec(s.exId) ? 0 : setVolume(s)), 0);
  const repsOf = (w) => doneOf(w).reduce((t, s) => t + (isSec(s.exId) ? 0 : Number(s.r) || 0), 0);
  const past = state.workouts.filter((w) => w.id !== wo.id && w.date <= wo.date);
  const last = wo.routineId
    ? past.filter((w) => w.routineId === wo.routineId && doneOf(w).length).sort((a, b) => b.date.localeCompare(a.date))[0] || null : null;
  const volume = volumeOf(wo);
  const reps = repsOf(wo);
  const grow = (now, before) => (last && before(last) ? ((now - before(last)) / before(last)) * 100 : null);
  const records = [];
  const firsts = [];
  for (const exId of new Set(wo.entries.map((e) => e.exId))) {
    const now = doneOf(wo, exId);
    if (!now.length) continue;
    const old = past.flatMap((w) => doneOf(w, exId));
    if (!old.length) { firsts.push(exId); continue; }
    // 무게가 있으면 추정 최대 무게, 맨몸·버티기는 횟수·시간으로 비교
    const weighted = !isSec(exId) && now.some((s) => Number(s.w));
    const score = (s) => (weighted ? e1rm(s.w, s.r) : Number(s.r) || 0);
    const best = now.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (score(best) > Math.max(...old.map(score)) + 1e-6) {
      records.push({ exId, text: `${Number(best.w) ? `${best.w}kg × ` : ''}${best.r}${isSec(exId) ? '초' : '회'}` });
    }
  }
  const counts = {};
  addDetail(counts, wo);
  return {
    sets: doneOf(wo).length, volume, reps, records, firsts, last,
    volumeDiff: grow(volume, volumeOf),
    repsDiff: grow(reps, repsOf), // 맨몸 운동만 한 날은 무게 대신 횟수로 비교
    minutes: wo.startedAt && wo.endedAt > wo.startedAt ? Math.round((wo.endedAt - wo.startedAt) / 60000) : null,
    muscles: Object.keys(counts).sort((a, b) => counts[b] - counts[a]), counts,
  };
}

// Epley 공식으로 추정 1RM
export function e1rm(w, r) {
  w = Number(w); r = Number(r);
  if (!w || !r) return 0;
  return r === 1 ? w : w * (1 + r / 30);
}

export function exerciseHistory(state, exId, limit = 6) {
  return state.workouts
    .filter((wo) => wo.entries.some((e) => e.exId === exId && e.sets.some((s) => s.done)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .map((wo) => {
      const e = wo.entries.find((x) => x.exId === exId);
      const sets = e.sets.filter((s) => s.done);
      const best = sets.reduce((b, s) => (e1rm(s.w, s.r) > e1rm(b.w, b.r) ? s : b), sets[0]);
      return { date: wo.date, sets, best, e1rm: e1rm(best.w, best.r) };
    });
}

// 체지방·근육 1kg 증가에 필요한 잉여 열량 (대략값)
export const KCAL_PER_KG = 7700;

export function bmi(kg, heightCm) {
  const v = kg / (heightCm / 100) ** 2;
  // 대한비만학회 기준
  const label = v < 18.5 ? '저체중' : v < 23 ? '정상' : v < 25 ? '과체중' : '비만';
  return { v, label };
}

// 증량 계획: 하루 칼로리, 주당 예상 증가량, 목표까지 걸리는 기간, 4주 간격 일정표
export function gainPlan(state) {
  const tg = targets(state);
  if (!tg) return null;
  const p = state.profile;
  const w = tg.weight;
  const surplus = tg.kcal - tg.tdee;
  const perWeek = Math.max(0, (surplus * 7) / KCAL_PER_KG);
  const goal = p.goalWeightKg || null;
  const left = goal ? goal - w : null;
  const weeks = left > 0 && perWeek > 0 ? Math.ceil(left / perWeek - 1e-9) : null;
  const rows = [];
  const end = weeks ?? 12;
  const step = Math.max(4, Math.ceil(end / 32) * 4); // 표는 8줄 안팎
  for (let n = 0; ; n = Math.min(end, n + step)) {
    const kg = weeks ? Math.min(goal, w + perWeek * n) : w + perWeek * n;
    // 체중이 늘면 유지 칼로리도 올라감
    const kcal = Math.round((bmr(p, kg) * p.activity + surplus) / 10) * 10;
    rows.push({ week: n, date: addDays(today(), n * 7), kg, kcal });
    if (n >= end) break;
  }
  const first = [...state.weights].sort((a, b) => a.date.localeCompare(b.date))[0];
  const start = first ? first.kg : w;
  const progress = goal && goal > start ? Math.min(1, Math.max(0, (w - start) / (goal - start))) : null;
  return {
    tg, surplus, perWeek, goal, left, weeks, rows, start, progress,
    doneDate: weeks ? addDays(today(), weeks * 7) : null,
    bmiNow: bmi(w, p.heightCm), bmiGoal: goal ? bmi(goal, p.heightCm) : null,
  };
}

// 체중 분석표: 주별 평균과 직전 기록 주 대비 변화 (최근 8주)
export function weeklyWeights(state, count = 8) {
  const by = new Map();
  for (const w of state.weights) {
    const k = weekStart(w.date);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(w.kg);
  }
  const weeks = [...by.keys()].sort().map((week) => {
    const list = by.get(week);
    return { week, n: list.length, avg: list.reduce((a, b) => a + b, 0) / list.length };
  });
  return weeks.map((r, i) => {
    const prev = weeks[i - 1];
    if (!prev) return { ...r, diff: null, judge: null };
    const gap = Math.round((parseDate(r.week) - parseDate(prev.week)) / (7 * 86400000));
    const diff = (r.avg - prev.avg) / gap;
    const judge = diff < prev.avg * RATE_BAND[0] ? 'slow' : diff > prev.avg * RATE_BAND[1] ? 'fast' : 'good';
    return { ...r, diff, judge };
  }).slice(-count).reverse();
}
