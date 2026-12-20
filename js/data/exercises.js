// 운동 라이브러리
// cat: 'gym'(일반 헬스) | 'grapple'(레슬링·주짓수식 보강)
// muscles: 주로 쓰는 부위 (앞쪽일수록 주동근) — 주간 세트 수 분석에 사용
// unit: 'reps'(횟수) | 'sec'(초) — 기록 입력 단위
// demo: 3D 시연이 있으면 시연 id

export const MUSCLES = {
  chest: '가슴',
  back: '등',
  shoulders: '어깨',
  legs: '앞허벅지',
  posterior: '엉덩이·뒷허벅지',
  arms: '팔',
  core: '코어',
  neck: '목',
  grip: '악력·전완',
};

export const EXERCISES = [
  // ---------- 일반 헬스 ----------
  {
    id: 'back-squat', name: '바벨 백스쿼트', en: 'Barbell Back Squat', cat: 'gym', equip: '바벨',
    muscles: ['legs', 'posterior', 'core'], demo: 'back-squat',
    cues: ['바는 승모근 위에 얹고 숨을 크게 들이쉬어 복압 잡기', '엉덩이를 뒤로 빼며 앉고 무릎은 발끝 방향', '발 전체로 바닥을 밀며 일어서기'],
  },
  {
    id: 'deadlift', name: '컨벤셔널 데드리프트', en: 'Conventional Deadlift', cat: 'gym', equip: '바벨',
    muscles: ['posterior', 'back', 'legs', 'grip'],
    cues: ['바는 발 중앙 위, 정강이에 가깝게', '등을 편 채 바닥을 밀어내듯 당기기', '끝에서 엉덩이를 앞으로, 허리를 뒤로 젖히지 않기'],
  },
  {
    id: 'romanian-deadlift', name: '루마니안 데드리프트', en: 'Romanian Deadlift', cat: 'gym', equip: '바벨',
    muscles: ['posterior', 'back', 'grip'], demo: 'romanian-deadlift',
    cues: ['무릎은 살짝만 굽히고 고정', '엉덩이를 뒤로 밀며 바를 다리에 붙여 내리기', '뒷허벅지가 당기면 엉덩이를 앞으로 밀며 일어서기'],
  },
  {
    id: 'bench-press', name: '바벨 벤치프레스', en: 'Barbell Bench Press', cat: 'gym', equip: '바벨·벤치',
    muscles: ['chest', 'shoulders', 'arms'],
    cues: ['날개뼈를 모아 내리고 발로 바닥 고정', '바는 명치~가슴 하단으로 내리기', '팔꿈치는 몸통과 45~70도'],
  },
  {
    id: 'incline-db-press', name: '인클라인 덤벨 프레스', en: 'Incline Dumbbell Press', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['chest', 'shoulders', 'arms'],
    cues: ['벤치 각도 30도 전후', '덤벨은 가슴 위쪽 옆으로 깊게 내리기', '위에서 덤벨끼리 부딪히지 않게'],
  },
  {
    id: 'db-shoulder-press', name: '덤벨 숄더 프레스', en: 'Dumbbell Shoulder Press', cat: 'gym', equip: '덤벨',
    muscles: ['shoulders', 'arms', 'core'], demo: 'db-shoulder-press',
    cues: ['덤벨은 어깨 옆, 팔꿈치는 손목 바로 아래', '갈비뼈를 내리고 머리 위로 곧게', '2초 동안 천천히 내리기'],
  },
  {
    id: 'barbell-row', name: '바벨 로우', en: 'Barbell Row', cat: 'gym', equip: '바벨',
    muscles: ['back', 'arms', 'posterior'],
    cues: ['상체를 45도 정도 숙이고 등을 편 채 고정', '바를 배꼽 쪽으로 당기기', '반동 없이 천천히 내리기'],
  },
  {
    id: 'pull-up', name: '풀업', en: 'Pull-up', cat: 'gym', equip: '철봉',
    muscles: ['back', 'arms', 'grip'],
    cues: ['어깨를 먼저 내리고 시작', '가슴을 바 쪽으로 당기기', '완전히 내려와서 다음 반복'],
  },
  {
    id: 'lat-pulldown', name: '랫풀다운', en: 'Lat Pulldown', cat: 'gym', equip: '머신',
    muscles: ['back', 'arms'],
    cues: ['가슴을 들고 살짝 뒤로 기대기', '팔꿈치를 옆구리로 끌어내리기', '올라갈 때 천천히'],
  },
  {
    id: 'dips', name: '딥스', en: 'Dips', cat: 'gym', equip: '딥스 바',
    muscles: ['chest', 'arms', 'shoulders'],
    cues: ['어깨는 내리고 가슴을 살짝 앞으로', '팔꿈치 90도 정도까지 내리기', '어깨가 아프면 깊이를 줄이기'],
  },
  {
    id: 'leg-press', name: '레그프레스', en: 'Leg Press', cat: 'gym', equip: '머신',
    muscles: ['legs', 'posterior'],
    cues: ['허리가 등받이에서 뜨지 않는 깊이까지', '무릎은 발끝 방향', '무릎을 완전히 잠그지 않기'],
  },
  {
    id: 'db-lunge', name: '덤벨 런지', en: 'Dumbbell Lunge', cat: 'gym', equip: '덤벨',
    muscles: ['legs', 'posterior', 'core'],
    cues: ['보폭은 넉넉하게, 상체는 세우기', '뒷무릎이 바닥에 닿기 직전까지', '앞발 뒤꿈치로 밀며 일어서기'],
  },
  {
    id: 'db-curl', name: '덤벨 컬', en: 'Dumbbell Curl', cat: 'gym', equip: '덤벨',
    muscles: ['arms', 'grip'], demo: 'db-curl',
    cues: ['팔꿈치는 옆구리에 고정', '반동 없이 들어올리기', '3초 동안 천천히, 끝까지 펴기'],
  },
  {
    id: 'triceps-extension', name: '덤벨 오버헤드 익스텐션', en: 'Overhead Triceps Extension', cat: 'gym', equip: '덤벨',
    muscles: ['arms'],
    cues: ['양손으로 덤벨 하나를 머리 위로', '팔꿈치는 앞을 향하게 고정', '머리 뒤로 깊게 내렸다가 펴기'],
  },

  // ---------- 레슬링·주짓수식 보강 ----------
  {
    id: 'plate-halo', name: '원판 헤일로', en: 'Plate Halo', cat: 'grapple', equip: '원판',
    muscles: ['shoulders', 'neck', 'core'], demo: 'plate-halo',
    cues: ['원판을 머리에 가깝게 돌리기', '몸통과 골반은 고정', '양방향 같은 횟수'],
  },
  {
    id: 'plate-steering', name: '원판 스티어링 휠', en: 'Plate Steering Wheel', cat: 'grapple', equip: '원판',
    muscles: ['shoulders', 'core', 'grip'], demo: 'plate-steering',
    cues: ['팔을 펴고 원판을 어깨 높이로', '핸들처럼 좌우로 돌리기', '어깨는 귀에서 멀리, 몸은 흔들지 않기'],
  },
  {
    id: 'plate-pinch', name: '원판 핀치 홀드', en: 'Plate Pinch Hold', cat: 'grapple', equip: '원판',
    muscles: ['grip'], unit: 'sec',
    cues: ['매끈한 면이 바깥으로 오게 원판 2장을 맞대기', '손가락과 엄지로 꼬집듯 잡고 버티기', '시간(초)으로 기록'],
  },
  {
    id: 'neck-flexion', name: '원판 넥 플렉션', en: 'Plate Neck Flexion', cat: 'grapple', equip: '원판·벤치',
    muscles: ['neck'],
    cues: ['벤치에 누워 이마에 수건+가벼운 원판', '턱을 가슴 쪽으로 천천히 당기기', '처음엔 아주 가볍게, 반동 금지'],
  },
  {
    id: 'neck-extension', name: '원판 넥 익스텐션', en: 'Plate Neck Extension', cat: 'grapple', equip: '원판·벤치',
    muscles: ['neck'],
    cues: ['벤치에 엎드려 뒤통수에 수건+원판', '천천히 고개를 들어 올리기', '통증이 있으면 즉시 중단'],
  },
  {
    id: 'farmers-carry', name: '파머스 캐리', en: "Farmer's Carry", cat: 'grapple', equip: '덤벨',
    muscles: ['grip', 'core', 'back'], unit: 'sec',
    cues: ['무거운 덤벨을 양손에', '어깨를 내리고 몸을 세운 채 걷기', '시간(초)으로 기록'],
  },
  {
    id: 'zercher-squat', name: '저처 스쿼트', en: 'Zercher Squat', cat: 'grapple', equip: '바벨',
    muscles: ['legs', 'core', 'back'],
    cues: ['바를 팔꿈치 안쪽에 걸어 가슴 앞에', '상체를 세운 채 깊게 앉기', '상대를 들어올리는 자세와 비슷'],
  },
  {
    id: 'db-snatch', name: '원암 덤벨 스내치', en: 'One-arm Dumbbell Snatch', cat: 'grapple', equip: '덤벨',
    muscles: ['posterior', 'shoulders', 'back'],
    cues: ['엉덩이를 폭발적으로 펴며 시작', '덤벨을 몸 가까이로 끌어올리기', '머리 위에서 팔을 펴고 받기'],
  },
  {
    id: 'turkish-getup', name: '터키시 겟업', en: 'Turkish Get-up', cat: 'grapple', equip: '덤벨·케틀벨',
    muscles: ['core', 'shoulders', 'legs'],
    cues: ['누운 자세에서 한 손으로 무게를 위로', '시선은 무게에, 단계별로 천천히 일어서기', '양쪽 번갈아'],
  },
  {
    id: 'towel-pullup', name: '수건 풀업', en: 'Towel Pull-up', cat: 'grapple', equip: '철봉·수건',
    muscles: ['back', 'grip', 'arms'],
    cues: ['철봉에 수건 2개를 걸고 잡기', '도복 깃을 잡는 그립 강화', '어려우면 매달리기(초)부터'],
  },
  {
    id: 'db-thruster', name: '덤벨 스러스터', en: 'Dumbbell Thruster', cat: 'grapple', equip: '덤벨',
    muscles: ['legs', 'shoulders', 'core'],
    cues: ['덤벨을 어깨에 두고 스쿼트', '일어서는 힘으로 머리 위까지 밀기', '체력 훈련용으로 쉬는 시간 짧게'],
  },
];

