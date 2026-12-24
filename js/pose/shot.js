// 분석 준비와 사진 다듬기: 엔진 불러오기(진행 표시), 몸에 맞춰 자르기
import { cropBox, cropFrame } from './posture.js';
import { loadPose, poseLoaded, poseCached, DOWNLOAD_MB } from './engine.js';

// tell(글, 작은 글): 받는 동안 화면에 보여 줄 말
export async function readyPose(tell = () => {}) {
  const first = !poseLoaded() && !(await poseCached());
  if (!poseLoaded()) tell(first ? '분석 파일 받는 중' : '분석 준비 중', first ? `처음 한 번만 받아요 (${DOWNLOAD_MB}MB)` : '');
  return loadPose((v) => { if (first) tell(`분석 파일 받는 중 ${Math.round(v * 100)}%`, `처음 한 번만 받아요 (${DOWNLOAD_MB}MB)`); });
}

const H = 1280;
// 머리와 발끝이 늘 같은 자리에 오게 3:5 로 자름. 화면 밖은 어두운 색으로 채움
export function cropTo(src, frame) {
  const b = cropBox(frame);
  return { canvas: cut(src, b), frame: cropFrame(frame, b), box: b };
}
// 사람을 못 찾은 사진은 가운데를 3:5 로
export function cropCenter(src) {
  const a = src.width / src.height;
  const h = Math.min(1, a / 0.6);
  return cut(src, { x: (a - h * 0.6) / 2, y: (1 - h) / 2, w: h * 0.6, h });
}
function cut(src, b) {
  const c = document.createElement('canvas');
  c.height = Math.min(H, Math.round(b.h * src.height));
  c.width = Math.round(c.height * 0.6);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15161a';
  ctx.fillRect(0, 0, c.width, c.height);
  const k = src.height;
  ctx.imageSmoothingQuality = 'high';
  // 원본 밖으로 나간 만큼은 그리지 않음
  const [x0, y0] = [Math.max(0, b.x * k), Math.max(0, b.y * k)];
  const [x1, y1] = [Math.min(src.width, (b.x + b.w) * k), Math.min(src.height, (b.y + b.h) * k)];
  const s = c.height / (b.h * k);
  if (x1 > x0 && y1 > y0) ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, (x0 - b.x * k) * s, (y0 - b.y * k) * s, (x1 - x0) * s, (y1 - y0) * s);
  return c;
}
