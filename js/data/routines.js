// 부위별 루틴. 처음 실행할 때 '내 루틴'에 들어가고, 그 뒤로는 자유롭게 수정 가능
// reps: 목표 횟수(글자 그대로 표시), rest: 세트 사이 쉬는 시간(초)
// 루틴을 새로 추가하면 store.js 의 VERSION 을 올려야 기존 사용자에게도 들어감

export const ROUTINE_CATS = {
  shoulders: '어깨', arms: '팔', chest: '가슴', back: '등', legs: '하체', full: '전신', bodyweight: '맨몸',
};

const x = (exId, sets, reps, rest) => ({ exId, sets, reps, rest });

export const DEFAULT_ROUTINES = [
  // ---------- 어깨 ----------
  {
    id: 'r-shoulder-1', cat: 'shoulders', name: '어깨 매스', days: [],
    note: '무거운 프레스로 시작해 옆·뒤 어깨를 채워요. 레이즈는 무게보다 자세가 먼저예요.',
    items: [
      x('barbell-ohp', 4, '6-8', 150), x('db-shoulder-press', 3, '8-12', 120), x('lateral-raise', 4, '12-15', 60),
      x('rear-delt-fly', 3, '12-15', 60), x('face-pull', 3, '15', 60),
    ],
  },
  {
    id: 'r-shoulder-2', cat: 'shoulders', name: '원판 어깨 (그래플러)', days: [],
    note: '원판과 덤벨만 있으면 돼요. 잡고 버티는 힘과 목·어깨 안정성을 같이 키워요.',
    items: [
      x('db-shoulder-press', 4, '8-10', 120), x('front-plate-raise', 3, '10-12', 60), x('plate-steering', 3, '좌우 10', 60),
      x('plate-halo', 3, '양방향 8', 60), x('lateral-raise', 3, '12-15', 60), x('shrug', 3, '12-15', 60),
    ],
  },
  // ---------- 팔 ----------
  {
    id: 'r-arm-1', cat: 'arms', name: '팔 매스', days: [],
    note: '팔 두께의 절반 이상은 뒤쪽(삼두)이에요. 이두와 삼두를 번갈아 같은 양으로 해요.',
    items: [
      x('close-grip-bench', 4, '6-10', 120), x('barbell-curl', 4, '8-10', 90), x('triceps-extension', 3, '10-12', 75),
      x('incline-curl', 3, '10-12', 75), x('cable-pushdown', 3, '12-15', 60), x('hammer-curl', 3, '10-12', 60),
    ],
  },
  {
    id: 'r-arm-2', cat: 'arms', name: '팔·악력 (그래플러)', days: [],
    note: '덤벨·원판·철봉만 써요. 악력 운동은 맨 뒤에 둬야 앞 운동을 망치지 않아요.',
    items: [
      x('db-curl', 4, '8-12', 75), x('triceps-extension', 4, '10-12', 75), x('hammer-curl', 3, '10-12', 60),
      x('push-up', 3, '최대', 75), x('wrist-curl', 3, '15-20', 45), x('plate-pinch', 3, '30초', 60),
    ],
  },
  // ---------- 가슴 ----------
  {
    id: 'r-chest-1', cat: 'chest', name: '가슴 매스', days: [],
    note: '벤치프레스에서 매주 무게나 횟수를 조금씩 올리는 게 핵심이에요.',
    items: [
      x('bench-press', 4, '6-8', 150), x('incline-db-press', 4, '8-10', 120), x('dips', 3, '8-12', 90),
      x('cable-crossover', 3, '12-15', 60), x('push-up', 2, '최대', 60),
    ],
  },
  {
    id: 'r-chest-2', cat: 'chest', name: '덤벨 가슴', days: [],
    note: '덤벨과 벤치만 있으면 돼요. 바벨보다 깊게 내려 가슴을 충분히 늘려요.',
    items: [
      x('db-bench', 4, '8-10', 120), x('incline-db-press', 3, '8-12', 120), x('db-fly', 3, '12-15', 75), x('push-up', 3, '최대', 60),
    ],
  },
  // ---------- 등 ----------
  {
    id: 'r-back-1', cat: 'back', name: '등 매스', days: [],
    note: '위에서 당기기(넓이)와 앞에서 당기기(두께)를 섞었어요. 팔이 아니라 팔꿈치로 당겨요.',
    items: [
      x('pull-up', 4, '최대', 120), x('barbell-row', 4, '8-10', 120), x('lat-pulldown', 3, '10-12', 90),
      x('seated-row', 3, '10-12', 90), x('straight-arm-pulldown', 3, '12-15', 60), x('back-extension', 2, '12-15', 60),
    ],
  },
  {
    id: 'r-back-2', cat: 'back', name: '당기는 힘 (그래플러)', days: [],
    note: '상대를 끌어당기는 힘과 그립이에요. 데드리프트가 있는 날은 하체 루틴과 하루 이상 띄워요.',
    items: [
      x('deadlift', 4, '5', 180), x('towel-pullup', 4, '최대', 120), x('one-arm-row', 3, '각 8-10', 90),
      x('shrug', 3, '12-15', 60), x('farmers-carry', 3, '30초', 75),
    ],
  },
  // ---------- 하체 ----------
  {
    id: 'r-leg-1', cat: 'legs', name: '하체 매스', days: [],
    note: '가장 큰 근육이라 증량 효과도 커요. 스쿼트는 준비 세트를 2~3번 하고 시작해요.',
    items: [
      x('back-squat', 4, '6-8', 180), x('leg-press', 3, '10-12', 120), x('romanian-deadlift', 3, '8-10', 120),
      x('leg-extension', 3, '12-15', 60), x('leg-curl', 3, '10-12', 60), x('calf-raise', 4, '12-15', 45),
    ],
  },
  {
    id: 'r-leg-2', cat: 'legs', name: '엉덩이·뒷허벅지', days: [],
    note: '밀고 들어가는 힘과 달리기에 쓰는 뒤쪽 근육 위주예요.',
    items: [
      x('romanian-deadlift', 4, '8', 150), x('hip-thrust', 4, '8-12', 120), x('bulgarian-split-squat', 3, '각 10', 90),
      x('leg-curl', 3, '10-12', 60), x('calf-raise', 3, '15', 45),
    ],
  },
  // ---------- 전신 ----------
  {
    id: 'r-w2-a', cat: 'full', name: '주 2회 전신 1', days: [1],
    note: '일주일에 두 번만 갈 때. 한 번에 큰 근육을 다 써요. 전신 2와 번갈아 하고, 사이에 이틀 이상 쉬어요.',
    items: [
      x('back-squat', 4, '6-10', 150), x('bench-press', 4, '6-10', 150), x('barbell-row', 4, '8-10', 120),
      x('db-shoulder-press', 3, '8-12', 90), x('barbell-curl', 3, '10-12', 60), x('plank', 3, '30초', 45),
    ],
  },
  {
    id: 'r-w2-b', cat: 'full', name: '주 2회 전신 2', days: [4],
    note: '뒷허벅지와 등 넓이 중심이에요. 한 번밖에 못 간 주는 다음 주에 여기부터 이어서 해요.',
    items: [
      x('romanian-deadlift', 4, '8-10', 150), x('incline-db-press', 4, '8-12', 120), x('lat-pulldown', 4, '8-12', 120),
      x('db-lunge', 3, '각 10', 90), x('lateral-raise', 3, '12-15', 60), x('triceps-extension', 3, '10-12', 60),
    ],
  },
  {
    id: 'r-w1', cat: 'full', name: '주 1회 전신', days: [],
    note: '일주일에 한 번뿐이라면 이걸로 충분히 채워요. 시간이 모자라면 뒤에서부터 빼세요.',
    items: [
      x('back-squat', 4, '6-10', 150), x('bench-press', 4, '6-10', 150), x('barbell-row', 4, '8-10', 120),
      x('romanian-deadlift', 3, '8-10', 120), x('db-shoulder-press', 3, '8-12', 90), x('lat-pulldown', 3, '10-12', 90),
    ],
  },
  {
    id: 'r-a', cat: 'full', name: '전신 A', days: [],
    note: '스쿼트와 밀기·당기기를 한 번에. 전신 B와 번갈아 하는 기본 루틴이에요.',
    items: [
      x('back-squat', 4, '6-8', 150), x('bench-press', 4, '6-8', 150), x('barbell-row', 3, '8-10', 90),
      x('db-shoulder-press', 3, '8-10', 90), x('plate-halo', 2, '양방향 8', 60), x('neck-flexion', 2, '15', 45), x('farmers-carry', 3, '30초', 75),
    ],
  },
  {
    id: 'r-b', cat: 'full', name: '전신 B', days: [],
    note: '뒷허벅지와 풀업 중심. 전신 A와 번갈아 해요.',
    items: [
      x('romanian-deadlift', 4, '8', 120), x('incline-db-press', 3, '8-10', 90), x('pull-up', 4, '최대', 120), x('db-lunge', 3, '각 10', 90),
      x('plate-steering', 3, '10', 60), x('plate-pinch', 3, '30초', 60), x('neck-extension', 2, '15', 45), x('db-curl', 3, '10-12', 60),
    ],
  },
  {
    id: 'r-full-db', cat: 'full', name: '덤벨 전신 (짧게)', days: [],
    note: '덤벨만으로 하는 짧은 루틴이에요. 공부로 바쁜 날 이거라도 하면 좋아요.',
    items: [
      x('goblet-squat', 3, '10-12', 75), x('db-bench', 3, '8-12', 75), x('one-arm-row', 3, '각 10', 60),
      x('db-shoulder-press', 2, '10', 60), x('plank', 2, '40초', 45),
    ],
  },
  {
    id: 'r-c', cat: 'full', name: '그래플러 파워', days: [],
    note: '들어올리고 버티는 힘. 피곤하면 무게를 낮추고 자세를 지켜요.',
    items: [
      x('zercher-squat', 4, '6', 150), x('db-snatch', 4, '각 5', 120), x('turkish-getup', 3, '각 2', 90),
      x('dips', 3, '8-12', 90), x('towel-pullup', 3, '최대', 120),
    ],
  },
  // ---------- 맨몸 (집에서, 기구와 철봉 없이) ----------
  {
    id: 'r-bw-full', cat: 'bodyweight', name: '맨몸 전신', days: [],
    note: '헬스장에 못 가는 날 집에서 온몸을 한 번에. 기구가 하나도 필요 없어요.',
    items: [
      x('bw-squat', 3, '15-20', 60), x('push-up', 3, '최대', 60), x('glute-bridge', 3, '15-20', 45), x('superman', 3, '12-15', 45), x('plank', 3, '30초', 45),
    ],
  },
  {
    id: 'r-bw-upper', cat: 'bodyweight', name: '맨몸 상체', days: [],
    note: '푸시업 세 가지로 가슴, 어깨, 팔 뒤쪽을 나눠서 써요. 힘들면 무릎을 대고 해도 돼요.',
    items: [
      x('push-up', 3, '최대', 60), x('pike-push-up', 3, '6-12', 60), x('diamond-push-up', 3, '6-12', 60), x('superman', 3, '12-15', 45), x('side-plank', 2, '좌우 20초', 30),
    ],
  },
  {
    id: 'r-bw-lower', cat: 'bodyweight', name: '맨몸 하체·코어', days: [],
    note: '다리와 배 위주예요. 쉬워지면 내려갈 때 3초씩 세거나 책가방을 메고 해요.',
    items: [
      x('bw-squat', 3, '15-20', 60), x('bw-lunge', 3, '각 10', 60), x('glute-bridge', 3, '15-20', 45), x('mountain-climber', 3, '30초', 45), x('side-plank', 2, '좌우 20초', 30),
    ],
  },
  {
    id: 'r-bw-grap', cat: 'bodyweight', name: '맨몸 그래플러', days: [],
    note: '레슬링 선수들이 맨몸으로 하는 동작이에요. 숨이 차면 쉬는 시간을 늘려도 돼요.',
    items: [
      x('sprawl', 3, '8-12', 60), x('hindu-push-up', 3, '8-12', 60), x('bw-lunge', 3, '각 10', 60), x('glute-bridge', 3, '15-20', 45), x('plank', 3, '40초', 45),
    ],
  },
];

