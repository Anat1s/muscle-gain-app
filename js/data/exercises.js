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
  calves: '종아리',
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
    muscles: ['posterior', 'back', 'legs', 'grip'], demo: 'deadlift',
    cues: ['바는 발 중앙 위, 정강이에 가깝게', '등을 편 채 바닥을 밀어내듯 당기기', '끝에서 엉덩이를 앞으로, 허리를 뒤로 젖히지 않기'],
  },
  {
    id: 'romanian-deadlift', name: '루마니안 데드리프트', en: 'Romanian Deadlift', cat: 'gym', equip: '바벨',
    muscles: ['posterior', 'back', 'grip'], demo: 'romanian-deadlift',
    cues: ['무릎은 살짝만 굽히고 고정', '엉덩이를 뒤로 밀며 바를 다리에 붙여 내리기', '뒷허벅지가 당기면 엉덩이를 앞으로 밀며 일어서기'],
  },
  {
    id: 'bench-press', name: '바벨 벤치프레스', en: 'Barbell Bench Press', cat: 'gym', equip: '바벨·벤치',
    muscles: ['chest', 'shoulders', 'arms'], demo: 'bench-press',
    cues: ['날개뼈를 모아 내리고 발로 바닥 고정', '바는 명치~가슴 하단으로 내리기', '팔꿈치는 몸통과 45~70도'],
  },
  {
    id: 'incline-db-press', name: '인클라인 덤벨 프레스', en: 'Incline Dumbbell Press', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['chest', 'shoulders', 'arms'], demo: 'incline-db-press',
    cues: ['벤치 각도 30도 전후', '덤벨은 가슴 위쪽 옆으로 깊게 내리기', '위에서 덤벨끼리 부딪히지 않게'],
  },
  {
    id: 'db-shoulder-press', name: '덤벨 숄더 프레스', en: 'Dumbbell Shoulder Press', cat: 'gym', equip: '덤벨',
    muscles: ['shoulders', 'arms', 'core'], demo: 'db-shoulder-press',
    cues: ['덤벨은 어깨 옆, 팔꿈치는 손목 바로 아래', '갈비뼈를 내리고 머리 위로 곧게', '2초 동안 천천히 내리기'],
  },
  {
    id: 'barbell-row', name: '바벨 로우', en: 'Barbell Row', cat: 'gym', equip: '바벨',
    muscles: ['back', 'arms', 'posterior'], demo: 'barbell-row',
    cues: ['상체를 45도 정도 숙이고 등을 편 채 고정', '바를 배꼽 쪽으로 당기기', '반동 없이 천천히 내리기'],
  },
  {
    id: 'pull-up', name: '풀업', en: 'Pull-up', cat: 'gym', equip: '철봉',
    muscles: ['back', 'arms', 'grip'], demo: 'pull-up',
    cues: ['어깨를 먼저 내리고 시작', '가슴을 바 쪽으로 당기기', '완전히 내려와서 다음 반복'],
  },
  {
    id: 'lat-pulldown', name: '랫풀다운', en: 'Lat Pulldown', cat: 'gym', equip: '머신',
    muscles: ['back', 'arms'], demo: 'lat-pulldown',
    cues: ['가슴을 들고 살짝 뒤로 기대기', '팔꿈치를 옆구리로 끌어내리기', '올라갈 때 천천히'],
  },
  {
    id: 'dips', name: '딥스', en: 'Dips', cat: 'gym', equip: '딥스 바',
    muscles: ['chest', 'arms', 'shoulders'], demo: 'dips',
    cues: ['어깨는 내리고 가슴을 살짝 앞으로', '팔꿈치 90도 정도까지 내리기', '어깨가 아프면 깊이를 줄이기'],
  },
  {
    id: 'leg-press', name: '레그프레스', en: 'Leg Press', cat: 'gym', equip: '머신',
    muscles: ['legs', 'posterior'], demo: 'leg-press',
    cues: ['허리가 등받이에서 뜨지 않는 깊이까지', '무릎은 발끝 방향', '무릎을 완전히 잠그지 않기'],
  },
  {
    id: 'db-lunge', name: '덤벨 런지', en: 'Dumbbell Lunge', cat: 'gym', equip: '덤벨',
    muscles: ['legs', 'posterior', 'core'], demo: 'db-lunge',
    cues: ['보폭은 넉넉하게, 상체는 세우기', '뒷무릎이 바닥에 닿기 직전까지', '앞발 뒤꿈치로 밀며 일어서기'],
  },
  {
    id: 'db-curl', name: '덤벨 컬', en: 'Dumbbell Curl', cat: 'gym', equip: '덤벨',
    muscles: ['arms', 'grip'], demo: 'db-curl',
    cues: ['팔꿈치는 옆구리에 고정', '반동 없이 들어올리기', '3초 동안 천천히, 끝까지 펴기'],
  },
  {
    id: 'triceps-extension', name: '덤벨 오버헤드 익스텐션', en: 'Overhead Triceps Extension', cat: 'gym', equip: '덤벨',
    muscles: ['arms'], demo: 'triceps-extension',
    cues: ['양손으로 덤벨 하나를 머리 위로', '팔꿈치는 앞을 향하게 고정', '머리 뒤로 깊게 내렸다가 펴기'],
  },

  // ---------- 부위별 보강 (어깨 · 팔 · 가슴 · 등 · 하체 · 코어) ----------
  {
    id: 'barbell-ohp', name: '바벨 오버헤드 프레스', en: 'Barbell Overhead Press', cat: 'gym', equip: '바벨',
    muscles: ['shoulders', 'arms', 'core'], demo: 'barbell-ohp',
    cues: ['바는 쇄골 위, 손은 어깨보다 살짝 넓게', '엉덩이와 배에 힘을 주고 머리 위로 곧게', '바가 이마를 지나면 머리를 살짝 앞으로'],
  },
  {
    id: 'lateral-raise', name: '사이드 레터럴 레이즈', en: 'Lateral Raise', cat: 'gym', equip: '덤벨',
    muscles: ['shoulders'], demo: 'lateral-raise',
    cues: ['팔꿈치를 살짝 굽힌 채 옆으로 들기', '손이 아니라 팔꿈치를 든다는 느낌으로 어깨 높이까지', '가벼운 무게로 2초 동안 천천히 내리기'],
  },
  {
    id: 'rear-delt-fly', name: '벤트오버 리어 델트 플라이', en: 'Bent-over Rear Delt Fly', cat: 'gym', equip: '덤벨',
    muscles: ['shoulders', 'back'], demo: 'rear-delt-fly',
    cues: ['상체를 숙이고 등은 편 채 고정', '팔을 옆으로 벌려 어깨 뒤쪽으로 들기', '날개뼈를 세게 모으지 말고 어깨 뒤에 집중'],
  },
  {
    id: 'front-plate-raise', name: '원판 프런트 레이즈', en: 'Plate Front Raise', cat: 'gym', equip: '원판',
    muscles: ['shoulders', 'grip'], demo: 'front-plate-raise',
    cues: ['원판 양옆을 잡고 팔을 살짝 굽히기', '눈높이까지 들고 1초 멈추기', '허리를 젖히지 않기'],
  },
  {
    id: 'face-pull', name: '페이스 풀', en: 'Face Pull', cat: 'gym', equip: '케이블',
    muscles: ['shoulders', 'back'], demo: 'face-pull',
    cues: ['로프를 눈높이에 걸고 얼굴 쪽으로 당기기', '끝에서 손이 팔꿈치보다 위로 오게', '가볍게, 어깨 뒤쪽을 느끼며'],
  },
  {
    id: 'shrug', name: '덤벨 슈러그', en: 'Dumbbell Shrug', cat: 'gym', equip: '덤벨',
    muscles: ['back', 'neck', 'grip'], demo: 'shrug',
    cues: ['팔은 펴고 어깨만 귀 쪽으로 곧게 올리기', '위에서 1초 멈추기', '어깨를 돌리지 않기'],
  },
  {
    id: 'barbell-curl', name: '바벨 컬', en: 'Barbell Curl', cat: 'gym', equip: '바벨',
    muscles: ['arms', 'grip'], demo: 'barbell-curl',
    cues: ['팔꿈치를 옆구리에 고정', '허리 반동 없이 들어올리기', '2~3초 동안 끝까지 내리기'],
  },
  {
    id: 'hammer-curl', name: '해머 컬', en: 'Hammer Curl', cat: 'gym', equip: '덤벨',
    muscles: ['arms', 'grip'], demo: 'hammer-curl',
    cues: ['손바닥이 서로 마주 보게 잡기', '팔꿈치 고정, 엄지가 어깨를 향하게', '팔 바깥쪽과 전완까지 같이 커져요'],
  },
  {
    id: 'incline-curl', name: '인클라인 덤벨 컬', en: 'Incline Dumbbell Curl', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['arms'], demo: 'incline-curl',
    cues: ['벤치 45~60도에 기대고 팔을 아래로 늘어뜨리기', '팔꿈치가 앞으로 나오지 않게', '맨 아래에서 충분히 늘리기'],
  },
  {
    id: 'close-grip-bench', name: '클로즈그립 벤치프레스', en: 'Close-grip Bench Press', cat: 'gym', equip: '바벨·벤치',
    muscles: ['arms', 'chest', 'shoulders'], demo: 'close-grip-bench',
    cues: ['손 간격은 어깨너비 정도 (너무 좁으면 손목 부담)', '팔꿈치를 몸통 가까이', '가슴 아래쪽으로 내렸다가 밀기'],
  },
  {
    id: 'skull-crusher', name: '라잉 트라이셉스 익스텐션', en: 'Lying Triceps Extension', cat: 'gym', equip: '바벨·벤치',
    muscles: ['arms'], demo: 'skull-crusher',
    cues: ['누워서 바를 이마 뒤쪽으로 내리기', '위팔은 고정하고 팔꿈치만 굽혔다 펴기', '팔꿈치가 아프면 덤벨로 바꾸기'],
  },
  {
    id: 'cable-pushdown', name: '케이블 푸시다운', en: 'Cable Pushdown', cat: 'gym', equip: '케이블',
    muscles: ['arms'], demo: 'cable-pushdown',
    cues: ['팔꿈치를 옆구리에 붙이고 고정', '끝까지 펴고 1초 힘주기', '몸으로 누르지 않기'],
  },
  {
    id: 'wrist-curl', name: '리스트 컬', en: 'Wrist Curl', cat: 'gym', equip: '덤벨',
    muscles: ['grip'], demo: 'wrist-curl',
    cues: ['전완을 허벅지나 벤치에 올리고 손목만 움직이기', '손끝까지 굴려 내렸다가 말아 올리기', '가볍게 횟수를 많이'],
  },
  {
    id: 'db-bench', name: '덤벨 벤치프레스', en: 'Dumbbell Bench Press', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['chest', 'shoulders', 'arms'], demo: 'db-bench',
    cues: ['날개뼈를 모아 벤치에 고정', '덤벨을 가슴 옆까지 깊게 내리기', '올릴 때 가슴을 모으는 느낌으로'],
  },
  {
    id: 'db-fly', name: '덤벨 플라이', en: 'Dumbbell Fly', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['chest'], demo: 'db-fly',
    cues: ['팔꿈치를 살짝 굽힌 각도로 고정', '큰 나무를 껴안듯 넓게 벌리기', '어깨가 당기기 전까지만, 가벼운 무게로'],
  },
  {
    id: 'cable-crossover', name: '케이블 크로스오버', en: 'Cable Crossover', cat: 'gym', equip: '케이블',
    muscles: ['chest'], demo: 'cable-crossover',
    cues: ['한 발을 앞에 두고 상체를 살짝 숙이기', '가슴 앞에서 손을 모으고 1초 멈추기', '팔꿈치 각도는 그대로'],
  },
  {
    id: 'push-up', name: '푸시업', en: 'Push-up', cat: 'gym', equip: '맨몸',
    muscles: ['chest', 'arms', 'core'], demo: 'push-up',
    cues: ['머리부터 발뒤꿈치까지 일직선', '팔꿈치는 몸통과 45도', '쉬우면 원판을 등에 얹거나 발을 높이기'],
  },
  {
    id: 'one-arm-row', name: '원암 덤벨 로우', en: 'One-arm Dumbbell Row', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['back', 'arms', 'grip'], demo: 'one-arm-row',
    cues: ['한 손과 무릎을 벤치에 대고 등을 펴기', '팔꿈치를 골반 쪽으로 당기기', '몸통을 돌리지 않기'],
  },
  {
    id: 'seated-row', name: '시티드 케이블 로우', en: 'Seated Cable Row', cat: 'gym', equip: '케이블',
    muscles: ['back', 'arms'], demo: 'seated-row',
    cues: ['가슴을 펴고 허리는 세운 채 고정', '손잡이를 배꼽 쪽으로 당기기', '풀 때 날개뼈까지 앞으로 늘리기'],
  },
  {
    id: 'straight-arm-pulldown', name: '스트레이트암 풀다운', en: 'Straight-arm Pulldown', cat: 'gym', equip: '케이블',
    muscles: ['back'], demo: 'straight-arm-pulldown',
    cues: ['팔을 거의 편 채 바를 허벅지까지 누르기', '겨드랑이 아래(광배)에 집중', '상체는 흔들지 않기'],
  },
  {
    id: 'back-extension', name: '백 익스텐션', en: 'Back Extension', cat: 'gym', equip: '머신',
    muscles: ['posterior', 'back'], demo: 'back-extension',
    cues: ['골반이 패드 위쪽에 걸치게', '등을 편 채 엉덩이에서 접었다 펴기', '위에서 허리를 뒤로 젖히지 않기'],
  },
  {
    id: 'bulgarian-split-squat', name: '불가리안 스플릿 스쿼트', en: 'Bulgarian Split Squat', cat: 'gym', equip: '덤벨·벤치',
    muscles: ['legs', 'posterior'], demo: 'bulgarian-split-squat',
    cues: ['뒷발을 벤치에 얹고 앞발은 넉넉히 앞으로', '앞발 전체로 밀며 일어서기', '약한 다리부터, 양쪽 같은 횟수'],
  },
  {
    id: 'goblet-squat', name: '고블릿 스쿼트', en: 'Goblet Squat', cat: 'gym', equip: '덤벨',
    muscles: ['legs', 'posterior', 'core'], demo: 'goblet-squat',
    cues: ['덤벨을 가슴 앞에 세로로 들기', '팔꿈치가 무릎 안쪽을 스치듯 깊게 앉기', '상체를 세우기 — 스쿼트 연습에도 좋아요'],
  },
  {
    id: 'leg-extension', name: '레그 익스텐션', en: 'Leg Extension', cat: 'gym', equip: '머신',
    muscles: ['legs'], demo: 'leg-extension',
    cues: ['무릎 축을 머신 축에 맞추기', '끝까지 펴고 1초 멈추기', '천천히 내리기'],
  },
  {
    id: 'leg-curl', name: '레그 컬', en: 'Leg Curl', cat: 'gym', equip: '머신',
    muscles: ['posterior'], demo: 'leg-curl',
    cues: ['골반이 패드에서 뜨지 않게', '뒤꿈치를 엉덩이 쪽으로', '돌아갈 때 3초 버티기'],
  },
  {
    id: 'hip-thrust', name: '바벨 힙 쓰러스트', en: 'Barbell Hip Thrust', cat: 'gym', equip: '바벨·벤치',
    muscles: ['posterior', 'legs'], demo: 'hip-thrust',
    cues: ['날개뼈 아래를 벤치에 걸치기', '턱을 당기고 엉덩이를 천장으로 밀기', '위에서 정강이가 수직, 1초 힘주기'],
  },
  {
    id: 'calf-raise', name: '스탠딩 카프 레이즈', en: 'Standing Calf Raise', cat: 'gym', equip: '덤벨·원판',
    muscles: ['calves'], demo: 'calf-raise',
    cues: ['원판이나 계단에 앞꿈치를 올리기', '뒤꿈치를 끝까지 내렸다가 최대로 들기', '위에서 1초 멈추기'],
  },
  {
    id: 'hanging-leg-raise', name: '행잉 레그 레이즈', en: 'Hanging Leg Raise', cat: 'gym', equip: '철봉',
    muscles: ['core', 'grip'], demo: 'hanging-leg-raise',
    cues: ['매달려서 어깨를 살짝 내리기', '골반을 말아 올리며 다리 들기', '어려우면 무릎을 굽혀서'],
  },
  {
    id: 'plank', name: '플랭크', en: 'Plank', cat: 'gym', equip: '맨몸',
    muscles: ['core'], unit: 'sec', demo: 'plank',
    cues: ['팔꿈치는 어깨 바로 아래', '엉덩이를 조이고 몸을 일직선으로', '시간(초)으로 기록'],
  },
  // ---------- 맨몸 (집에서) ----------
  {
    id: 'bw-squat', name: '맨몸 스쿼트', en: 'Bodyweight Squat', cat: 'gym', equip: '맨몸',
    muscles: ['legs', 'posterior'], demo: 'bw-squat',
    cues: ['발은 어깨너비, 발끝은 살짝 바깥으로', '의자에 앉듯 엉덩이를 뒤로 빼며 앉기', '무릎은 발끝 방향, 뒤꿈치는 바닥에 붙이기'],
  },
  {
    id: 'bw-lunge', name: '맨몸 런지', en: 'Bodyweight Lunge', cat: 'gym', equip: '맨몸',
    muscles: ['legs', 'posterior'], demo: 'bw-lunge',
    cues: ['한 발을 뒤로 크게 빼며 그대로 앉기', '앞무릎은 발목 위, 뒷무릎은 바닥에 닿기 직전까지', '앞발 뒤꿈치로 밀어 돌아오기. 좌우 번갈아'],
  },
  {
    id: 'glute-bridge', name: '힙 브릿지', en: 'Glute Bridge', cat: 'gym', equip: '맨몸',
    muscles: ['posterior', 'core'], demo: 'glute-bridge',
    cues: ['누워서 무릎을 세우고 발은 엉덩이 가까이', '뒤꿈치로 밀어 어깨부터 무릎까지 일직선', '위에서 엉덩이를 조이며 1초. 허리는 꺾지 않기'],
  },
  {
    id: 'superman', name: '슈퍼맨', en: 'Superman Hold', cat: 'gym', equip: '맨몸',
    muscles: ['back', 'posterior'], demo: 'superman',
    cues: ['엎드려서 팔을 앞으로 뻗기', '팔·가슴·다리를 같이 들고 1~2초 멈추기', '고개는 들지 말고 바닥 보기. 허리가 아프면 낮게'],
  },
  {
    id: 'pike-push-up', name: '파이크 푸시업', en: 'Pike Push-up', cat: 'gym', equip: '맨몸',
    muscles: ['shoulders', 'arms'], demo: 'pike-push-up',
    cues: ['푸시업 자세에서 엉덩이를 높이 들어 ㅅ자 만들기', '팔꿈치를 굽혀 정수리를 두 손 사이 바닥 가까이로', '엉덩이 높이는 그대로 두고 밀어 올리기'],
  },
  {
    id: 'diamond-push-up', name: '다이아몬드 푸시업', en: 'Diamond Push-up', cat: 'gym', equip: '맨몸',
    muscles: ['arms', 'chest', 'shoulders'], demo: 'diamond-push-up',
    cues: ['두 손을 모아 엄지와 검지로 마름모 만들기', '팔꿈치는 벌리지 말고 몸 옆으로', '머리부터 발끝까지 일직선. 어려우면 무릎 대기'],
  },
  {
    id: 'side-plank', name: '사이드 플랭크', en: 'Side Plank', cat: 'gym', equip: '맨몸',
    muscles: ['core'], unit: 'sec', demo: 'side-plank',
    cues: ['팔꿈치는 어깨 바로 아래', '엉덩이를 들어 머리부터 발끝까지 일직선', '어려우면 아래쪽 무릎 대기. 좌우 똑같이'],
  },
  {
    id: 'mountain-climber', name: '마운틴 클라이머', en: 'Mountain Climber', cat: 'gym', equip: '맨몸',
    muscles: ['core', 'legs', 'shoulders'], unit: 'sec', demo: 'mountain-climber',
    cues: ['푸시업 자세에서 어깨는 손목 위에', '무릎을 가슴 쪽으로 빠르게 번갈아 당기기', '엉덩이가 위로 솟지 않게'],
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
    muscles: ['grip'], unit: 'sec', demo: 'plate-pinch',
    cues: ['매끈한 면이 바깥으로 오게 원판 2장을 맞대기', '손가락과 엄지로 꼬집듯 잡고 버티기', '시간(초)으로 기록'],
  },
  {
    id: 'neck-flexion', name: '원판 넥 플렉션', en: 'Plate Neck Flexion', cat: 'grapple', equip: '원판·벤치',
    muscles: ['neck'], demo: 'neck-flexion',
    cues: ['벤치에 누워 이마에 수건+가벼운 원판', '턱을 가슴 쪽으로 천천히 당기기', '처음엔 아주 가볍게, 반동 금지'],
  },
  {
    id: 'neck-extension', name: '원판 넥 익스텐션', en: 'Plate Neck Extension', cat: 'grapple', equip: '원판·벤치',
    muscles: ['neck'], demo: 'neck-extension',
    cues: ['벤치에 엎드려 뒤통수에 수건+원판', '천천히 고개를 들어 올리기', '통증이 있으면 즉시 중단'],
  },
  {
    id: 'farmers-carry', name: '파머스 캐리', en: "Farmer's Carry", cat: 'grapple', equip: '덤벨',
    muscles: ['grip', 'core', 'back'], unit: 'sec', demo: 'farmers-carry',
    cues: ['무거운 덤벨을 양손에', '어깨를 내리고 몸을 세운 채 걷기', '시간(초)으로 기록'],
  },
  {
    id: 'zercher-squat', name: '저처 스쿼트', en: 'Zercher Squat', cat: 'grapple', equip: '바벨',
    muscles: ['legs', 'core', 'back'], demo: 'zercher-squat',
    cues: ['바를 팔꿈치 안쪽에 걸어 가슴 앞에', '상체를 세운 채 깊게 앉기', '상대를 들어올리는 자세와 비슷'],
  },
  {
    id: 'db-snatch', name: '원암 덤벨 스내치', en: 'One-arm Dumbbell Snatch', cat: 'grapple', equip: '덤벨',
    muscles: ['posterior', 'shoulders', 'back'], demo: 'db-snatch',
    cues: ['엉덩이를 폭발적으로 펴며 시작', '덤벨을 몸 가까이로 끌어올리기', '머리 위에서 팔을 펴고 받기'],
  },
  {
    id: 'turkish-getup', name: '터키시 겟업', en: 'Turkish Get-up', cat: 'grapple', equip: '덤벨·케틀벨',
    muscles: ['core', 'shoulders', 'legs'], demo: 'turkish-getup',
    cues: ['누운 자세에서 한 손으로 무게를 위로', '시선은 무게에, 단계별로 천천히 일어서기', '양쪽 번갈아'],
  },
  {
    id: 'towel-pullup', name: '수건 풀업', en: 'Towel Pull-up', cat: 'grapple', equip: '철봉·수건',
    muscles: ['back', 'grip', 'arms'], demo: 'towel-pullup',
    cues: ['철봉에 수건 2개를 걸고 잡기', '도복 깃을 잡는 그립 강화', '어려우면 매달리기(초)부터'],
  },
  {
    id: 'db-thruster', name: '덤벨 스러스터', en: 'Dumbbell Thruster', cat: 'grapple', equip: '덤벨',
    muscles: ['legs', 'shoulders', 'core'], demo: 'db-thruster',
    cues: ['덤벨을 어깨에 두고 스쿼트', '일어서는 힘으로 머리 위까지 밀기', '체력 훈련용으로 쉬는 시간 짧게'],
  },
  {
    id: 'hindu-push-up', name: '힌두 푸시업', en: 'Hindu Push-up', cat: 'grapple', equip: '맨몸',
    muscles: ['chest', 'shoulders', 'arms'], demo: 'hindu-push-up',
    cues: ['엉덩이를 높이 든 ㅅ자 자세에서 시작', '가슴이 바닥을 스치듯 앞으로 나가며 상체 들기', '팔을 편 채 엉덩이를 밀어 처음 자세로'],
  },
  {
    id: 'sprawl', name: '스프롤', en: 'Sprawl', cat: 'grapple', equip: '맨몸',
    muscles: ['legs', 'core', 'posterior', 'chest'], demo: 'sprawl',
    cues: ['무릎을 낮춘 자세에서 두 손을 바닥에 짚기', '두 다리를 뒤로 던지며 엉덩이로 누르기 (태클 막는 동작)', '바로 발을 당겨 와 처음 자세로. 층간 소음이 걱정되면 한 발씩'],
  },
];

export const EX_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
