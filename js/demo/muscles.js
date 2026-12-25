// 운동별 타겟 근육 (마네킹에 초록색으로 표시)
// MUSCLE_IDS 순서는 tools/sculpt/muscles.py 의 NAMES 와 같아야 함 (models/muscles.bin 의 번호)
export const MUSCLE_IDS = ['', 'traps', 'midback', 'lats', 'lowback', 'neckFront', 'neckBack', 'upperChest', 'chest', 'abs', 'obliques', 'serratus',
  'frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'brachialis', 'triceps', 'forearmFlex', 'forearmExt',
  'glutes', 'gluteMed', 'quads', 'hams', 'adductors', 'calves', 'shins'];

export const MUSCLE_KO = {
  traps: '승모근', midback: '등 가운데', lats: '광배근', lowback: '척추기립근', neckFront: '목 앞쪽', neckBack: '목 뒤쪽',
  upperChest: '윗가슴', chest: '가슴', abs: '복근', obliques: '옆구리', serratus: '전거근',
  frontDelt: '앞어깨', sideDelt: '옆어깨', rearDelt: '뒤어깨', biceps: '이두', brachialis: '팔 바깥쪽(상완근)', triceps: '삼두',
  forearmFlex: '전완 안쪽', forearmExt: '전완 바깥쪽',
  glutes: '엉덩이', gluteMed: '엉덩이 옆', quads: '앞허벅지', hams: '뒷허벅지', adductors: '안쪽 허벅지', calves: '종아리', shins: '정강이',
};

// 시연 id: [주로 쓰는 근육(진한 초록), 돕는 근육(연한 초록)]
const T = {
  // 하체
  'back-squat': ['quads glutes', 'hams adductors lowback'],
  deadlift: ['glutes hams lowback', 'quads traps lats forearmFlex'],
  'romanian-deadlift': ['hams glutes', 'lowback forearmFlex'],
  'leg-press': ['quads', 'glutes adductors'],
  'db-lunge': ['quads glutes', 'hams adductors gluteMed'],
  'bulgarian-split-squat': ['quads glutes', 'hams adductors gluteMed'],
  'goblet-squat': ['quads glutes', 'adductors abs'],
  'leg-extension': ['quads', ''],
  'leg-curl': ['hams', 'calves'],
  'hip-thrust': ['glutes', 'hams'],
  'calf-raise': ['calves', ''],
  'zercher-squat': ['quads glutes', 'abs lowback biceps traps'],
  // 가슴
  'bench-press': ['chest upperChest', 'frontDelt triceps'],
  'incline-db-press': ['upperChest', 'chest frontDelt triceps'],
  'db-bench': ['chest upperChest', 'frontDelt triceps'],
  'db-fly': ['chest upperChest', 'frontDelt'],
  'cable-crossover': ['chest', 'upperChest frontDelt'],
  'push-up': ['chest upperChest', 'triceps frontDelt serratus abs'],
  dips: ['chest triceps', 'frontDelt'],
  // 등
  'barbell-row': ['lats midback', 'traps rearDelt biceps lowback'],
  'pull-up': ['lats', 'midback biceps forearmFlex'],
  'lat-pulldown': ['lats', 'midback biceps'],
  'one-arm-row': ['lats midback', 'rearDelt biceps'],
  'seated-row': ['midback lats', 'traps rearDelt biceps'],
  'straight-arm-pulldown': ['lats', 'triceps'],
  'back-extension': ['lowback glutes', 'hams'],
  'towel-pullup': ['lats forearmFlex forearmExt', 'midback biceps brachialis'],
  // 어깨
  'barbell-ohp': ['frontDelt sideDelt', 'triceps upperChest traps'],
  'db-shoulder-press': ['frontDelt sideDelt', 'triceps traps'],
  'lateral-raise': ['sideDelt', 'traps'],
  'rear-delt-fly': ['rearDelt', 'midback traps'],
  'front-plate-raise': ['frontDelt', 'upperChest sideDelt'],
  'face-pull': ['rearDelt', 'midback traps'],
  shrug: ['traps', 'neckBack forearmFlex'],
  'plate-halo': ['frontDelt sideDelt rearDelt', 'traps abs triceps'],
  'plate-steering': ['frontDelt sideDelt', 'forearmFlex forearmExt'],
  // 팔
  'db-curl': ['biceps', 'brachialis forearmFlex'],
  'barbell-curl': ['biceps', 'brachialis forearmFlex'],
  'hammer-curl': ['brachialis', 'biceps'],
  'incline-curl': ['biceps', 'brachialis'],
  'triceps-extension': ['triceps', ''],
  'close-grip-bench': ['triceps', 'chest frontDelt'],
  'skull-crusher': ['triceps', ''],
  'cable-pushdown': ['triceps', ''],
  'wrist-curl': ['forearmFlex', ''],
  // 코어·목·악력·전신
  'hanging-leg-raise': ['abs', 'obliques forearmFlex'],
  plank: ['abs', 'obliques serratus glutes'],
  'plate-pinch': ['forearmFlex forearmExt', 'traps'],
  'neck-flexion': ['neckFront', ''],
  'neck-extension': ['neckBack', 'traps'],
  'farmers-carry': ['forearmFlex forearmExt traps', 'abs obliques'],
  'db-snatch': ['glutes hams sideDelt frontDelt', 'quads traps lowback'],
  'turkish-getup': ['frontDelt sideDelt abs obliques', 'glutes quads triceps'],
  'db-thruster': ['quads glutes frontDelt sideDelt', 'triceps abs'],
  // 맨몸
  'bw-squat': ['quads glutes', 'hams adductors'],
  'bw-lunge': ['quads glutes', 'hams adductors gluteMed'],
  'glute-bridge': ['glutes', 'hams lowback'],
  superman: ['lowback glutes', 'midback rearDelt hams'],
  'pike-push-up': ['frontDelt sideDelt', 'triceps upperChest traps'],
  'diamond-push-up': ['triceps', 'chest frontDelt'],
  'hindu-push-up': ['chest frontDelt triceps', 'upperChest abs lowback'],
  'side-plank': ['obliques', 'gluteMed abs'],
  'mountain-climber': ['abs', 'obliques quads frontDelt'],
  sprawl: ['quads abs', 'glutes chest frontDelt triceps'],
};
export const TARGETS = Object.fromEntries(Object.entries(T).map(([id, [main, sub]]) => {
  const list = (s) => (s ? s.split(' ') : []);
  return [id, { main: list(main), sub: list(sub) }];
}));
