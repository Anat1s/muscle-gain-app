import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, rising, eaten, set, workout } from './helpers.mjs';
import { addDays, today, parseDate } from '../js/store.js';
import { targets, dayTotals } from '../js/analysis.js';
import { recommend } from '../js/data/recommend.js';
import { EX_BY_ID } from '../js/data/exercises.js';
import { routineMinutes } from '../js/data/routines.js';
import {
  todayTip, menuIdeas, weightCheck, weekReview, shortRoutine, painText, quickAnswer, QUICK_ASK,
  stateText, askText, chatHistory, parseAnswer, checkAnswer, applyProposal, undoProposal, SCHEMA, SYSTEM, trimChat,
} from '../js/trainer-core.js';

const at = (h, m = 0) => { const d = parseDate(today()); d.setHours(h, m); return d; };
const meal = (kcal, p = 20, date = today(), name = '밥') => ({ id: `m${kcal}${date}`, date, name, qty: 1, kcal, p, c: 0, f: 0 });
const squat = (date, w = 40, reps = [10, 10, 10, 10]) => workout(`w${date}`, date, [{ exId: 'back-squat', sets: reps.map((r) => set(w, r)) }]);
const form = (exId, total, good, date = today(), issues = [{ id: 'kneeIn', name: '무릎이 모여요', count: total - good, level: 2 }]) => ({ id: `f${date}`, date, at: 1, exId, view: 'side', unit: '번', total, good, issues });

// ---------- 메뉴 추천 ----------
test('메뉴 추천: 지금 시간대에 맞는 메뉴 3개, 남은 양에서 이번 끼니 몫만큼', () => {
  const s = sample({ meals: [meal(500)] });
  const list = menuIdeas(s, { now: at(12) });
  assert.equal(list.length, 3);
  const left = targets(s).kcal - 500;
  for (const m of list) {
    assert.equal(m.kind, 'meal');
    assert.equal(m.slot, '점심');
    assert.ok(m.kcal > left * 0.25 && m.kcal < left * 0.6, `${m.title} ${m.kcal} / ${left}`);
    assert.ok(Math.abs(m.kcal - m.items.reduce((t, i) => t + i.kcal, 0)) < 1);
    assert.ok(m.p > 0);
  }
  assert.equal(new Set(list.map((m) => m.title)).size, 3);
});
test('메뉴 추천: 한 끼가 1000kcal를 넘지 않고, 밤에는 가볍게', () => {
  const s = sample({ meals: [] });
  for (const m of menuIdeas(s, { now: at(19) })) assert.ok(m.kcal <= 1050, `${m.title} ${m.kcal}`);
  for (const m of menuIdeas(s, { now: at(22) })) { assert.equal(m.slot, '자기 전'); assert.ok(m.kcal <= 480, `${m.title} ${m.kcal}`); }
});
test('메뉴 추천: 조금만 남았으면 간단한 것으로, 남은 양을 많이 넘지 않게', () => {
  for (const gap of [100, 150, 250, 350]) {
    const s = sample();
    s.meals = [meal(targets(s).kcal - gap)];
    const list = menuIdeas(s, { now: at(19) });
    assert.ok(list.length >= 1);
    for (const m of list) { assert.equal(m.slot, '간식'); assert.ok(m.kcal <= Math.max(gap * 1.12, 140), `${gap}: ${m.title} ${m.kcal}`); }
    assert.equal(new Set(list.map((m) => m.title)).size, list.length);
  }
});
test('메뉴 추천: 다른 걸로를 누르면 순서가 바뀜', () => {
  const s = sample({ meals: [] });
  const names = [0, 1, 2].map((shift) => menuIdeas(s, { now: at(12), shift, n: 1 })[0].title);
  assert.equal(new Set(names).size, 3);
});
test('메뉴 추천: 목표를 채웠거나 프로필이 없으면 비움', () => {
  const s = sample();
  s.meals = [meal(targets(s).kcal)];
  assert.deepEqual(menuIdeas(s, { now: at(20) }), []);
  assert.deepEqual(menuIdeas(sample({ profile: {} }), { now: at(12) }), []);
});

