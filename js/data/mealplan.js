// 추천 식단: 목표 칼로리·단백질에 맞춰 아침·점심·간식·저녁의 분량을 정함 (값은 대략값)
// [이름, 1단위, kcal, 단백질, 탄수, 지방, 조절 단위, 최소, 최대]
const F = {
  rice: ['쌀밥', '1공기 (210g)', 310, 5.5, 68, 0.6, 0.25, 0.5, 2],
  brown: ['현미밥', '1공기 (210g)', 320, 7, 68, 2.5, 0.25, 0.5, 2],
  oats: ['오트밀', '40g', 150, 5, 27, 3, 0.5, 0.5, 3],
  bread: ['식빵', '1장', 95, 3, 17, 1.5, 1, 1, 4],
  potato: ['고구마', '1개 (150g)', 190, 2.5, 45, 0.3, 0.5, 0.5, 3],
  noodle: ['삶은 파스타', '1접시 (200g)', 315, 11, 62, 2, 0.5, 0.5, 2],
  egg: ['달걀', '1개', 72, 6.3, 0.4, 4.8, 1, 1, 4],
  chicken: ['닭가슴살', '100g', 165, 31, 0, 3.6, 0.5, 0.5, 2.5],
  pork: ['돼지 앞다리 제육', '100g', 220, 19, 7, 13, 0.5, 0.5, 2.5],
  beef: ['소고기 불고기', '100g', 210, 20, 8, 11, 0.5, 0.5, 2.5],
  mack: ['고등어구이', '100g', 260, 24, 0, 18, 0.5, 0.5, 2],
  salmon: ['연어구이', '100g', 206, 22, 0, 12, 0.5, 0.5, 2],
  tuna: ['참치캔 (기름 뺀 것)', '100g', 120, 26, 0, 1, 0.5, 0.5, 1.5],
  tofu: ['두부', '반 모 (150g)', 125, 13, 4, 7, 0.5, 0.5, 2],
  milk: ['우유', '200ml', 130, 6.4, 9.6, 7, 0.5, 0.5, 2.5],
  yogurt: ['그릭요거트', '100g', 100, 9, 5, 5, 0.5, 0.5, 2],
  whey: ['프로틴 파우더', '1스쿱', 120, 24, 3, 1.5, 0.5, 0.5, 2],
  banana: ['바나나', '1개', 105, 1.3, 27, 0.4, 1, 1, 2],
  nuts: ['아몬드', '30g', 174, 6, 6, 15, 0.5, 0.5, 2],
  pb: ['땅콩버터', '1큰술', 95, 3.5, 3, 8, 1, 1, 3],
  kimchi: ['김치', '1접시 (50g)', 15, 1, 3, 0.2, 1, 1, 1],
  veg: ['나물·채소 반찬', '1접시', 50, 2, 6, 2.5, 1, 1, 1],
  soup: ['된장국', '1그릇', 70, 5, 6, 3, 1, 1, 1],
  seaweed: ['미역국', '1그릇', 60, 4, 3, 3.5, 1, 1, 1],
};

export const MEAL_SLOTS = [
  { id: 'am', name: '아침', share: 0.25, menus: [
    ['계란밥 정식', 'rice:1 egg:2 seaweed:1 kimchi:1 milk:1'],
    ['오트밀 우유죽', 'oats:2 milk:1.5 banana:1 egg:2 nuts:0.5'],
    ['땅콩버터 토스트', 'bread:3 pb:1 egg:2 milk:1 banana:1'],
  ] },
  { id: 'lunch', name: '점심', share: 0.3, menus: [
    ['제육볶음 백반', 'rice:1.25 pork:1.5 soup:1 veg:1 kimchi:1'],
    ['닭가슴살 덮밥', 'rice:1.25 chicken:1.5 egg:1 veg:1 kimchi:1'],
    ['불고기 백반', 'rice:1.25 beef:1.5 seaweed:1 veg:1 kimchi:1'],
    ['참치 파스타', 'noodle:1.5 tuna:1 egg:1 veg:1 milk:1'],
  ] },
  { id: 'snack', name: '간식', share: 0.15, menus: [
    ['프로틴 바나나 우유', 'whey:1 milk:1 banana:1'],
    ['고구마와 우유', 'potato:1 milk:1 egg:2'],
    ['요거트 견과', 'yogurt:1.5 banana:1 nuts:0.5'],
  ] },
  { id: 'pm', name: '저녁', share: 0.3, menus: [
    ['고등어구이 정식', 'brown:1.25 mack:1 soup:1 veg:1 tofu:0.5'],
    ['연어 덮밥', 'rice:1.25 salmon:1.5 egg:1 veg:1 seaweed:1'],
    ['두부 제육 정식', 'brown:1 pork:1 tofu:1 soup:1 kimchi:1'],
    ['닭가슴살 고구마', 'potato:2 chicken:1.5 veg:1 milk:1 nuts:0.5'],
  ] },
];

