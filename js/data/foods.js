// 자주 먹는 음식 (대략값). 제품마다 다르니 포장의 영양성분표가 있으면 '내 음식'으로 등록해서 쓰세요.
// kcal, p(단백질 g), c(탄수화물 g), f(지방 g) — 1회 분량 기준
export const PRESET_FOODS = [
  { id: 'f-rice', name: '흰쌀밥', unit: '1공기 (210g)', kcal: 310, p: 5.5, c: 68, f: 0.6 },
  { id: 'f-chicken', name: '닭가슴살 (익힌 것)', unit: '100g', kcal: 165, p: 31, c: 0, f: 3.6 },
  { id: 'f-egg', name: '달걀', unit: '1개 (50g)', kcal: 72, p: 6.3, c: 0.4, f: 4.8 },
  { id: 'f-milk', name: '우유', unit: '200ml', kcal: 130, p: 6.4, c: 9.6, f: 7 },
  { id: 'f-banana', name: '바나나', unit: '1개 (120g)', kcal: 105, p: 1.3, c: 27, f: 0.4 },
  { id: 'f-oats', name: '오트밀', unit: '40g', kcal: 150, p: 5, c: 27, f: 3 },
  { id: 'f-pb', name: '땅콩버터', unit: '1큰술 (16g)', kcal: 95, p: 3.5, c: 3, f: 8 },
  { id: 'f-whey', name: '프로틴 파우더', unit: '1스쿱 (30g)', kcal: 120, p: 24, c: 3, f: 1.5 },
  { id: 'f-tuna', name: '참치캔 (기름 뺀 것)', unit: '100g', kcal: 120, p: 26, c: 0, f: 1 },
  { id: 'f-bread', name: '식빵', unit: '1장 (35g)', kcal: 95, p: 3, c: 17, f: 1.5 },
  { id: 'f-salmon', name: '연어 (익힌 것)', unit: '100g', kcal: 206, p: 22, c: 0, f: 12 },
  { id: 'f-almond', name: '아몬드', unit: '30g', kcal: 174, p: 6, c: 6, f: 15 },
];