// ---------- 홈 한마디 ----------
test('홈 한마디: 프로필이 없으면 나오지 않음', () => {
  assert.equal(todayTip(sample({ profile: {} }), at(9)), null);
});
test('홈 한마디: 아침에는 어제 부족했던 만큼을, 저녁에는 남은 양과 메뉴를 말함', () => {
  const s = sample();
  const goal = targets(s).kcal;
  s.meals = [meal(goal - 600, 60, addDays(today(), -1))];
  const am = todayTip(s, at(8));
  assert.match(am.text, /어제/);
  assert.match(am.text, /600kcal/);
  s.meals.push(meal(goal - 500, 60));
  const pm = todayTip(s, at(20));
  assert.match(pm.text, /500kcal/);
  assert.ok(pm.idea && pm.text.includes(pm.idea.title));
});
test('홈 한마디: 오늘 목표를 채우면 칭찬, 더 먹으라고 하지 않음', () => {
  const s = sample();
  s.meals = [meal(targets(s).kcal + 30, 100)];
  const t = todayTip(s, at(20));
  assert.match(t.text, /채웠어요/);
  assert.equal(t.idea, null);
});
test('홈 한마디: 점심이 지났는데 기록이 없으면 기록부터', () => {
  const t = todayTip(sample({ meals: [] }), at(14));
  assert.match(t.text, /기록/);
});
test('홈 한마디: 오래 쉬었으면 운동도 같이 말함, 방금 했으면 말하지 않음', () => {
  const off = (s) => { for (const r of s.routines) r.days = []; return s; }; // 요일을 정한 루틴이 없을 때
  const long = todayTip(off(sample({ workouts: [squat(addDays(today(), -9))] })), at(12));
  assert.match(long.move, /9일/);
  const fresh = todayTip(off(sample({ workouts: [squat(addDays(today(), -1))] })), at(12));
  assert.equal(fresh.move, '');
});
test('홈 한마디: 오늘 운동을 끝냈으면 먹는 쪽으로', () => {
  const s = sample({ workouts: [squat(today())], meals: [meal(900)] });
  assert.match(todayTip(s, at(18)).move, /운동/);
});

// ---------- 무게 ----------
test('무게 판단: 횟수를 다 채운 운동만 올리라고 함', () => {
  const s = sample({ workouts: [
    workout('a', addDays(today(), -4), [
      { exId: 'back-squat', sets: [10, 10, 10, 10].map((r) => set(40, r)) },
      { exId: 'bench-press', sets: [8, 7, 6].map((r) => set(30, r)) },
    ]),
  ] });
  const list = weightCheck(s);
  const by = Object.fromEntries(list.map((x) => [x.exId, x]));
  assert.equal(by['back-squat'].dir, 'up');
  assert.equal(by['back-squat'].next, 42.5);
  assert.equal(by['bench-press'].dir, 'same');
  assert.equal(by['bench-press'].next, 30);
});
test('무게 판단: 자세 체크가 나빴던 운동은 횟수를 채워도 올리지 않음', () => {
  const s = sample({ workouts: [squat(addDays(today(), -4))], forms: [form('back-squat', 5, 1, addDays(today(), -4))] });
  const x = weightCheck(s)[0];
  assert.equal(x.dir, 'same');
  assert.equal(x.next, 40);
  assert.match(x.why, /무릎이 모여요/);
  assert.equal(recommend(s, 'back-squat', '6-10').weight, 40, '운동을 시작할 때 채워지는 무게도 같아야 함');
});
test('무게 판단: 자세가 다시 좋아지거나 오래된 결과면 정상대로 올림', () => {
  const wo = [squat(addDays(today(), -4))];
  const better = sample({ workouts: wo, forms: [form('back-squat', 5, 1, addDays(today(), -10)), form('back-squat', 5, 5, addDays(today(), -4), [])] });
  assert.equal(weightCheck(better)[0].next, 42.5);
  const old = sample({ workouts: wo, forms: [form('back-squat', 5, 1, addDays(today(), -60))] });
  assert.equal(weightCheck(old)[0].next, 42.5);
});
test('무게 판단: 한 달 안에 한 운동이 없으면 비움', () => {
  assert.deepEqual(weightCheck(sample({ workouts: [squat(addDays(today(), -50))] })), []);
});