export const EX_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

// 처음 실행할 때 넣어두는 기본 루틴 (자유롭게 수정 가능)
export const DEFAULT_ROUTINES = [
  {
    id: 'r-a', name: '전신 A', days: [1, 4],
    items: [
      { exId: 'back-squat', sets: 4, reps: '6-8' },
      { exId: 'bench-press', sets: 4, reps: '6-8' },
      { exId: 'barbell-row', sets: 3, reps: '8-10' },
      { exId: 'db-shoulder-press', sets: 3, reps: '8-10' },
      { exId: 'plate-halo', sets: 2, reps: '양방향 8' },
      { exId: 'neck-flexion', sets: 2, reps: '15' },
      { exId: 'farmers-carry', sets: 3, reps: '30초' },
    ],
  },
  {
    id: 'r-b', name: '전신 B', days: [2, 5],
    items: [
      { exId: 'romanian-deadlift', sets: 4, reps: '8' },
      { exId: 'incline-db-press', sets: 3, reps: '8-10' },
      { exId: 'pull-up', sets: 4, reps: '최대' },
      { exId: 'db-lunge', sets: 3, reps: '각 10' },
      { exId: 'plate-steering', sets: 3, reps: '10' },
      { exId: 'plate-pinch', sets: 3, reps: '30초' },
      { exId: 'neck-extension', sets: 2, reps: '15' },
      { exId: 'db-curl', sets: 3, reps: '10-12' },
    ],
  },
  {
    id: 'r-c', name: '그래플러 파워', days: [6],
    items: [
      { exId: 'zercher-squat', sets: 4, reps: '6' },
      { exId: 'db-snatch', sets: 4, reps: '각 5' },
      { exId: 'turkish-getup', sets: 3, reps: '각 2' },
      { exId: 'dips', sets: 3, reps: '8-12' },
      { exId: 'towel-pullup', sets: 3, reps: '최대' },
    ],
  },
];
