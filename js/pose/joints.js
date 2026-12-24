// 관절 번호와 뼈대 연결 (L/R 은 찍힌 사람 기준 왼쪽/오른쪽)
export const J = {
  nose: 0, eyeL: 2, eyeR: 5, earL: 7, earR: 8, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  indexL: 19, indexR: 20, hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28, heelL: 29, heelR: 30, toeL: 31, toeR: 32,
};
export const BONES = [
  ['shoulderL', 'shoulderR'], ['hipL', 'hipR'],
  ...['L', 'R'].flatMap((s) => [['shoulder', 'elbow'], ['elbow', 'wrist'], ['shoulder', 'hip'], ['hip', 'knee'], ['knee', 'ankle'], ['ankle', 'heel'], ['heel', 'toe']].map(([a, b]) => [a + s, b + s])),
];
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2, v: Math.min(a.v ?? 1, b.v ?? 1) });
export const DEG = 180 / Math.PI;
// 세 점이 이루는 각 (가운데 b, 0~180도)
export function angle(a, b, c) {
  const [ax, ay, cx, cy] = [a.x - b.x, a.y - b.y, c.x - b.x, c.y - b.y];
  const n = Math.hypot(ax, ay) * Math.hypot(cx, cy);
  return n ? Math.acos(Math.min(1, Math.max(-1, (ax * cx + ay * cy) / n))) * DEG : 180;
}
export const get = (f, name) => f.lm[J[name]];
export const midOf = (f, name) => mid(get(f, `${name}L`), get(f, `${name}R`));