// ---------- 주간 평가 ----------
test('주간 평가: 운동·식사·체중을 보고 다음 한 가지를 말함', () => {
  const s = sample({ weights: rising(60, 0.05), workouts: [squat(addDays(today(), -3))] });
  s.meals = eaten(targets(s).kcal * 0.75, 7);
  const r = weekReview(s, at(20));
  assert.equal(r.rows.find((x) => x.id === 'work').level, 'warn'); // 주 2회 목표인데 1회
  assert.equal(r.rows.find((x) => x.id === 'food').level, 'warn');
  assert.match(r.next, /kcal/);
});
test('주간 평가: 기록이 없으면 탓하지 않고 기록부터', () => {
  const r = weekReview(sample({ meals: [], workouts: [], weights: [] }), at(20));
  assert.equal(r.rows.find((x) => x.id === 'food').level, 'info');
  assert.match(r.next, /기록/);
});
test('주간 평가: 다 잘하고 있으면 그대로 하라고 함', () => {
  const s = sample({ weights: rising(60, 0.3), workouts: [squat(addDays(today(), -5)), squat(addDays(today(), -2))] });
  s.meals = eaten(targets(s).kcal, 7).map((m) => ({ ...m, p: targets(s).protein }));
  const r = weekReview(s, at(20));
  assert.ok(r.rows.filter((x) => ['work', 'food', 'weight'].includes(x.id)).every((x) => x.level === 'good'), JSON.stringify(r.rows));
  assert.match(r.next, /지금처럼/);
});

// ---------- 짧은 운동 ----------
test('30분 운동: 하체·밀기·당기기 3개, 30분 안', () => {
  for (const shift of [0, 1, 2]) {
    const p = shortRoutine(sample(), { shift });
    assert.equal(p.kind, 'routine');
    assert.equal(p.items.length, 3);
    assert.ok(routineMinutes(p) <= 30, `${routineMinutes(p)}분`);
    assert.ok(p.items.every((i) => EX_BY_ID[i.exId]));
  }
  assert.notDeepEqual(shortRoutine(sample(), { shift: 0 }).items, shortRoutine(sample(), { shift: 1 }).items);
});

// ---------- 통증 ----------
test('아프다는 말에는 운동을 멈추라고 먼저 말함', () => {
  for (const t of ['스쿼트하면 무릎이 아파', '허리 통증이 있는데 데드 해도 돼?', '손가락이 저려요', '어깨가 찌릿해']) assert.ok(painText(t), t);
  for (const t of ['메뉴 추천해 줘', '무게 올려도 돼?', '아파트 헬스장인데 덤벨만 있어', '고프지 않은데 먹어야 해?']) assert.equal(painText(t), '', t);
});

// ---------- 바로 답하는 질문 ----------
test('바로 답하는 질문은 모두 답이 있음 (기록이 하나도 없을 때도)', () => {
  const full = sample({ weights: rising(60, 0.3), workouts: [squat(addDays(today(), -4))], meals: [meal(700)] });
  for (const s of [full, sample({ meals: [], workouts: [], weights: [] }), sample({ profile: {} })]) {
    for (const q of QUICK_ASK) {
      const a = quickAnswer(q.id, s, { now: at(12) });
      assert.ok(a.text.length > 5, q.id);
      assert.ok(Array.isArray(a.proposals));
      assert.ok(!/undefined|NaN|null/.test(a.text + JSON.stringify(a.rows || '')), `${q.id}: ${a.text}`);
    }
  }
});

