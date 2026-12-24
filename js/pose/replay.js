// 운동 영상 다시 보기: 영상 위에 뼈대·틀린 곳·바른 자리를 겹쳐 그리고, 횟수별로 되돌려 봄
import { frameAt, wrongAt, ghostOf, drawBody, drawGhost } from './form-view.js';
import { J } from './joints.js';

const pick = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.round((s.length - 1) * q)]; };

// 몸이 크게 보이게 잘라서 보여 줄 자리 {x, y, w, h} (화면 높이 = 1)
export function viewBox(res) {
  const { frames, reps } = res;
  const aspect = frames[0]?.aspect || 0.5625;
  const list = reps.length ? frames.filter((f) => f.t >= reps[0].t0 - 0.5 && f.t <= reps.at(-1).t1 + 0.5) : frames;
  const xs = [];
  const ys = [];
  for (const f of list) f.lm.forEach((p, i) => { if (i !== 0 && i < 11 && i !== J.earL && i !== J.earR) return; if (p.v > 0.45) { xs.push(p.x); ys.push(p.y); } });
  if (xs.length < 40) return { x: 0, y: 0, w: aspect, h: 1 };
  let [x0, x1, y0, y1] = [pick(xs, 0.004), pick(xs, 0.996), pick(ys, 0.004), pick(ys, 0.996)];
  const size = Math.max(x1 - x0, y1 - y0);
  [x0, x1, y0, y1] = [x0 - size * 0.12, x1 + size * 0.12, y0 - size * 0.13, y1 + size * 0.07];
  let h = Math.max(0.3, y1 - y0);
  let w = Math.max(0.3, x1 - x0);
  if (w / h < 0.66) w = h * 0.66;
  if (w / h > 1.5) h = w / 1.5;
  h = Math.min(1, h);
  w = Math.min(aspect, w);
  const x = Math.max(0, Math.min(aspect - w, (x0 + x1 - w) / 2));
  const y = Math.max(0, Math.min(1 - h, (y0 + y1 - h) / 2));
  return { x, y, w, h };
}

// 영상이 없을 때(녹화를 못 하는 브라우저) 대신 쓰는 시계
class Clock {
  constructor(duration) { Object.assign(this, { duration, at: 0, paused: true, playbackRate: 1, last: 0 }); }
  get currentTime() { if (!this.paused) { const n = performance.now(); this.at = Math.min(this.duration, this.at + ((n - this.last) / 1000) * this.playbackRate); this.last = n; if (this.at >= this.duration) this.paused = true; } return this.at; }
  set currentTime(t) { this.at = t; this.last = performance.now(); }
  get ended() { return this.at >= this.duration; }
  async play() { this.last = performance.now(); this.paused = false; }
  pause() { this.currentTime; this.paused = true; }
}

