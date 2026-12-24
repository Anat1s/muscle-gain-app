// 카메라 열기·녹화, 영상 파일에서 장면 뽑기
const WHY = {
  NotAllowedError: '카메라를 쓸 수 없게 막혀 있어요. 폰 설정 → 앱 → 이 앱(또는 크롬) → 권한 → 카메라를 허용해 주세요.',
  NotFoundError: '카메라를 찾지 못했어요.',
  NotReadableError: '다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 해 주세요.',
};
export const hasCamera = () => !!navigator.mediaDevices?.getUserMedia;

export class Camera {
  constructor(video) { this.video = video; this.facing = 'environment'; }

  async open(facing = this.facing, { height = 720 } = {}) {
    this.close();
    this.height = height;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: (height * 16) / 9 }, height: { ideal: height }, frameRate: { ideal: 30 } } });
    } catch (e) {
      throw new Error(WHY[e.name] || `카메라를 열지 못했어요 (${e.name || e.message})`);
    }
    this.facing = facing;
    // 앞 카메라 화면은 거울처럼 보여 주지만, 계산과 녹화는 뒤집지 않은 원래 화면으로 함
    this.mirror = (this.stream.getVideoTracks()[0].getSettings?.().facingMode || facing) === 'user';
    this.video.srcObject = this.stream;
    this.video.muted = true;
    await this.video.play();
  }

  flip() { return this.open(this.facing === 'user' ? 'environment' : 'user', { height: this.height }); }

  record() {
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));
    if (!type) throw new Error('이 브라우저에서는 녹화를 할 수 없어요. 폰 카메라로 찍은 뒤 영상을 골라 주세요.');
    const parts = [];
    this.rec = new MediaRecorder(this.stream, { mimeType: type, videoBitsPerSecond: 5e6 });
    this.rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    this.done = new Promise((resolve) => { this.rec.onstop = () => resolve(new Blob(parts, { type: type.split(';')[0] })); });
    this.rec.start(1000);
  }

  async stopRecord() {
    if (!this.rec) return null;
    if (this.rec.state !== 'inactive') this.rec.stop();
    const blob = await this.done;
    this.rec = null;
    return blob;
  }

  close() {
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

const once = (el, name, ms = 4000) => new Promise((resolve, reject) => {
  const end = (fn, v) => { clearTimeout(id); el.removeEventListener(name, ok); el.removeEventListener('error', bad); fn(v); };
  const ok = () => end(resolve, true);
  const bad = () => end(reject, new Error('이 영상은 열 수 없어요. 다른 영상을 골라 주세요.'));
  const id = setTimeout(() => end(resolve, false), ms);
  el.addEventListener(name, ok);
  el.addEventListener('error', bad);
});

// 파일을 열어 길이까지 알아냄 (방금 녹화한 영상은 길이가 적혀 있지 않아서 끝까지 한 번 가 봐야 함)
export async function openVideo(video, blob) {
  video.srcObject = null;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = URL.createObjectURL(blob);
  if (video.readyState < 2) await once(video, 'loadeddata', 15000);
  if (!video.videoWidth) throw new Error('이 영상은 열 수 없어요. 다른 영상을 골라 주세요.');
  if (!Number.isFinite(video.duration)) {
    video.currentTime = 1e7;
    for (let i = 0; i < 40 && !Number.isFinite(video.duration); i++) await once(video, 'durationchange', 150);
    await seek(video, 0);
  }
  return video.duration;
}
export async function seek(video, t) {
  const to = Math.max(0, Math.min(t, (Number.isFinite(video.duration) ? video.duration : 1e7) - 0.02));
  if (Math.abs(video.currentTime - to) < 0.001 && !video.seeking) return;
  const p = once(video, 'seeked');
  video.currentTime = to;
  await p;
}

// 카메라 화면이 바뀔 때마다 fn 실행. 돌려주는 함수를 부르면 멈춤
export function eachFrame(video, fn) {
  let on = true;
  let id = 0;
  const viaVideo = 'requestVideoFrameCallback' in video;
  const next = () => { if (on) id = viaVideo ? video.requestVideoFrameCallback(run) : requestAnimationFrame(run); };
  const run = () => { if (!on) return; fn(performance.now() / 1000); next(); };
  next();
  return () => { on = false; if (viaVideo) video.cancelVideoFrameCallback(id); else cancelAnimationFrame(id); };
}

// 영상 파일을 소리 없이 틀면서 1초에 fps 장쯤 onFrame(영상 속 시각) 실행.
// 계산이 느린 폰에서는 천천히 틀어서 장면이 빠지지 않게 하고, 재생이 안 되면 한 장씩 옮겨 가며 뽑음
export async function sampleVideo(video, { fps = 12, onFrame, onProgress = () => {}, signal = {} }) {
  const total = video.duration;
  const gap = 1 / fps;
  let last = -1;
  let rate = 1;
  const take = (t) => { last = t; onFrame(t); onProgress(Math.min(1, t / total)); };
  await seek(video, 0);
  if ('requestVideoFrameCallback' in video) {
    let beat = performance.now();
    let recent = [];
    let id = 0;
    const run = (now, meta) => {
      id = video.requestVideoFrameCallback(run);
      beat = performance.now();
      const t = meta.mediaTime;
      if (t < last + gap * 0.85) return;
      if (last >= 0) recent.push(t - last);
      take(t);
      if (recent.length >= 6) {
        const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
        recent = [];
        const want = mean > gap * 1.35 ? rate * Math.max(0.5, (gap * 1.15) / mean) : mean < gap * 1.1 ? rate * 1.3 : rate;
        const r = Math.max(0.2, Math.min(2.5, want));
        if (Math.abs(r - rate) > 0.05) { rate = r; video.playbackRate = r; }
      }
    };
    id = video.requestVideoFrameCallback(run);
    try {
      await video.play();
      while (!video.ended && !signal.aborted) {
        await new Promise((r) => { setTimeout(r, 60); });
        if (document.hidden) { beat = performance.now(); if (!video.paused) video.pause(); continue; }
        if (video.paused && !video.ended) await video.play();
        if (performance.now() - beat > 3000) break; // 화면이 더 나오지 않음 → 한 장씩
      }
    } catch { /* 자동 재생이 막힘 → 한 장씩 */ }
    video.cancelVideoFrameCallback(id);
    video.pause();
    video.playbackRate = 1;
    if (video.ended || signal.aborted) return;
  }
  for (let t = last < 0 ? 0 : last + gap; t < total - 0.02 && !signal.aborted; t += gap) {
    await seek(video, t);
    take(t);
    await new Promise((r) => { setTimeout(r); });
  }
}

// 지금 장면을 그림으로 (긴 쪽 max 픽셀까지)
export function grab(src, max = 1920) {
  const w = src.videoWidth || src.naturalWidth || src.width;
  const h = src.videoHeight || src.naturalHeight || src.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
export const toBlob = (canvas, quality = 0.86) => new Promise((resolve) => { canvas.toBlob((b) => resolve(b), 'image/webp', quality); });

export function pickFiles(accept, multiple = false) {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.multiple = multiple;
    i.onchange = () => resolve([...i.files]);
    i.oncancel = () => resolve([]);
    i.click();
  });
}