// ---------- 제안 검사 ----------
const raw = {
  meal: { kind: 'meal', title: '참치마요 주먹밥', why: '간단해요', foods: [{ name: '주먹밥', amount: '2개', kcal: 420, protein: 15, carbs: 60, fat: 12 }] },
  kcal: { kind: 'kcal', title: '칼로리 올리기', why: '느려요', kcal: 0 },
  weight: { kind: 'weight', title: '스쿼트 올리기', why: '다 채웠어요', exId: 'back-squat', kg: 42.5 },
  swap: { kind: 'swap', title: '바꾸기', why: '덤벨만', routineId: 'r-w2-a', from: 'bench-press', to: 'db-bench' },
  routine: { kind: 'routine', title: '집 앞 헬스장 30분', why: '짧게', category: 'full', items: [{ exId: 'goblet-squat', sets: 3, reps: '10-12', rest: 75 }] },
};
const check = (s, ...p) => checkAnswer(s, { reply: '좋아요', proposals: p }).proposals;
test('제안 검사: 올바른 제안은 그대로 통과', () => {
  const s = sample({ workouts: [squat(addDays(today(), -4))] });
  const list = [...check(s, raw.meal, { ...raw.kcal, kcal: targets(s).kcal + 150 }, raw.weight, raw.swap), ...check(s, raw.routine)];
  assert.deepEqual(list.map((p) => p.kind), ['meal', 'kcal', 'weight', 'swap', 'routine']);
  assert.equal(list[0].kcal, 420);
  assert.equal(list[2].kg, 42.5);
  assert.ok(list.every((p) => !p.note));
});
test('제안 검사: 앱에 없는 운동·루틴은 버림', () => {
  const s = sample();
  assert.deepEqual(check(s, { ...raw.weight, exId: 'smith-squat' }, { ...raw.swap, to: 'nope' }, { ...raw.swap, routineId: 'x' }, { ...raw.swap, from: 'deadlift' }), []);
  const r = check(s, { ...raw.routine, items: [{ exId: 'nope', sets: 3, reps: '10', rest: 60 }, raw.routine.items[0]] })[0];
  assert.deepEqual(r.items.map((i) => i.exId), ['goblet-squat']);
  assert.deepEqual(check(s, { ...raw.routine, items: [{ exId: 'nope', sets: 3, reps: '10', rest: 60 }] }), []);
});
test('제안 검사: 무게를 갑자기 크게 올리지 못하게 줄이고 이유를 적음', () => {
  const s = sample({ workouts: [squat(addDays(today(), -4))] });
  const p = check(s, { ...raw.weight, kg: 80 })[0];
  assert.ok(p.kg <= 44 && p.kg > 40, `${p.kg}`);
  assert.match(p.note, /80kg/);
  // 처음 하는 운동은 시작 무게 근처까지만
  const first = check(sample(), { ...raw.weight, exId: 'bench-press', kg: 100 })[0];
  assert.ok(first.kg <= recommend(sample(), 'bench-press').weight * 1.25, `${first.kg}`);
});
test('제안 검사: 목표 칼로리는 한 번에 300까지, 유지 칼로리 아래로는 안 내림', () => {
  const s = sample();
  const now = targets(s);
  const up = check(s, { ...raw.kcal, kcal: now.kcal + 1500 })[0];
  assert.equal(up.kcal, now.kcal + 300);
  assert.ok(up.note);
  const down = check(s, { ...raw.kcal, kcal: 1000 })[0];
  assert.ok(down.kcal >= now.tdee - 10);
  assert.deepEqual(check(s, { ...raw.kcal, kcal: now.kcal }), [], '바뀌는 게 없으면 버림');
});
test('제안 검사: 이상한 값에도 멈추지 않음', () => {
  const s = sample();
  const bad = [null, 3, 'x', {}, { kind: 'delete-all' }, { ...raw.meal, foods: null }, { ...raw.meal, foods: [{ name: '', kcal: 1 }] }, { ...raw.meal, foods: [{ name: '밥', kcal: 'NaN' }] },
    { ...raw.meal, foods: [{ name: '뷔페', amount: '', kcal: 99999, protein: 1, carbs: 1, fat: 1 }] }, { ...raw.weight, kg: -5 }, { ...raw.routine, items: 'x' }];
  assert.deepEqual(check(s, ...bad), []);
  assert.deepEqual(checkAnswer(s, { reply: '네', proposals: 'x' }).proposals, []);
  assert.throws(() => checkAnswer(s, null));
  assert.throws(() => checkAnswer(s, { reply: '  ', proposals: [] }));
});
test('제안 검사: 글은 길이를 자르고 최대 4개까지', () => {
  const s = sample();
  const a = checkAnswer(s, { reply: '가'.repeat(9000), proposals: Array(9).fill(raw.meal) });
  assert.ok(a.text.length <= 4000);
  assert.equal(a.proposals.length, 4);
});

