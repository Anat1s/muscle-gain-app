// 카메라 촬영 화면(화면 전체): 미리보기, 뼈대를 그릴 캔버스, 큰 안내 글씨
import { esc, I } from '../ui.js';
import { load, update } from '../store.js';
import { hush, say, unlockSound } from '../sound.js';
import { keepAwake } from '../timer.js';
import { Camera } from './camera.js';

const FLIP = '<svg viewBox="0 0 24 24"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const VOICE = '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z"/><path class="on" d="M15.500 8.500a5 5 0 0 1 0 7M18 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="off" d="M16 9.500l5 5M21 9.500l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export class Stage {
  // onAct(이름): 아래쪽 버튼(data-c)을 눌렀을 때, onClose: 닫을 때
  constructor({ title, bottom = '', onAct = () => {}, onClose = () => {}, flip = true }) {
    Object.assign(this, { onAct, onClose, open: true });
    const el = (this.el = document.createElement('div'));
    el.className = 'cam';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="cam-view"><video playsinline muted></video><canvas></canvas><i class="cam-flash"></i></div>
      <div class="cam-top"><button class="icon-btn" data-c="close" aria-label="닫기">${I.x}</button><b>${esc(title)}</b>
        <button class="icon-btn cam-voice" data-c="voice" aria-label="음성 안내">${VOICE}</button>${flip ? `<button class="icon-btn" data-c="flip" aria-label="앞뒤 카메라 바꾸기">${FLIP}</button>` : ''}</div>
      <div class="cam-msg" aria-live="polite"><b></b><small></small></div>
      <div class="cam-bottom">${bottom}</div>`;
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    this.video = el.querySelector('video');
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.cam = new Camera(this.video);
    this.voice = load().prefs.voice !== false;
    el.classList.toggle('mute', !this.voice);
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]')?.dataset.c;
      if (!c) return;
      unlockSound();
      if (c === 'close') this.close();
      else if (c === 'voice') this.toggleVoice();
      else if (c === 'flip') this.camera(null, true).catch((err) => this.fail('카메라를 바꾸지 못했어요', err.message));
      else this.onAct(c);
    });
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(el);
    // 폰의 뒤로 가기로 이 화면만 닫히게
    history.pushState({ cam: 1 }, '');
    this.pop = () => this.close(true);
    addEventListener('popstate', this.pop);
    unlockSound();
    keepAwake('cam', true);
  }

  async camera(opt, flip = false) {
    if (flip) { try { await this.cam.flip(); } catch { await this.cam.open('environment', { height: this.cam.height }); } } else await this.cam.open(load().prefs.camFacing || 'environment', opt);
    if (!this.open) { this.cam.close(); return; }
    if (flip) update((s) => { s.prefs.camFacing = this.cam.facing; }, { silent: true });
    this.video.classList.toggle('mirror', this.cam.mirror);
    this.resize();
  }

  // 영상은 잘리지 않게 전부 보여 주고(contain), 캔버스는 영상이 보이는 자리에 맞춤
  resize() {
    const box = this.el.querySelector('.cam-view');
    const [W, H] = [box.clientWidth, box.clientHeight];
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    const a = (this.video.videoWidth || 9) / (this.video.videoHeight || 16);
    const h = Math.min(H, W / a);
    this.map = { h: h * dpr, w: h * a * dpr, x: ((W - h * a) / 2) * dpr, y: ((H - h) / 2) * dpr };
    this.u = Math.max(1, (h * dpr) / 640);
    // 펼친 화면처럼 옆이 많이 남으면 안내 글씨를 옆으로 옮겨서 몸을 가리지 않게
    const bar = (W - h * a) / 2;
    this.el.classList.toggle('side', bar > W * 0.18);
    this.el.style.setProperty('--bar', `${bar}px`);
  }

  to = (p) => {
    const { h, w, x, y } = this.map;
    return [this.cam.mirror ? x + w - p.x * h : x + p.x * h, y + p.y * h];
  };

  clear() {
    const a = this.video.videoWidth / this.video.videoHeight;
    if (a && Math.abs(this.map.w / this.map.h - a) > 0.01) this.resize(); // 폰을 돌리거나 펼쳤을 때
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  msg(text, sub = '', tone = '') {
    if (this.failed) return;
    const box = this.el.querySelector('.cam-msg');
    const key = `${text}|${sub}|${tone}`;
    if (this.last === key) return;
    this.last = key;
    box.className = `cam-msg ${tone}`;
    box.children[0].textContent = text;
    box.children[1].textContent = sub;
  }

  // 시작하지 못했을 때: 뒤늦게 온 안내가 까닭을 덮지 않게 하고, 닫기만 남김
  fail(text, sub) {
    if (!this.open) return;
    this.msg(text, sub, 'bad');
    this.failed = true;
    this.bottom('<button class="btn ghost block" data-c="close">닫기</button>');
  }

  bottom(html) { this.el.querySelector('.cam-bottom').innerHTML = html; }
  flash() { const f = this.el.querySelector('.cam-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  say(text, opt) { if (this.voice) say(text, opt); }
  toggleVoice() {
    this.voice = !this.voice;
    this.el.classList.toggle('mute', !this.voice);
    if (!this.voice) hush();
    update((s) => { s.prefs.voice = this.voice; }, { silent: true });
  }

  // 돌려주는 약속이 끝난 뒤에 다른 화면으로 옮겨야 뒤로 가기 순서가 꼬이지 않음
  async close(fromBack = false) {
    if (!this.open) return;
    this.open = false;
    this.onClose();
    this.cam.close();
    this.watch.disconnect();
    keepAwake('cam', false);
    hush();
    this.el.remove();
    document.body.classList.remove('no-scroll');
    removeEventListener('popstate', this.pop);
    if (!fromBack) {
      await new Promise((resolve) => {
        const end = () => { removeEventListener('popstate', end); resolve(); };
        addEventListener('popstate', end);
        setTimeout(end, 400);
        history.back();
      });
    }
  }
}