// 요일 한 번에 채우기 (0=일). per: 일주일에 몇 번 가는 계획인지
export const WEEK_PLANS = [
  { id: 'one', per: 1, name: '주 1회', text: '토 전신', days: { 'r-w1': [6] } },
  { id: 'two', per: 2, name: '주 2회', text: '월 전신 1, 목 전신 2', days: { 'r-w2-a': [1], 'r-w2-b': [4] } },
  { id: 'full', per: 5, name: '주 5회 전신 위주', text: '월·목 전신 A, 화·금 전신 B, 토 그래플러', days: { 'r-a': [1, 4], 'r-b': [2, 5], 'r-c': [6] } },
  { id: 'split', per: 6, name: '주 6회 부위별', text: '월 가슴, 화 등, 수 하체, 목 어깨, 금 팔, 토 전신', days: { 'r-chest-1': [1], 'r-back-1': [2], 'r-leg-1': [3], 'r-shoulder-1': [4], 'r-arm-1': [5], 'r-full-db': [6] } },
];

// 예상 시간(분): 세트마다 40초 + 쉬는 시간
export const routineMinutes = (r) => Math.round(r.items.reduce((t, i) => t + (Number(i.sets) || 0) * (40 + (i.rest || 90)), 0) / 60 / 5) * 5;
export const routineSets = (r) => r.items.reduce((t, i) => t + (Number(i.sets) || 0), 0);