const KEYS = { kcal: 2, p: 3, c: 4, f: 5 };
const sum = (items, k) => items.reduce((t, [key, q]) => t + F[key][KEYS[k]] * q, 0);

// 칼로리는 목표에 가깝게, 단백질은 모자라지 않게. 분량을 한 단계씩 바꿔 가며 가장 잘 맞는 조합을 찾음
function fit(spec, kcal, protein) {
  const items = spec.split(' ').map((s) => { const [k, q] = s.split(':'); return [k, Number(q)]; });
  const base = items.map(([, q]) => q);
  const error = () => {
    const dk = (sum(items, 'kcal') - kcal) / kcal;
    const dp = (sum(items, 'p') - protein) / protein;
    const drift = items.reduce((t, [, q], i) => t + (q / base[i] - 1) ** 2, 0); // 원래 메뉴 비율은 되도록 유지
    return dk * dk * 4 + (dp < 0 ? dp * dp * 3 : dp * dp * 0.8) + drift * 0.01;
  };
  for (let n = 0; n < 60; n++) {
    let best = null;
    let low = error();
    items.forEach((it, i) => {
      const [, , , , , , step, min, max] = F[it[0]];
      for (const d of [step, -step]) {
        const q = it[1];
        const next = q + d;
        if (next < min || next > max) continue;
        it[1] = next;
        const e = error();
        it[1] = q;
        if (e < low - 1e-9) { low = e; best = [i, next]; }
      }
    });
    if (!best) break;
    items[best[0]][1] = best[1];
  }
  return items;
}

const serve = ([name, spec], kcal, protein) => dish(name, fit(spec, kcal, protein));
function dish(name, list) {
  return {
    name, kcal: sum(list, 'kcal'), p: sum(list, 'p'),
    items: list.map(([key, qty]) => ({ name: F[key][0], unit: F[key][1], qty, kcal: F[key][2] * qty, p: F[key][3] * qty, c: F[key][4] * qty, f: F[key][5] * qty })),
  };
}
// 조금만 남았거나 자기 전에 먹는 가벼운 것 (분량이 정해져 있음)
const BITES = [
  ['우유 한 잔', 'milk:1'],
  ['삶은 달걀 두 개', 'egg:2'],
  ['요거트와 아몬드', 'yogurt:1 nuts:0.5'],
  ['땅콩버터 토스트 한 장', 'bread:1 pb:1'],
  ['바나나와 우유', 'banana:1 milk:1'],
  ['프로틴 우유', 'whey:1 milk:1'],
  ['바나나 요거트', 'yogurt:1 banana:1 nuts:0.5'],
  ['고구마와 우유', 'potato:1 milk:1'],
  ['프로틴 바나나 우유', 'whey:1 milk:1 banana:1'],
  ['바나나와 달걀, 우유', 'banana:1 egg:2 milk:1'],
  ['땅콩버터 토스트와 우유', 'bread:2 pb:1 milk:1'],
];
// kcal 안에서 먹을 수 있는 것을 많이 채우는 순서로. 다 넘치면 가장 가벼운 것 하나
export function bites(kcal) {
  const all = BITES.map(([name, spec]) => dish(name, spec.split(' ').map((s) => { const [k, q] = s.split(':'); return [k, Number(q)]; }))).sort((a, b) => b.kcal - a.kcal);
  const ok = all.filter((m) => m.kcal <= kcal * 1.1);
  return ok.length ? ok.slice(0, 5) : all.slice(-1);
}
// 한 끼 메뉴 전부를 이 양에 맞춰서
export const slotMenus = (id, kcal, protein) => MEAL_SLOTS.find((s) => s.id === id).menus.map((m) => serve(m, kcal, protein));

// day: 날짜마다 다른 메뉴가 나오게 하는 번호, shift: '다른 메뉴'를 누른 횟수
export function mealPlan(target, day, shift = {}) {
  return MEAL_SLOTS.map((slot, i) => ({
    id: slot.id, slot: slot.name,
    ...serve(slot.menus[(day + i + (shift[slot.id] || 0)) % slot.menus.length], target.kcal * slot.share, target.protein * slot.share),
  }));
}