// ---------- 적용과 되돌리기 ----------
const roundTrip = (s, p) => {
  const before = JSON.stringify(s);
  const undo = applyProposal(s, p, { date: today() });
  assert.notEqual(JSON.stringify(s), before, `${p.kind} 적용`);
  const mid = structuredClone(s);
  undoProposal(s, JSON.parse(JSON.stringify(undo))); // 저장했다가 다시 읽어도 되돌릴 수 있어야 함
  assert.equal(JSON.stringify(s), before, `${p.kind} 되돌리기`);
  return mid;
};
test('적용: 식단에 추가, 칼로리·무게·운동 바꾸기, 루틴 저장. 모두 되돌릴 수 있음', () => {
  const s = sample({ workouts: [squat(addDays(today(), -4))], meals: [meal(500)] });
  const [m, k, w, sw, r] = [...check(s, raw.meal, { ...raw.kcal, kcal: targets(s).kcal + 150 }, raw.weight, raw.swap), ...check(s, raw.routine)];
  assert.equal(dayTotals(roundTrip(s, m), today()).kcal, 920);
  assert.equal(targets(roundTrip(s, k)).kcal, targets(s).kcal + 150);
  assert.equal(recommend(roundTrip(s, w), 'back-squat', '6-10').weight, 42.5);
  const swapped = roundTrip(s, sw).routines.find((x) => x.id === 'r-w2-a').items;
  assert.equal(swapped[1].exId, 'db-bench');
  assert.equal(swapped.length, 6);
  const added = roundTrip(s, r).routines.at(-1);
  assert.equal(added.name, '집 앞 헬스장 30분');
  assert.deepEqual(added.days, []);
});
test('정한 무게는 다음 운동 한 번에만 쓰고, 그 뒤로는 기록을 따름', () => {
  const s = sample({ workouts: [squat(addDays(today(), -4), 40, [8, 8, 7, 7])] });
  assert.equal(recommend(s, 'back-squat', '6-10').weight, 40);
  applyProposal(s, check(s, { ...raw.weight, kg: 37.5 })[0], { date: today() });
  assert.equal(recommend(s, 'back-squat', '6-10').weight, 37.5);
  assert.match(recommend(s, 'back-squat', '6-10').note, /트레이너/);
  s.workouts.push(squat(today(), 37.5, [10, 10, 10, 10]));
  assert.equal(recommend(s, 'back-squat', '6-10').weight, 40);
});
test('무게 단위: 덤벨은 헬스장에 있는 무게로 맞춤', () => {
  const s = sample({ workouts: [workout('a', addDays(today(), -3), [{ exId: 'db-bench', sets: [set(12, 10)] }])] });
  assert.equal(check(s, { ...raw.weight, exId: 'db-bench', kg: 13 })[0].kg % 2, 0);
});

