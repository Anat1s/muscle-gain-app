// 여러 화면에서 같이 쓰는 표시용 도구
import { parseDate } from './store.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt1 = (n) => (Math.round(n * 10) / 10).toString();
export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export const fmtDate = (key) => {
  const d = parseDate(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};
export const shortDate = (key) => {
  const d = parseDate(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

// ---------- 아이콘 ----------
export const I = {
  home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/></svg>',
  lib: '<svg viewBox="0 0 24 24"><path d="M3 10h2V7h2v10H5v-3H3zM17 7h2v3h2v4h-2v3h-2zM8 11h8v2H8z"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M7 2v9a2 2 0 0 1-2 2v9h2v-9a2 2 0 0 1-2-2V2M7 2v6M10 2v6a3 3 0 0 1-3 3M17 2c-2 0-3 3-3 6s1 5 3 5v9h2V2z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10h3v10zM10.5 20V4h3v16zM17 20v-7h3v7z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.6 4.6-1.9-.3a7 7 0 0 1-.6 1.5l1.1 1.6-1.8 1.8-1.6-1.1a7 7 0 0 1-1.5.6l-.3 1.9h-2.5l-.3-1.9a7 7 0 0 1-1.5-.6l-1.6 1.1-1.8-1.8 1.1-1.6a7 7 0 0 1-.6-1.5l-1.9-.3v-2.5l1.9-.3a7 7 0 0 1 .6-1.5L5.4 7.4l1.8-1.8 1.6 1.1a7 7 0 0 1 1.5-.6l.3-1.9h2.5l.3 1.9a7 7 0 0 1 1.5.6l1.6-1.1 1.8 1.8-1.1 1.6a7 7 0 0 1 .6 1.5l1.9.3z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M4 7h4l1.5-2.5h5L16 7h4v12H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  map: '<svg viewBox="0 0 24 24"><circle cx="12" cy="4.2" r="2.4"/><path d="M8.2 7.6h7.6c1.3 0 2.3.9 2.6 2.2l1 5.2-1.9.4-1.2-4.2v3.2L15.4 22h-2.3L12 15.8 10.9 22H8.600l-.9-7.600v-3.200L6.5 15.400l-1.9-.4 1-5.200c.3-1.3 1.3-2.2 2.6-2.200z"/></svg>',
  grow: '<svg viewBox="0 0 24 24"><path d="M4 18l5.5-6 3.5 3.500L20 7M14.5 7H20v5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  photo: '<svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M5 17l5-5 3.5 3.5 2-2L19.5 17"  fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="15.5" cy="9" r="1.6"/></svg>',
  scan: '<svg viewBox="0 0 24 24"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="8.3" r="1.9"/><path d="M12 10.800v4M8.7 12h6.600M12 14.800l-2 3.400M12 14.800l2 3.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  form: '<svg viewBox="0 0 24 24"><path d="M7 20l2.5-6.500L6 9.5 12.5 6l4 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16.5" cy="4.5" r="2"/><path d="M14 17l2.5 2.500L21 15" fill="none" stroke="#4fd18b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-4.5 4V16H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 10.500h.01M12 10.500h.01M16 10.500h.01" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="M12 2 3 7v10l9 5 9-5V7zm0 2.3L18.7 8 12 11.7 5.3 8zM5 9.7l6 3.3v6.6l-6-3.3zm8 9.9V13l6-3.3v6.6z"/></svg>',
};

// ---------- 공용 UI ----------
export function header(title, { back = null, right = '' } = {}) {
  return `<header class="top">
    ${back ? `<a class="icon-btn" href="${back}" aria-label="뒤로">${I.back}</a>` : '<span class="brand">GAIN<b>LAB</b></span>'}
    <h1>${esc(title)}</h1>
    <div class="top-right">${right}</div>
  </header>`;
}
// '쌀밥 (1공기 (210g))' 처럼 괄호가 겹치면 '쌀밥 1공기 (210g)' 로 보여 줌
export const foodName = (name) => String(name ?? '').replace(/ \(([^()]*\([^()]*\)[^()]*)\)$/, ' $1');

// 운동 그림: 3D 시연에서 뽑은 한 장면 (tools/thumbs.html 로 만듦)
export const exPic = (id, lazy = false) => `<img class="ex-pic" src="./img/ex/${esc(id)}.webp" alt="" width="52" height="52"${lazy ? ' loading="lazy"' : ''}>`;

export function progress(label, value, target, unit) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  return `<div class="prog">
    <div class="prog-row"><span>${label}</span><span><b>${Math.round(value)}</b> / ${target ? Math.round(target) : '-'} ${unit}</span></div>
    <div class="prog-bar"><i style="width:${pct}%"></i></div>
  </div>`;
}
export function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2200);
}
export function confirmBox(msg) {
  return new Promise((resolve) => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<div class="modal-card"><p>${esc(msg)}</p><div class="row end"><button class="btn ghost" data-v="0">취소</button><button class="btn red" data-v="1">확인</button></div></div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b && e.target !== d) return;
      d.remove();
      resolve(b?.dataset.v === '1');
    });
    document.body.appendChild(d);
  });
}
// 오래 걸리는 일을 하는 동안. set(글, 작은 글, 0~1), close()
export function busy(text, { onCancel = null } = {}) {
  const d = document.createElement('div');
  d.className = 'modal busy';
  d.innerHTML = `<div class="modal-card center"><i class="spin"></i><b></b><small class="muted"></small><div class="prog-bar"><i></i></div>${onCancel ? '<button class="btn ghost small">그만두기</button>' : ''}</div>`;
  const set = (t, sub = '', p = null) => {
    d.querySelector('b').textContent = t;
    d.querySelector('small').textContent = sub;
    d.querySelector('.prog-bar').hidden = p === null;
    if (p !== null) d.querySelector('.prog-bar i').style.width = `${Math.round(p * 100)}%`;
  };
  set(text);
  d.querySelector('button')?.addEventListener('click', onCancel);
  document.body.appendChild(d);
  return { set, close: () => d.remove() };
}
// 여러 가지를 묻는 작은 창. html 안의 data-v 버튼을 누르면 { v, 이름이 있는 칸의 값들 }, 바깥을 누르면 null
export function askBox(html, onOpen) {
  return new Promise((resolve) => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<form class="modal-card">${html}</form>`;
    const end = (v) => { d.remove(); resolve(v); };
    d.addEventListener('submit', (e) => e.preventDefault());
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b) e.preventDefault();
      if (b) end(b.dataset.v === '' ? null : { v: b.dataset.v, ...Object.fromEntries(new FormData(d.firstChild)) });
      else if (e.target === d) end(null);
    });
    document.body.appendChild(d);
    onOpen?.(d.firstChild, end);
  });
}
export const restText = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}분${sec % 60 ? ` ${sec % 60}초` : ''}` : `${sec}초`);
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { return false; }
}