export class Replay {
  // el: .fv 상자(canvas 와 .fv-n 이 들어 있음), video: 이미 연 영상(없으면 뼈대만), cap: 지금 장면을 글로 알려 주는 줄, onTick({ t, playing, rep })
  constructor(el, res, { video = null, cap = null, onTick = () => {} } = {}) {
    Object.assign(this, { el, res, cap, onTick, focus: null, range: null, still: null, dirty: true, on: true });
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.box = viewBox(res);
    const last = res.reps.at(-1);
    const end = res.frames.at(-1)?.t || 0;
    this.full = res.reps.length ? [Math.max(0, res.reps[0].t0 - 1), Math.min(end, last.t1 + 1)] : [0, end];
    this.quit = new AbortController();
    if (video) {
      const { box } = this;
      const a = res.frames[0]?.aspect || 1;
      Object.assign(video.style, { width: `${(a / box.w) * 100}%`, height: `${100 / box.h}%`, left: `${(-box.x / box.w) * 100}%`, top: `${(-box.y / box.h) * 100}%` });
      el.prepend(video);
      this.v = video;
      for (const e of ['seeked', 'loadeddata', 'play', 'pause']) video.addEventListener(e, () => { this.dirty = true; }, { signal: this.quit.signal });
      if ('requestVideoFrameCallback' in video) {
        const run = (_, m) => { if (!this.on) return; this.shown = m.mediaTime; this.dirty = true; video.requestVideoFrameCallback(run); };
        video.requestVideoFrameCallback(run);
      }
    } else {
      el.classList.add('no-video');
      this.v = new Clock(end);
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = this.el.clientWidth * dpr;
    this.canvas.height = this.el.clientHeight * dpr;
    this.u = Math.max(1, this.canvas.height / 560);
    this.dirty = true;
  }

  to = (p) => [((p.x - this.box.x) / this.box.w) * this.canvas.width, ((p.y - this.box.y) / this.box.h) * this.canvas.height];

  get playing() { return !this.v.paused; }
  get time() {
    // 멈춰 있을 때 고른 장면은 그 시각 그대로 (영상 장면과 아주 조금 어긋나도 점선이 몸에 맞게)
    if (this.still !== null && !this.playing) return this.still;
    const now = this.v.currentTime;
    return this.shown !== undefined && Math.abs(this.shown - now) < 0.25 ? this.shown : now;
  }

  async play() {
    this.focus = null;
    this.still = null;
    const [a, b] = this.range || this.full;
    const t = this.v.currentTime;
    if (t < a - 0.05 || t >= b - 0.05 || this.v.ended) this.v.currentTime = a;
    this.dirty = true;
    try { await this.v.play(); } catch { /* 바로 다시 멈춤 */ }
  }
  pause() { this.v.pause(); this.dirty = true; }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  rate(r) { this.v.playbackRate = r; }
  seek(t) { this.focus = null; this.still = null; this.v.currentTime = t; this.dirty = true; }

  // 한 번만 되풀이해서 보기 (null: 전체)
  only(n) {
    const r = n === null ? null : this.res.reps[n];
    this.range = r ? [Math.max(0, r.t0 - 0.25), Math.min(this.full[1], r.t1 + 0.35)] : null;
    this.v.currentTime = (this.range || this.full)[0];
    return this.play();
  }

  // 가장 틀린 장면에서 멈추고 바른 자리를 겹쳐 보여 줌
  show(issue) {
    this.pause();
    this.range = null;
    this.focus = { issue, ghost: ghostOf(this.res, issue) };
    this.still = issue.worst.t;
    this.v.currentTime = issue.worst.t;
    this.dirty = true;
  }
  // 재지 못한 것을 눈으로 볼 때: 그 장면에 엉덩이~어깨를 잇는 곧은 선만
  look(t, line) {
    this.pause();
    this.range = null;
    this.focus = { line };
    this.still = t;
    this.v.currentTime = t;
    this.dirty = true;
  }

  loop() {
    if (!this.on) return;
    this.raf = requestAnimationFrame(this.loop);
    const [a, b] = this.range || this.full;
    if (this.playing) {
      const t = this.v.currentTime;
      if (t >= b) { if (this.range) this.v.currentTime = a; else this.pause(); }
      this.dirty = true;
    }
    if (!this.dirty || !this.canvas.width) return;
    this.dirty = false;
    this.draw(this.time);
  }

  draw(t) {
    const { ctx, res, u, focus } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const f = frameAt(res.frames, t);
    let { rep, found } = res.reps.length ? wrongAt(res, t) : { rep: null, found: [] };
    if (focus?.issue) { rep = focus.issue.worst.rep; found = res.reps[rep].found.filter((x) => x.id === focus.issue.id); }
    if (focus?.line) found = [];
    if (f) {
      drawBody(ctx, f, this.to, { u, found, issues: res.issues, X: res.X, alpha: this.v instanceof Clock ? 1 : 0.92, calm: !res.X || !res.reps.length });
      if (focus) drawGhost(ctx, focus.ghost || focus.line, this.to, u);
    }
    // 틀린 점은 몸을 가리지 않게 영상 아래 줄에. 스쳐 가는 잘못도 읽을 수 있게 0.8초 동안 남겨 둠
    if (found[0]) this.note = { ...found[0], t };
    const n = this.note;
    const issue = focus?.issue || (n && t >= n.t - 0.05 && t - n.t < 0.8 ? res.issues.find((x) => x.id === n.id) : null);
    this.caption(issue, focus?.issue ? issue.level : issue ? n.level : 0, !!focus?.ghost, rep !== null && !res.reps[rep].level);
    // 지금 몇 번째인지: 쉬는 동안에는 마지막으로 한 횟수
    const done = rep ?? res.reps.filter((r) => r.t1 < t).length - 1;
    const level = done < 0 ? 0 : res.reps[done].level;
    const key = `${done}|${level}`;
    if (key !== this.key) {
      this.key = key;
      const n = this.el.querySelector('.fv-n');
      if (n) { n.textContent = done < 0 || res.unit === '초' ? '' : String(done + 1); n.className = `fv-n lv${level}`; }
    }
    this.onTick({ t, playing: this.playing, rep: rep ?? null, done });
  }

  caption(issue, level, ghost, good) {
    const key = `${issue?.id}|${level}|${ghost}|${good}`;
    if (!this.cap || key === this.capKey) return;
    this.capKey = key;
    this.cap.className = `fv-cap ${issue ? `lv${level}` : good ? 'lv0' : ''}`;
    this.cap.children[0].textContent = issue ? issue.text : good ? '좋아요' : '';
    this.cap.children[1].textContent = issue ? (ghost ? `초록 점선이 바른 자리 · ${issue.cue}` : issue.cue) : '';
  }

  dispose() {
    this.on = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.quit.abort();
    this.v.pause();
    this.v.playbackRate = 1;
  }
}
