// 운동마다 무엇을 보고 어디부터 고치라고 할지
// 각도는 도, 거리는 몸통 길이(어깨~엉덩이)를 1로 잡은 값. [조금, 많이] 두 단계
// 영상으로 잰 각도는 5도쯤 틀릴 수 있어서, 교과서 기준보다 넉넉하게 잡음
// ghost: 바른 자리를 점선으로 보여 주는 방법 (form-view.js), part: 빨갛게 칠할 곳

const swing = { ghost: ['trunk', 'start'], name: '상체 반동', text: '상체를 흔들어서 들어요', cue: '몸은 가만히', fix: '배에 힘을 주고 상체를 고정하세요. 몸을 흔들어야 들리면 무게를 한 단계 낮춰 주세요.', part: ['trunk'], view: 'side' };
const diff = (q, base, lim, c) => q && !Number.isNaN(base) && { v: q.v - base, i: q.i, level: c.level(q.v - base, lim) };

export const CHECKS = {
  // ---------- 스쿼트·런지 ----------
  depth: { ghost: ['sit'], name: '앉는 깊이', text: '덜 앉았어요', cue: '조금 더 깊게', fix: '허벅지가 바닥과 나란해질 때까지 앉아 보세요. 뒤꿈치가 뜨면 발을 조금 더 넓게 벌려 보세요.', part: ['thigh'], view: 'side', run: (c) => c.reach('thigh', 'work', -1, c.lim('depth', [18, 31])) },
  depthF: { ghost: ['sitF'], name: '앉는 깊이', text: '덜 앉았어요', cue: '조금 더 깊게', fix: '허벅지가 바닥과 나란해질 때까지 앉아 보세요.', part: ['thigh'], view: 'front', run: (c) => { const q = c.peak('hipH', 'work', -1); const v = q && q.v / c.mid('hipH', 'rest'); return q && { v, i: q.i, level: c.level(v, [0.68, 0.8]), at: 'work' }; } },
  trunkFwd: { ghost: ['trunk', 36], name: '상체 각도', text: '상체를 너무 숙였어요', cue: '가슴 들고', fix: '가슴을 들고 엉덩이와 무릎을 같이 굽혀 보세요. 무게를 조금 줄이면 쉬워져요.', part: ['trunk'], view: 'side', run: (c) => c.never('trunk', 'deep', 1, c.lim('trunk', [48, 58])) },
  hipsFirst: { ghost: ['trunk', 'base'], name: '일어나는 순서', text: '엉덩이가 먼저 올라와요', cue: '가슴도 같이', fix: '바닥을 밀 때 가슴과 엉덩이가 같은 빠르기로 올라오게 해 보세요.', part: ['trunk'], view: 'side', run: (c) => diff(c.peak('trunk', 'second', 1), c.mid('trunk', 'work'), [12, 19], c) },
  heel: { ghost: ['heel'], name: '발뒤꿈치', text: '발뒤꿈치가 떠요', cue: '발뒤꿈치 붙이고', fix: '발 전체로 바닥을 누르세요. 발목이 뻣뻣하면 뒤꿈치 밑에 얇은 원판을 대도 좋아요.', part: ['foot', 'shin'], view: 'side', run: (c) => diff(c.peak('heel', 'deep', 1), c.mid('heel', 'rest'), [14, 23], c) },
  valgus: { ghost: ['knees'], name: '무릎 방향', text: '무릎이 안으로 모여요', cue: '무릎을 바깥으로', fix: '앉고 일어설 때 무릎을 둘째 발가락 쪽으로 밀어 주세요.', part: ['thigh', 'shin'], view: 'front', run: (c) => c.never('kneeW', 'deep', -1, [0.89, 0.79]) },
  shift: { ghost: ['center'], name: '좌우 균형', text: '몸이 한쪽으로 쏠려요', cue: '가운데로', fix: '양발에 무게를 똑같이 싣고, 엉덩이가 두 발 가운데로 내려오게 하세요.', part: ['trunk'], view: 'front', run: (c) => { const b = c.mid('shift', 'rest'); const q = c.vals('shift', 'deep').map((x) => ({ i: x.i, v: Math.abs(x.v - b) })).sort((x, y) => y.v - x.v)[2]; return q && { ...q, level: c.level(q.v, [0.17, 0.28]) }; } },
  lunge: { ghost: ['sit'], name: '앉는 깊이', text: '덜 앉았어요', cue: '조금 더 깊게', fix: '앞 허벅지가 바닥과 나란해질 때까지 몸을 곧게 내려 보세요.', part: ['thigh'], view: 'side', run: (c) => c.reach('thigh', 'work', -1, c.lim('lunge', [23, 38])) },
  kneeFwd: { ghost: ['shin', 8], name: '앞무릎', text: '앞무릎이 너무 앞으로 나가요', cue: '무릎은 발목 위로', fix: '보폭을 조금 넓히고, 앞발 뒤꿈치로 바닥을 밀어 주세요.', part: ['shin'], view: 'side', run: (c) => c.never('shin', 'work', 1, c.lim('shin', [36, 47])) },
  legBack: { ghost: ['knee', 90], name: '무릎 굽히기', text: '덜 굽혔어요', cue: '조금 더 깊게', fix: '무릎이 직각에 가까워질 때까지 내려 주세요. 허리가 뜨기 전까지만요.', part: ['thigh', 'shin'], run: (c) => c.reach('knee', 'work', -1, c.lim('knee', [104, 120])) },
  legOut: { ghost: ['knee', 174], name: '무릎 펴기', text: '끝까지 안 폈어요', cue: '끝까지 펴고', fix: '맨 위에서 무릎을 거의 다 펴고 1초 멈춰 보세요.', part: ['shin'], run: (c) => c.reach('knee', 'work', 1, [156, 140]) },
  standUp: { ghost: ['stand'], name: '다 일어서기', text: '끝까지 안 섰어요', cue: '끝까지 일어서요', fix: '맨 위에서 엉덩이와 무릎을 다 펴고 똑바로 선 다음 내려가세요.', part: ['thigh', 'trunk'], view: 'side', run: (c) => c.reach('knee', 'rest', 1, [150, 134]) },

  // ---------- 숙였다 펴는 운동 ----------
  hinge: { ghost: ['trunk', 62], name: '숙이는 깊이', text: '덜 숙였어요', cue: '엉덩이를 더 뒤로', fix: '무릎은 그대로 두고 엉덩이를 뒤로 쭉 빼면서, 바벨이 정강이 가운데 올 때까지 숙여 보세요.', part: ['trunk'], view: 'side', run: (c) => c.reach('trunk', 'work', 1, [52, 38]) },
  rdlKnee: { ghost: ['rdl'], name: '무릎 고정', text: '무릎을 너무 굽혀요', cue: '무릎은 살짝만', fix: '스쿼트처럼 앉지 말고, 무릎은 살짝만 굽힌 채로 엉덩이만 뒤로 빼세요.', part: ['thigh', 'shin'], view: 'side', run: (c) => {
    // 원판에 가리면 무릎이 엉뚱하게 잡히므로, 엉덩이도 스쿼트처럼 많이 내려왔을 때만
    const [q, h] = [c.never('knee', 'work', -1, [128, 112]), c.peak('drop', 'work', 1)];
    return q && { ...q, level: h ? Math.min(q.level, c.level(h.v, [0.27, 0.36])) : 0 };
  } },
  barFar: { ghost: ['bar'], name: '바벨과 몸 거리', text: '바벨이 몸에서 멀어져요', cue: '바벨을 다리에 붙이고', fix: '바벨이 다리를 스치듯 오르내리게 하세요. 겨드랑이를 꽉 조이면 붙어요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.never('hand', 'all', 1, [0.46, 0.64]) },
  pullOrder: { ghost: ['trunk', 'base'], name: '드는 순서', text: '엉덩이가 먼저 올라와요', cue: '가슴도 같이', fix: '바닥을 밀면서 가슴과 엉덩이가 같이 올라오게 하세요. 처음에 배에 힘을 꽉 주면 좋아요.', part: ['trunk'], view: 'side', run: (c) => diff(c.peak('trunk', 'first', 1), c.mid('trunk', 'before'), [11, 18], c) },
  hipsLow: { ghost: ['hipUp'], name: '시작 자세', text: '엉덩이가 너무 낮아요', cue: '엉덩이를 조금 높게', fix: '스쿼트처럼 앉지 말고, 엉덩이가 무릎보다 높고 어깨보다 낮은 자리에서 시작하세요.', part: ['thigh'], view: 'side', run: (c) => c.never('thigh', 'before', -1, [2, -10]) },
  lockHip: { ghost: ['stand'], name: '다 일어서기', text: '끝까지 안 섰어요', cue: '엉덩이를 앞으로', fix: '맨 위에서 엉덩이를 앞으로 밀어 똑바로 서세요.', part: ['trunk', 'thigh'], view: 'side', run: (c) => c.reach('hipA', c.lim('top', 'work'), 1, [156, 143]) },
  leanBack: { ghost: ['trunk', 0], name: '맨 위 자세', text: '맨 위에서 허리를 뒤로 젖혀요', cue: '허리 젖히지 말고', fix: '똑바로 선 데서 멈추세요. 뒤로 젖히는 대신 엉덩이에 힘을 주면 돼요.', part: ['trunk'], view: 'side', run: (c) => c.never('trunk', c.lim('top', 'work'), -1, [-10, -17]) },
  round: { ghost: ['back'], name: '등 모양', text: '등이 둥글게 말려요', cue: '가슴 펴고', fix: '가슴을 펴고 배에 힘을 준 채로 숙이세요. 등이 말리기 시작하면 거기까지만 내려가거나 무게를 줄이세요.', part: ['trunk'], view: 'side', run: (c) => { const q = c.vals('round', 'all').sort((a, b) => b.v - a.v)[0]; return q && { ...q, level: c.level(q.v, [0.09, 0.13]) }; } },
  upright: { ghost: ['trunk', 52], name: '상체 각도', text: '상체가 너무 서 있어요', cue: '더 숙이고', fix: '엉덩이를 뒤로 빼고 상체를 바닥과 45도보다 더 숙인 채로 당겨 보세요.', part: ['trunk'], view: 'side', run: (c) => { const v = c.mid('trunk', 'all'); return { v, i: c.rep.m, level: c.level(-v, c.lim('upright', [33, 22]).map((x) => -x)) }; } },
  extOver: { ghost: ['long'], name: '맨 위 자세', text: '허리를 너무 젖혀요', cue: '일직선까지만', fix: '몸이 일직선이 되는 데서 멈추세요. 더 올리면 허리에 부담만 가요.', part: ['trunk'], view: 'side', run: (c) => c.never('line', 'work', 1, [15, 25]) },
  extLow: { ghost: ['long'], name: '올라오는 높이', text: '덜 올라왔어요', cue: '일직선까지', fix: '머리부터 다리까지 일직선이 될 때까지 올라오세요.', part: ['trunk'], view: 'side', run: (c) => c.reach('hipA', 'work', 1, [160, 146]) },
  thrustTop: { ghost: ['bridge'], name: '엉덩이 높이', text: '엉덩이를 끝까지 안 올렸어요', cue: '엉덩이를 끝까지', fix: '어깨부터 무릎까지 일직선이 될 때까지 엉덩이를 올리고 1초 조여 주세요.', part: ['trunk', 'thigh'], view: 'side', run: (c) => c.reach('hipUp', 'work', 1, [160, 147]) },
  thrustOver: { ghost: ['bridge'], name: '맨 위 허리', text: '허리를 너무 젖혀요', cue: '갈비뼈 내리고', fix: '턱을 당기고 갈비뼈를 내린 채로, 엉덩이 힘으로만 올리세요.', part: ['trunk'], view: 'side', run: (c) => c.never('hipUp', 'work', 1, [195, 206]) },
  shinTilt: { ghost: ['shin', 0], name: '발 위치', text: '발 위치가 맞지 않아요', cue: '발을 옮겨 보세요', fix: '맨 위에서 정강이가 바닥과 직각이 되는 자리에 발을 두세요.', part: ['shin'], view: 'side', run: (c) => { const v = Math.abs(c.mid('shin', 'work')); return { v, i: c.rep.m, level: c.level(v, [22, 90]) }; } },

  // ---------- 밀기 ----------
  lockArm: { ghost: ['armOut'], name: '팔 펴기', text: '팔을 끝까지 안 폈어요', cue: '끝까지 밀고', fix: '맨 위에서 팔꿈치를 거의 다 펴 주세요.', part: ['upper', 'fore'], run: (c) => c.reach('elbow', c.lim('open', 'work'), 1, c.lim('lock', [148, 132])) },
  pressLow: { ghost: ['armIn', 85], name: '내리는 깊이', text: '덜 내렸어요', cue: '더 내리고', fix: '덤벨이나 바가 턱 높이에 올 때까지 내린 다음 다시 밀어 주세요.', part: ['upper', 'fore'], run: (c) => c.reach('elbow', 'rest', -1, [108, 124]) },
  pressDeep: { ghost: ['armIn', 82], name: '내리는 깊이', text: '덜 내려갔어요', cue: '더 깊게', fix: '팔꿈치가 직각보다 조금 더 굽혀질 때까지 천천히 내려가세요.', part: ['upper', 'fore'], run: (c) => {
    const q = c.reach('elbow', 'work', -1, c.lim('deep', [104, 120]));
    const h = q && q.level && !c.X.fixedHand && c.peak('wr', 'work', -1); // 팔꿈치가 원판에 가려 잘못 잡힐 수 있어서, 손도 높이 있을 때만
    return h ? { ...q, level: Math.min(q.level, c.level(h.v, [0.4, 0.6])) } : q;
  } },
  arch: { ghost: ['trunk', 0], name: '허리', text: '허리를 뒤로 젖혀요', cue: '배에 힘', fix: '엉덩이와 배에 힘을 주고 갈비뼈를 내리세요. 그래도 젖혀지면 무게가 무거운 거예요.', part: ['trunk'], view: 'side', run: (c) => c.never('trunk', 'all', -1, c.lim('arch', [-14, -22])) },
  flyOpen: { ghost: ['handTo', 0.3], name: '벌리는 깊이', text: '덜 벌렸어요', cue: '더 넓게', fix: '가슴이 늘어나는 느낌이 들 때까지 두 팔을 천천히 벌려 내리세요. 어깨가 아프기 전까지만요.', part: ['upper', 'fore'], run: (c) => c.reach('wr', 'work', -1, [0.52, 0.68]) },
  uneven: { ghost: ['level'], name: '좌우 높이', text: '양쪽 높이가 달라요', cue: '양쪽 똑같이', fix: '약한 쪽 빠르기에 맞춰 두 손을 같은 높이로 움직이세요.', part: ['upper', 'fore'], view: 'front', run: (c) => c.never('wristDiff', 'all', 1, [0.24, 0.4]) },
  hipsUp: { ghost: ['hipBack'], name: '엉덩이', text: '엉덩이가 벤치에서 떠요', cue: '엉덩이 붙이고', fix: '엉덩이를 벤치에 붙인 채로 발로 바닥을 밀어 주세요. 뜬다면 무게를 낮추세요.', part: ['thigh'], view: 'side', run: (c) => c.range('hipY', 'all', [0.16, 0.26]) },
  sag: { ghost: ['line'], name: '몸통 일직선', text: '허리가 아래로 처져요', cue: '배에 힘', fix: '배꼽을 당기고 엉덩이를 조여서 머리부터 발끝까지 일직선을 만드세요.', part: ['trunk', 'thigh'], view: 'side', run: (c) => c.never('line', 'all', 1, [10, 18]) },
  pike: { ghost: ['line'], name: '몸통 일직선', text: '엉덩이가 위로 솟았어요', cue: '엉덩이 내리고', fix: '엉덩이를 어깨와 발끝을 잇는 선까지 내려 주세요.', part: ['trunk', 'thigh'], view: 'side', run: (c) => c.never('line', 'all', -1, [-24, -34]) },
  pikeHip: { ghost: ['hipHigh'], name: '엉덩이 높이', text: '엉덩이가 내려왔어요', cue: '엉덩이 더 높이', fix: '발을 손 쪽으로 조금 더 걸어와서 엉덩이를 높이 두세요. 몸이 펴지면 어깨 대신 가슴 운동이 돼요.', part: ['trunk', 'thigh'], view: 'side', run: (c) => c.never('hipA', 'all', 1, [122, 138]) },
  sideSag: { ghost: ['line'], name: '몸 일직선', text: '엉덩이가 아래로 처져요', cue: '엉덩이 올리고', fix: '아래쪽 옆구리에 힘을 주고 엉덩이를 들어서 머리부터 발끝까지 일직선을 만드세요.', part: ['trunk', 'thigh'], run: (c) => c.never('lineM', 'all', 1, [12, 20]) },
  sidePike: { ghost: ['line'], name: '몸 일직선', text: '엉덩이를 너무 높이 들었어요', cue: '엉덩이 조금 내리고', fix: '엉덩이를 어깨와 발을 잇는 선까지만 내려 주세요.', part: ['trunk', 'thigh'], run: (c) => c.never('lineM', 'all', -1, [-20, -30]) },
  climbHip: { ghost: ['hipDown'], name: '엉덩이 높이', text: '엉덩이가 위로 솟았어요', cue: '엉덩이 내리고', fix: '엉덩이를 어깨와 같은 높이까지 내리고 배에 힘을 주세요. 힘들면 다리를 천천히 바꾸세요.', part: ['trunk'], view: 'side', run: (c) => c.never('trunk', 'all', 1, [100, 112]) },
  climbHand: { ghost: ['armPlumb'], name: '손 위치', text: '어깨가 손보다 뒤로 빠졌어요', cue: '어깨를 손 위로', fix: '어깨가 손목 바로 위에 오게 몸을 조금 앞으로 옮기세요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.never('reachF', 'all', 1, [0.42, 0.6]) },

  // ---------- 당기기 ----------
  swing: { ...swing, run: (c) => c.range('trunk', 'all', c.lim('swing', [14, 23])) },
  pullShort: { ghost: ['armIn', 82], name: '당기는 끝', text: '덜 당겼어요', cue: '끝까지 당기고', fix: '팔꿈치가 몸통 뒤로 갈 때까지 당기고 1초 멈춰 보세요.', part: ['upper', 'fore'], run: (c) => (c.X.byHand ? c.reach('handOff', 'work', -1, [0.46, 0.62]) : c.reach('elbow', 'work', -1, c.lim('pull', [108, 125]))) },
  faceLow: { ghost: ['handTo', 0.4], name: '당기는 높이', text: '손이 너무 낮아요', cue: '얼굴 높이로', fix: '도르래를 얼굴보다 높게 두고, 로프를 이마 쪽으로 당기면서 두 손을 귀 옆으로 벌리세요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.reach('wr', 'work', 1, [0.14, -0.02]) },
  faceEnd: { ghost: ['handNear'], name: '당기는 끝', text: '덜 당겼어요', cue: '얼굴까지 당기고', fix: '손이 귀 옆에 올 때까지 당기고 1초 멈춰 보세요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.reach('reachF', 'work', -1, [0.66, 0.8]) },
  armOpen: { ghost: ['armOut'], name: '팔 펴기', text: '팔을 끝까지 안 폈어요', cue: '팔을 다 펴고', fix: '돌아올 때 팔을 거의 다 펴서 근육을 길게 늘려 주세요.', part: ['upper', 'fore'], run: (c) => c.reach('elbow', 'rest', 1, c.lim('openArm', [136, 120])) },
  chinTop: { ghost: ['chin'], name: '올라가는 높이', text: '턱이 봉까지 안 올라왔어요', cue: '턱을 봉 위로', fix: '가슴을 봉 쪽으로 끌어올린다고 생각하세요. 힘들면 고무밴드를 걸거나 내려오는 동작만 천천히 해도 좋아요.', part: ['upper', 'fore'], run: (c) => c.reach('chin', 'work', 1, c.lim('chin', [-0.16, -0.4])) },
  bodySwing: { ghost: ['plumb'], name: '몸 흔들림', text: '몸이 앞뒤로 흔들려요', cue: '몸 고정', fix: '다리를 모으고 배에 힘을 준 채로, 흔들림이 멈춘 다음 시작하세요.', part: ['trunk'], view: 'side', run: (c) => c.range('hipX', 'all', c.lim('bodySwing', [0.4, 0.65])) },
  pullBar: { ghost: ['handTo', 0.1], name: '당기는 끝', text: '덜 당겼어요', cue: '쇄골까지', fix: '바가 쇄골 근처에 올 때까지 팔꿈치를 아래로 당기세요.', part: ['upper', 'fore'], run: (c) => c.reach('wr', 'work', -1, [0.34, 0.58]) },
  pullLean: { ghost: ['trunk', -14], name: '상체 각도', text: '상체를 너무 뒤로 눕혀요', cue: '상체 세우고', fix: '살짝만 뒤로 기댄 채로 고정하고, 등으로 당겨 주세요.', part: ['trunk'], view: 'side', run: (c) => c.never('trunk', 'all', -1, c.lim('lean', [-30, -42])) },
  armStraight: { ghost: ['armOut'], name: '팔 모양', text: '팔꿈치가 굽어요', cue: '팔은 편 채로', fix: '팔꿈치를 살짝만 굽힌 채로 고정하고, 어깨만 움직여 내리세요.', part: ['upper', 'fore'], run: (c) => c.never('elbow', 'all', -1, c.lim('straight', [136, 118])) },

  // ---------- 팔·어깨 ----------
  drift: { ghost: ['upper', 6], name: '팔꿈치 고정', text: '팔꿈치가 앞으로 나가요', cue: '팔꿈치 고정', fix: '팔꿈치를 옆구리에 붙인 채로 두고, 아래팔만 움직이세요.', part: ['upper'], view: 'side', run: (c) => diff(c.peak('armF', 'all', 1), c.mid('armF', 'rest'), c.lim('drift', [30, 46]), c) },
  sway: { ...swing, ghost: ['trunk', 0], name: '허리 반동', text: '허리를 젖히며 반동을 써요', cue: '허리 반동 빼고', run: (c) => { const a = c.range('trunk', 'all', [11, 18]); const b = c.never('trunk', 'all', -1, [-12, -20]); return !a || (b && b.level > a.level) ? b : a; } },
  curlTop: { ghost: ['fore', 52], name: '올리는 높이', text: '덜 올렸어요', cue: '끝까지 올리고', fix: '손이 어깨 가까이 올 때까지 올린 다음 1초 멈추세요.', part: ['fore'], run: (c) => c.reach('elbow', 'work', -1, c.lim('curl', [77, 88])) },
  elbowStill: { ghost: ['upperBack'], name: '팔꿈치 고정', text: '팔꿈치가 움직여요', cue: '팔꿈치 고정', fix: '위팔은 가만히 두고 팔꿈치만 접었다 펴세요.', part: ['upper'], view: 'side', run: (c) => c.range(c.lim('by', 'upperUp'), 'all', c.lim('still', [27, 42])) },
  triDeep: { ghost: ['fore', 78], name: '굽히는 깊이', text: '덜 굽혔어요', cue: '더 굽히고', fix: '팔꿈치가 직각보다 조금 더 접힐 때까지 천천히 내려 주세요.', part: ['fore'], run: (c) => c.reach('elbow', 'rest', -1, c.lim('tri', [98, 116])) },
  raiseLow: { ghost: ['raise'], name: '올리는 높이', text: '덜 올렸어요', cue: '어깨 높이까지', fix: '팔이 바닥과 나란해지는 어깨 높이까지 올려 주세요.', part: ['upper', 'fore'], view: 'front', run: (c) => c.reach('armOut', 'work', 1, [66, 50]) },
  raiseHigh: { ghost: ['raise'], name: '올리는 높이', text: '너무 높이 올렸어요', cue: '어깨 높이까지만', fix: '어깨 높이에서 멈추세요. 더 올리면 승모근이 대신 힘을 써요.', part: ['upper', 'fore'], view: 'front', run: (c) => c.never('armOut', 'work', 1, [112, 128]) },
  raiseLowF: { ghost: ['raiseF'], name: '올리는 높이', text: '덜 올렸어요', cue: '어깨 높이까지', fix: '손이 어깨 높이에 올 때까지 올려 주세요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.reach('handF', 'work', 1, [70, 54]) },
  raiseHighF: { ghost: ['raiseF'], name: '올리는 높이', text: '너무 높이 올렸어요', cue: '어깨 높이까지만', fix: '눈높이를 넘기지 말고 어깨 높이에서 멈추세요.', part: ['upper', 'fore'], view: 'side', run: (c) => c.never('handF', 'work', 1, [122, 140]) },
  flyBend: { name: '팔 모양', text: '팔꿈치를 너무 굽혀요', cue: '팔을 조금 더 펴고', fix: '팔꿈치는 살짝만 굽힌 채로 고정하고, 큰 원을 그리듯 움직이세요.', part: ['upper', 'fore'], view: 'front', run: (c) => c.never('elbowMin', c.lim('bendAt', 'all'), -1, c.lim('fly', [116, 96])) },
  raiseUneven: { ghost: ['level'], name: '좌우 높이', text: '양쪽 높이가 달라요', cue: '양쪽 똑같이', fix: '거울을 보면서 두 팔을 같은 높이로 올려 주세요.', part: ['upper', 'fore'], view: 'front', run: (c) => c.never('armDiff', 'work', 1, [20, 33]) },
  legUp: { ghost: ['thighUp'], name: '올리는 높이', text: '다리를 덜 올렸어요', cue: '다리를 더 높이', fix: '허벅지가 바닥과 나란해질 때까지 올리세요. 힘들면 무릎을 굽혀도 좋아요.', part: ['thigh', 'shin'], view: 'side', run: (c) => c.reach('hipA', 'work', -1, [112, 130]) },
  calfKnee: { ghost: ['legLong'], name: '무릎', text: '무릎이 굽어요', cue: '무릎 펴고', fix: '무릎을 편 채로 발목만 움직여야 종아리가 일해요.', part: ['thigh', 'shin'], view: 'side', run: (c) => c.never('knee', 'all', -1, [156, 143]) },

  // ---------- 빠르기 (모든 운동) ----------
  fast: { name: '내리는 빠르기', text: '너무 빨리 내려요', cue: '천천히 내리고', fix: '내릴 때 2초쯤 버티면 같은 무게로도 근육이 더 자라요.', part: [], run: (c) => { const v = c.dropTime(); return Number.isNaN(v) ? null : { v, i: c.X.lift === 1 ? c.rep.b : c.rep.m, level: v < 0.28 ? 1 : 0 }; } },
};

// signal: [재는 값, 힘쓰는 끝이 큰 쪽(+1)/작은 쪽(-1)], range: 한 번으로 칠 최소 크기
// only: 이 방향에서만 찍는 운동. 누워 있으면 어깨너비로 방향을 알 수 없어서 정해 둠. say: 이 운동에서만 다르게 할 말
// flat: 팔이 옆모습 그대로 움직이는 운동 ('both' 는 두 팔이 늘 같이, 'one' 은 번갈아 할 수도 있음)
// turn: 큰 원판이 몸을 가리는 운동은 바로 옆이 아니라 머리 쪽으로 이만큼 돌아간 자리에서 찍음(도)
// lift: 드는 동작이 앞(1)인지 뒤(2)인지, stand: 서서 하는 운동(걸어 다니는 동안은 세지 않음)
// 집에서 하는 맨몸 운동: 무게와 기구 이야기를 뺀 말
const HOME = {
  trunkFwd: { fix: '가슴을 들고 엉덩이와 무릎을 같이 굽혀 보세요. 팔을 앞으로 뻗으면 균형 잡기가 쉬워요.' },
  heel: { fix: '발 전체로 바닥을 누르세요. 발목이 뻣뻣하면 뒤꿈치 밑에 접은 수건을 대도 좋아요.' },
  fast: { fix: '내릴 때 2초쯤 버티면 같은 횟수로도 근육이 더 자라요.' },
};
const squat = { view: 'side', signal: ['knee', -1], signalFront: ['hipH', -1], range: 32, rangeFront: 0.25, lift: 2, stand: true, checks: ['depth', 'depthF', 'trunkFwd', 'hipsFirst', 'heel', 'valgus', 'shift', 'standUp', 'fast'] };
const lunge = { view: 'side', signal: ['knee', -1], range: 28, lift: 2, frontLeg: true, checks: ['lunge', 'kneeFwd', 'trunkFwd', 'fast'], trunk: [30, 44] };
const curl = { view: 'side', flat: 'one', signal: ['elbow', -1], range: 40, lift: 1, stand: true, checks: ['drift', 'sway', 'curlTop', 'armOpen', 'fast'] };
const ohp = { view: 'side', signal: ['wr', 1], range: 0.42, lift: 1, checks: ['lockArm', 'pressLow', 'arch', 'uneven', 'fast'] };
const bench = { view: 'side', signal: ['wr', -1], range: 0.38, lift: 2, open: 'rest', checks: ['pressDeep', 'lockArm', 'uneven', 'fast'] };
const row = { view: 'side', signal: ['elbow', -1], range: 35, lift: 1, checks: ['swing', 'pullShort', 'armOpen', 'fast'] };
const pullup = { fixedHand: true, view: 'front', signal: ['chin', 1], range: 0.4, lift: 1, checks: ['chinTop', 'armOpen', 'bodySwing', 'fast'] };
const pushup = { ...bench, signal: ['wr', 1], range: 0.22, fixedHand: true, lock: [140, 124], checks: ['sag', 'pike', 'pressDeep', 'lockArm', 'fast'], say: HOME };
const fly = { view: 'front', signal: ['span', 1], range: 0.8, lift: 2, checks: ['flyBend', 'uneven', 'fast'] };
const SMALL = '움직임이 작아서 영상만으로는 맞고 틀림을 판단하기 어려워요.';

export const SPECS = {
  'back-squat': squat,
  'bw-squat': { ...squat, say: HOME },
  'goblet-squat': { ...squat, trunk: [40, 51] },
  'zercher-squat': { ...squat, trunk: [45, 56] },
  'db-thruster': { ...squat, trunk: [40, 51], checks: ['depth', 'depthF', 'trunkFwd', 'heel', 'valgus', 'lockArm'], open: 'after' },
  'leg-press': { view: 'side', signal: ['knee', -1], range: 30, lift: 2, checks: ['legBack', 'fast'] },
  'db-lunge': lunge,
  'bw-lunge': { ...lunge, say: HOME },
  'bulgarian-split-squat': { ...lunge, trunk: [36, 50], shin: [42, 54] },
  deadlift: { view: 'side', signal: ['trunk', -1], range: 24, lift: 1, stand: true, checks: ['round', 'barFar', 'pullOrder', 'lockHip', 'leanBack', 'hipsLow'] },
  'romanian-deadlift': { view: 'side', signal: ['trunk', 1], range: 26, lift: 2, stand: true, top: 'rest', checks: ['round', 'barFar', 'hinge', 'rdlKnee', 'lockHip', 'leanBack', 'fast'] },
  'barbell-row': { ...row, checks: ['round', 'upright', 'swing', 'pullShort', 'armOpen', 'fast'] },
  'one-arm-row': { ...row, signal: ['handOff', -1], range: 0.3, oneArm: true, upright: [42, 30], checks: ['upright', 'swing', 'pullShort', 'armOpen', 'fast'] },
  'seated-row': { ...row, swing: [36, 50], lean: [-18, -28], checks: ['pullLean', 'swing', 'pullShort', 'armOpen', 'fast'] },
  'face-pull': { view: 'side', signal: ['reachF', -1], range: 0.22, lift: 1, checks: ['faceLow', 'faceEnd', 'swing', 'fast'] },
  'rear-delt-fly': { ...fly, lift: 1 },
  'pull-up': pullup,
  'towel-pullup': { ...pullup, chin: [-0.45, -0.7] },
  'lat-pulldown': { view: 'side', signal: ['wr', -1], range: 0.42, lift: 1, swing: [17, 27], checks: ['pullBar', 'armOpen', 'pullLean', 'swing', 'fast'] },
  'straight-arm-pulldown': { view: 'side', signal: ['handF', -1], range: 45, lift: 1, checks: ['armStraight', 'swing', 'fast'] },
  'db-curl': curl,
  'barbell-curl': { ...curl, flat: 'both' },
  'hammer-curl': curl,
  'incline-curl': { ...curl, stand: false, drift: [44, 58], curl: [86, 97], checks: ['drift', 'curlTop', 'armOpen', 'fast'] }, // 등받이와 덤벨에 팔꿈치가 가려 덜 정확하게 재짐
  'triceps-extension': { view: 'side', flat: 'both', signal: ['elbow', 1], range: 35, lift: 1, checks: ['elbowStill', 'lockArm', 'triDeep', 'arch', 'fast'] },
  'skull-crusher': { view: 'side', flat: 'both', signal: ['elbow', 1], range: 35, lift: 1, checks: ['elbowStill', 'lockArm', 'triDeep', 'fast'] },
  'cable-pushdown': { view: 'side', flat: 'both', signal: ['elbow', 1], range: 30, lift: 1, by: 'armF', still: [24, 38], tri: [112, 128], checks: ['elbowStill', 'lockArm', 'triDeep', 'sway', 'fast'] },
  'db-shoulder-press': ohp,
  'barbell-ohp': ohp,
  'lateral-raise': { view: 'front', signal: ['armOut', 1], range: 28, lift: 1, checks: ['raiseLow', 'raiseHigh', 'raiseUneven', 'flyBend', 'fast'] },
  'front-plate-raise': { view: 'side', signal: ['handF', 1], range: 32, lift: 1, checks: ['raiseLowF', 'raiseHighF', 'sway', 'fast'] },
  'bench-press': { ...bench, turn: -35, checks: ['pressDeep', 'lockArm', 'hipsUp', 'uneven', 'fast'] },
  'db-bench': { ...bench, openStart: true },
  'close-grip-bench': { ...bench, turn: -35, checks: ['pressDeep', 'lockArm', 'hipsUp', 'fast'] },
  'incline-db-press': { ...bench, openStart: true },
  'push-up': pushup,
  'diamond-push-up': { ...pushup, range: 0.16 },
  'pike-push-up': { ...pushup, range: 0.11, deep: [120, 136], checks: ['pikeHip', 'pressDeep', 'lockArm', 'fast'], say: { ...HOME, pressDeep: { fix: '정수리가 두 손 사이 바닥 가까이 올 때까지 천천히 내려가세요.' } } },
  dips: { ...bench, signal: ['wr', 1], range: 0.22, fixedHand: true, checks: ['pressDeep', 'lockArm', 'bodySwing', 'fast'] },
  'db-fly': { view: 'side', signal: ['wr', -1], range: 0.3, lift: 2, openStart: true, checks: ['flyOpen', 'fast'] },
  'cable-crossover': { ...fly, signal: ['span', -1], lift: 1, bendAt: 'rest' },
  'hip-thrust': { view: 'side', turn: -35, signal: ['hipA', 1], range: 22, lift: 1, checks: ['thrustTop', 'thrustOver', 'shinTilt', 'fast'] },
  'glute-bridge': { view: 'side', signal: ['hipA', 1], range: 18, lift: 1, checks: ['thrustTop', 'thrustOver', 'shinTilt', 'fast'], say: HOME },
  'back-extension': { view: 'side', signal: ['hipA', 1], range: 28, lift: 1, checks: ['extLow', 'extOver', 'fast'] },
  'leg-extension': { view: 'side', signal: ['knee', 1], range: 30, lift: 1, checks: ['legOut', 'fast'] },
  'leg-curl': { view: 'side', signal: ['knee', -1], range: 30, lift: 1, knee: [92, 112], checks: ['legBack', 'fast'] },
  'calf-raise': { view: 'side', signal: ['heel', 1], range: 9, lift: 1, checks: ['calfKnee'] },
  'hanging-leg-raise': { view: 'side', signal: ['hipA', -1], range: 30, lift: 1, checks: ['legUp', 'bodySwing', 'fast'] },
  plank: { view: 'side', signal: ['line', 1], hold: true, checks: ['sag', 'pike'] },
  // 옆으로 버티는 동작이라 앞에서 찍어야 몸이 한 줄인지 보임
  'side-plank': { view: 'front', only: 'front', signal: ['lineM', 1], hold: true, checks: ['sideSag', 'sidePike'] },
  // 다리는 계속 움직이므로 상체와 손 자리만 봄
  'mountain-climber': { view: 'side', signal: ['trunk', 1], hold: true, legsMove: true, checks: ['climbHip', 'climbHand'] },
  shrug: { view: 'front', signal: ['shoulderH', 1], range: 0.04, lift: 1, stand: true, checks: ['armStraight'] },
  'db-snatch': { view: 'side', signal: ['wr', 1], range: 0.9, lift: 1, oneArm: true, checks: ['lockArm', 'leanBack'] },
  'farmers-carry': { none: '걸어가는 운동이라 한자리에서 찍은 영상으로는 판단하기 어려워요.' },
  'turkish-getup': { none: '눕고 일어서는 여러 동작이 이어져서 자동으로 판단하기 어려워요.' },
  sprawl: { none: '서고 엎드리는 동작이 빠르게 이어져서 자동으로 판단하기 어려워요.' },
  'hindu-push-up': { none: '온몸이 물결치듯 움직이는 운동이라 자동으로 판단하기 어려워요.' }, superman: { none: SMALL },
  'wrist-curl': { none: SMALL }, 'plate-halo': { none: SMALL }, 'plate-steering': { none: SMALL },
  'plate-pinch': { none: SMALL }, 'neck-flexion': { none: SMALL }, 'neck-extension': { none: SMALL },
};

// 운동에 맞는 말 (저장된 기록에는 어떤 잘못인지만 남기므로 여기서 다시 찾음)
export const wordsOf = (exId, id) => ({ ...CHECKS[id], ...SPECS[exId]?.say?.[id] });
