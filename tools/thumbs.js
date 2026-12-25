// 운동 목록 그림: 운동마다 보는 각도와 장면 (없으면 기본값: 왼쪽 앞 40도, 힘을 다 쓴 순간). thumbs.html 참고
const UP = { part: 'upper' };
export const SHOTS = {
  'db-shoulder-press': { ...UP, u: 0.75 }, 'barbell-ohp': { ...UP, u: 0.75 }, 'plate-halo': UP, 'plate-steering': { ...UP, yaw: 30 }, 'db-curl': UP, 'lateral-raise': UP,
  'front-plate-raise': { ...UP, yaw: 60 }, 'face-pull': { ...UP, yaw: -35 }, shrug: UP, 'barbell-curl': { ...UP, u: 0.7 }, 'hammer-curl': { ...UP, yaw: 50, u: 0.7 },
  'cable-pushdown': { ...UP, yaw: 60 }, 'straight-arm-pulldown': { ...UP, yaw: 60, u: 0.6 }, 'cable-crossover': { ...UP, yaw: 15 }, 'triceps-extension': { ...UP, yaw: 75, u: 0.2 }, 'plate-pinch': { yaw: 40, pad: 0.1 },
  'pull-up': { ...UP, yaw: 25, pad: 0.35 }, 'towel-pullup': { ...UP, yaw: 25, pad: 0.35 }, 'lat-pulldown': { yaw: 50, pad: 0.1 },
  'calf-raise': { part: 'lower', yaw: 60 },
  'push-up': { yaw: 62, u: 0.6, pad: 0.06 }, plank: { yaw: 62, pad: 0.06 }, 'db-lunge': { yaw: 62 }, 'bulgarian-split-squat': { yaw: 62 }, 'hip-thrust': { yaw: 48, up: 0.42 }, 'leg-curl': { yaw: 112 }, 'seated-row': { yaw: 60 },
  'bench-press': { yaw: 62, up: 0.4, u: 0 }, 'close-grip-bench': { yaw: 62, up: 0.4, u: 0 }, 'db-bench': { yaw: 62, up: 0.4, u: 0 }, 'db-fly': { yaw: 48, up: 0.6 }, 'skull-crusher': { yaw: 78, up: 0.3, u: 0 },
  'one-arm-row': { yaw: -52 }, 'barbell-row': { yaw: 55 }, 'leg-press': { yaw: 100 }, 'leg-extension': { yaw: 60 }, 'romanian-deadlift': { yaw: 55 }, deadlift: { yaw: 50, u: 0.35 },
  'bw-squat': { yaw: 55 }, 'bw-lunge': { yaw: 62 }, 'glute-bridge': { yaw: 62, up: 0.25 }, superman: { yaw: 40, up: 0.35, pad: 0.12 }, 'pike-push-up': { yaw: 60, u: 0.4, pad: 0.4 }, 'diamond-push-up': { yaw: 28, u: 0.1, up: 0.45, pad: 0.3 },
  'hindu-push-up': { yaw: 62, at: 0.5 }, 'side-plank': { yaw: 70 }, 'mountain-climber': { yaw: 62, pad: 0.06 }, sprawl: { yaw: 62, at: 0.45 },
  'neck-flexion': { ...UP, yaw: 80, pad: 0.35 }, 'neck-extension': { ...UP, yaw: 70, pad: 0.35 }, 'farmers-carry': { yaw: 35 },
};
