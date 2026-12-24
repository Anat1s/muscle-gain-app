// 영상·사진에서 몸의 관절 위치를 찾는 엔진 (MediaPipe Pose Landmarker)
// - 전부 폰 안에서만 계산하고, 영상과 사진은 밖으로 보내지 않음
// - 파일 약 13MB는 처음 쓸 때 한 번만 받아 폰에 저장(sw.js 의 gainlab-pose-1)
import { J } from './joints.js';

const DIR = new URL('../../vendor/mediapipe/', import.meta.url);
const MODEL = new URL('../../models/pose_full.task', import.meta.url);
const WASM_GZ = new URL('vision_wasm_internal.wasm.gz', DIR);
const CHECK = new URL('../../models/pose_check.webp', import.meta.url);
export const DOWNLOAD_MB = 13;

async function download(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`분석 파일을 받지 못했어요 (${res.status})`);
  const parts = [];
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(value.length);
  }
  return new Blob(parts);
}

// 압축 풀기. 서버가 이미 풀어서 보내는 경우도 있어서, 압축 파일 표시(1f 8b)가 있을 때만 풂
async function unzip(blob) {
  const [a, b] = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (a !== 0x1f || b !== 0x8b) return blob.arrayBuffer();
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

let ready = null;
let pose = null;
export const poseLoaded = () => !!pose;
// 이미 받아 둔 적이 있는지 (받는 데 걸리는 안내를 보여 줄지 정할 때 씀)
export async function poseCached() {
  try { return !!(await caches.match(MODEL.href)); } catch { return false; }
}

export function loadPose(onProgress = () => {}) {
  ready ||= start(onProgress).catch((e) => { ready = null; throw e; });
  return ready;
}

async function start(onProgress) {
  let got = 0;
  const total = 13.22e6;
  const step = (n) => { got += n; onProgress(Math.min(0.97, got / total)); };
  let files;
  try {
    files = await Promise.all([import(new URL('vision_bundle.mjs', DIR).href), download(WASM_GZ, step), download(MODEL, step)]);
  } catch (e) {
    throw new Error(navigator.onLine === false ? '인터넷에 연결한 뒤 다시 눌러 주세요. 분석 파일은 처음 한 번만 받아요.' : `분석 파일을 받지 못했어요. 잠시 뒤 다시 해 주세요. (${e.message})`);
  }
  const [{ PoseLandmarker }, gz, model] = files;
  const wasm = await unzip(gz);
  const fileset = {
    wasmLoaderPath: new URL('vision_wasm_internal.js', DIR).href,
    wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
  };
  const buffer = new Uint8Array(await model.arrayBuffer());
  const make = async (delegate) => new Pose(await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetBuffer: buffer.slice(), delegate },
    runningMode: 'IMAGE', numPoses: 1, outputSegmentationMasks: false,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  }), delegate);
  // 그래픽 칩으로 계산하면 빠르지만 일부 폰에서는 엉뚱한 값이 나와서, 답을 아는 그림으로 먼저 확인하고 틀리면 CPU로
  let p = null;
  try {
    p = await make('GPU');
    if (!(await selfCheck(p))) { p.close(); p = null; }
  } catch (e) {
    console.warn('GPU 자세 인식 불가', e);
    p = null;
  }
  if (!p) {
    try { p = await make('CPU'); p.image(document.createElement('canvas')); } catch (e) {
      console.warn('CPU 자세 인식 불가', e);
      throw new Error('이 폰에서는 영상 분석을 쓸 수 없어요. 크롬을 최신으로 올린 뒤 다시 해 보세요.');
    }
  }
  onProgress(1);
  pose = p;
  return p;
}

// models/pose_check.webp (정면으로 선 마네킹)의 어깨·골반·무릎·발목 높이와 가운데가 맞는지
const EXPECT = { shoulder: 0.229, hip: 0.499, knee: 0.708, ankle: 0.894 };
async function selfCheck(p) {
  const img = new Image();
  img.src = CHECK.href;
  await img.decode();
  const r = p.image(img);
  if (!r) return false;
  return Object.entries(EXPECT).every(([k, y]) => ['L', 'R'].every((s) => Math.abs(r.lm[J[k + s]].y - y) < 0.045 && Math.abs(r.lm[J[k + s]].x / r.aspect - 0.5) < 0.32));
}

const sizeOf = (src) => [src.videoWidth || src.naturalWidth || src.width, src.videoHeight || src.naturalHeight || src.height];

class Pose {
  constructor(landmarker, delegate) {
    this.lm = landmarker;
    this.delegate = delegate;
    this.mode = 'IMAGE';
    this.last = 0;
  }

  // 'VIDEO' 는 앞 장면을 이어서 따라가므로 빠르고 덜 떨림. masks: 몸 윤곽(그래픽 칩에서만 됨)
  async setMode(mode, { masks = false } = {}) {
    const want = masks && this.delegate === 'GPU';
    await this.lm.setOptions({ runningMode: mode, outputSegmentationMasks: want });
    this.mode = mode;
    this.masks = want;
  }

  // 결과: { t, aspect, lm: [{x, y, z, v}], world: [{x, y, z}], mask }
  // x·y·z 는 화면 높이를 1로 잡은 값 (가로도 같은 비율이라 각도를 바로 잴 수 있음)
  wrap(r, src, t) {
    const one = r.landmarks[0];
    let mask = null;
    const m = r.segmentationMasks?.[0];
    if (m && one) mask = { w: m.width, h: m.height, data: m.getAsFloat32Array().slice() };
    r.segmentationMasks?.forEach((x) => x.close());
    if (!one) return null;
    const [w, h] = sizeOf(src);
    const a = w / h;
    const world = r.worldLandmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z }));
    return { t, aspect: a, lm: one.map((p) => ({ x: p.x * a, y: p.y, z: p.z * a, v: p.visibility ?? 1 })), world, mask };
  }

  image(src) {
    return this.wrap(this.lm.detect(src), src, 0);
  }

  // t: 영상 안의 시각(초)
  video(src, t) {
    this.last = Math.max(this.last + 1, Math.round(performance.now()));
    return this.wrap(this.lm.detectForVideo(src, this.last), src, t);
  }

  close() { this.lm.close(); }
}
