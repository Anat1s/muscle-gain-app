// 쉬는 시간 타이머: 어느 화면에 있어도 떠 있는 막대, 끝나면 진동·소리, 켜져 있는 동안 화면 안 꺼짐
import { load } from './store.js';
import { RestClock, clock } from './rest-clock.js';
import { esc } from './ui.js';

const KEY = 'gainlab.rest';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const rest = new RestClock(Date.now, read());
const listeners = new Set();
let bar = null;
let tickId = 0;
let doneUntil = 0; // 끝난 뒤 '쉬는 시간 끝' 을 잠깐 보여 줌
let doneLabel = '';
let hidden = false; // 운동 중 화면에서는 큰 시계를 따로 보여 주므로 막대를 숨김

export const restState = () => ({ left: rest.left(), total: rest.total, label: rest.left() == null ? doneLabel : rest.label, ended: doneUntil > Date.now() });
export const onRest = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export function hideRestBar(v) { hidden = v; draw(); }

function changed() {
  try { if (rest.left() == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* 저장 안 됨 */ }
  tick();
}
export function startRest(sec, label = '') {
  doneUntil = 0;
  rest.start(sec, label);
  unlockSound();
  changed();
  keepAwake('rest', true);
}
export function addRest(sec) { rest.add(sec); changed(); }
export function stopRest() { doneUntil = 0; rest.stop(); changed(); keepAwake('rest', false); }

function tick() {
  clearTimeout(tickId);
  const left = rest.left();
  if (left === 0) {
    const { label } = rest;
    doneLabel = label;
    rest.stop();
    doneUntil = Date.now() + 6000;
    changed();
    keepAwake('rest', false);
    alarm(label);
    return;
  }
  if (left != null) tickId = setTimeout(tick, Math.max(50, (rest.end - Date.now()) % 1000 || 1000));
  else if (doneUntil > Date.now()) tickId = setTimeout(tick, doneUntil - Date.now() + 20);
  draw();
  listeners.forEach((fn) => fn(restState()));
}

function draw() {
  const { left, total, label, ended } = restState();
  const show = !hidden && (left != null || ended);
  document.body.classList.toggle('has-rest', show);
  if (!show) { bar?.remove(); bar = null; return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'rest';
    bar.innerHTML = `<i class="rest-fill"></i><button data-r="-15" aria-label="15초 줄이기">−15</button>
      <button class="rest-mid" data-r="open"><b role="timer"></b><small></small></button>
      <button data-r="15" aria-label="15초 늘리기">+15</button><button class="rest-skip" data-r="skip">건너뛰기</button>`;
    bar.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r;
      if (!r) return;
      if (r === 'open') location.hash = '#/play';
      else if (r === 'skip') stopRest();
      else addRest(Number(r));
    });
    document.body.appendChild(bar);
  }
  bar.classList.toggle('ended', left == null);
  bar.querySelector('.rest-fill').style.width = `${left == null ? 100 : (left / total) * 100}%`;
  bar.querySelector('b').textContent = left == null ? '쉬는 시간 끝!' : clock(left);
  bar.querySelector('small').innerHTML = esc(label || (left == null ? '다음 세트를 시작하세요' : '쉬는 시간'));
}

// ---------- 알림 ----------
let audio = null;
// 소리는 화면을 누른 순간에 준비해 둬야 나중에 울릴 수 있음
function unlockSound() {
  if (load().prefs.restSound === false) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function beep() {
  if (!audio) return;
  [0, 0.22, 0.44].forEach((at, i) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    const t = audio.currentTime + at;
    o.frequency.value = i === 2 ? 1175 : 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 2 ? 0.4 : 0.16));
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.45);
  });
}
async function alarm(label) {
  const p = load().prefs;
  if (p.restSound !== false) beep();
  if (p.restVibrate !== false) navigator.vibrate?.([250, 120, 250, 120, 450]);
  // 다른 앱을 보고 있을 때 (설정에서 켠 경우만)
  if (document.hidden && p.restNotify && window.Notification?.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
    reg?.showNotification('쉬는 시간 끝!', { body: label || '다음 세트를 시작하세요', tag: 'rest', renotify: true, icon: './icons/icon-192.png', vibrate: [250, 120, 250] }).catch(() => {});
  }
}
export async function askNotify() {
  if (!window.Notification) return false;
  return (await Notification.requestPermission()) === 'granted';
}

// ---------- 화면 켜 두기 ----------
const awake = new Set();
let lock = null;
export async function keepAwake(who, on) {
  if (on) awake.add(who); else awake.delete(who);
  if (!awake.size) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock || document.hidden || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    if (!awake.size) keepAwake(who, false); // 기다리는 사이에 필요 없어짐
  } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (awake.size) keepAwake([...awake][0], true); // 다른 앱을 보고 오면 풀려 있음
  tick();
});

tick();
if (rest.left() != null) keepAwake('rest', true);