// ---------- Claude 에 보낼 내용 ----------
test('보내는 내용: 필요한 기록이 들어 있고 비어 있어도 깨지지 않음', () => {
  const s = sample({ weights: rising(60, 0.3), workouts: [squat(addDays(today(), -4))], meals: [meal(700, 20, today(), '제육덮밥')], forms: [form('back-squat', 5, 3)] });
  const t = stateText(s, at(12));
  for (const w of ['180cm', '68kg', '제육덮밥', '바벨 백스쿼트', '40kg', '무릎이 모여요', '주 2회']) assert.ok(t.includes(w), `${w}\n${t}`);
  for (const x of [t, stateText(sample({ profile: {} }), at(12)), stateText(sample({ meals: [], workouts: [], weights: [] }), at(12))]) assert.ok(!/undefined|NaN|null|\[object/.test(x), x);
  assert.ok(t.length < 6000, `${t.length}`);
});
test('보내는 내용: 기록이 아주 많아도 길이가 커지지 않음', () => {
  const s = sample({ weights: rising(60, 0.3, 300) });
  s.workouts = Array.from({ length: 200 }, (_, i) => ({ ...squat(addDays(today(), -i)), id: `w${i}` }));
  s.meals = Array.from({ length: 2000 }, (_, i) => ({ ...meal(300, 10, addDays(today(), -(i % 100)), `아주 긴 이름의 음식 ${i} 곱빼기 특대`), id: `m${i}` }));
  assert.ok(stateText(s, at(12)).length < 7000, `${stateText(s, at(12)).length}`);
});
test('Claude 앱으로 보내는 글: 규칙, 기록, 질문, 답 모양이 모두 있음', () => {
  const t = askText(sample(), '오늘 뭐 먹지?', [], at(12));
  for (const w of ['오늘 뭐 먹지?', 'back-squat', '```json', 'proposals', '통증']) assert.ok(t.includes(w), w);
});
test('지난 대화: 글만, 사용자부터, 최근 것만', () => {
  const chat = [];
  for (let i = 0; i < 30; i++) chat.push({ id: `u${i}`, role: 'user', text: `질문${i}`, at: i }, { id: `a${i}`, role: 'claude', text: `답${i}`, at: i, proposals: [] });
  const h = chatHistory(chat);
  assert.ok(h.length <= 12);
  assert.equal(h[0].role, 'user');
  assert.ok(h.every((m) => typeof m.content === 'string' && ['user', 'assistant'].includes(m.role)));
  assert.match(h.at(-1).content, /답29/);
  // 앱이 바로 답한 것도 대화에 포함하되, 마지막이 사용자 차례로 끝나지 않게
  assert.equal(chatHistory([{ role: 'user', text: '안녕' }]).length, 0);
});
test('지난 대화: 답을 받지 못한 질문은 다시 보내지 않음', () => {
  const h = chatHistory([
    { role: 'user', text: '실패한 질문 1' }, { role: 'user', text: '실패한 질문 2' },
    { role: 'user', text: '답 받은 질문' }, { role: 'claude', text: '답' }, { role: 'user', text: '마지막 실패' },
  ]);
  assert.deepEqual(h.map((m) => m.content), ['답 받은 질문', '답']);
});
test('저장하는 대화는 길어지지 않음', () => {
  const s = sample({ chat: Array.from({ length: 200 }, (_, i) => ({ id: `${i}`, role: i % 2 ? 'claude' : 'user', text: 'x' })) });
  trimChat(s);
  assert.ok(s.chat.length <= 80);
  assert.equal(s.chat.at(-1).id, '199');
});

// ---------- 붙여넣은 답 읽기 ----------
test('붙여넣은 답: 글 + JSON 블록', () => {
  const s = sample();
  const text = `오늘은 가볍게 드세요.\n\n\`\`\`json\n{"proposals":[${JSON.stringify(raw.meal)}]}\n\`\`\``;
  const a = checkAnswer(s, parseAnswer(text));
  assert.equal(a.text, '오늘은 가볍게 드세요.');
  assert.equal(a.proposals.length, 1);
});
test('붙여넣은 답: JSON만, 따옴표가 바뀐 JSON, 글만 있는 답', () => {
  const s = sample();
  assert.equal(checkAnswer(s, parseAnswer(JSON.stringify({ reply: '네', proposals: [raw.meal] }))).text, '네');
  const curly = `먹어요\n{“proposals”:[${JSON.stringify(raw.meal).replace(/"/g, '”')}]}`;
  assert.equal(checkAnswer(s, parseAnswer(curly)).proposals.length, 1);
  const plain = checkAnswer(s, parseAnswer('그냥 쉬세요. 물을 많이 드세요.'));
  assert.equal(plain.text, '그냥 쉬세요. 물을 많이 드세요.');
  assert.deepEqual(plain.proposals, []);
});
test('붙여넣은 답: 잘린 JSON이면 글만 살리고 알려 줌', () => {
  const a = parseAnswer('이렇게 드세요.\n```json\n{"proposals":[{"kind":"meal","title":"밥"');
  assert.equal(a.reply, '이렇게 드세요.');
  assert.ok(a.cut);
  assert.throws(() => parseAnswer('   '));
});
test('붙여넣은 답: 우리가 보낸 질문을 그대로 붙여넣으면 알려 줌', () => {
  assert.throws(() => parseAnswer(askText(sample(), '뭐 먹지?', [], at(12))), /질문/);
});

// ---------- 답의 형식 ----------
test('답 형식: 지원되는 낱말만 쓰고 모든 칸이 필수', () => {
  const OK = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'anyOf', 'description', '$defs', '$ref']);
  const walk = (n) => {
    for (const k of Object.keys(n)) assert.ok(OK.has(k), k);
    if (n.type === 'object') { assert.equal(n.additionalProperties, false); assert.deepEqual([...n.required].sort(), Object.keys(n.properties).sort()); Object.values(n.properties).forEach(walk); }
    if (n.items) walk(n.items);
    (n.anyOf || []).forEach(walk);
    Object.values(n.$defs || {}).forEach(walk);
  };
  walk(SCHEMA);
  assert.ok(SYSTEM.includes('통증') && SYSTEM.includes('back-squat'));
});
