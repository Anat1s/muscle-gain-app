// GAIN LAB — 체중 증량 운동·식단·분석 앱
import {
  load, update, subscribe, uid, today, addDays, parseDate, exportJSON, importJSON, resetAll,
  requestPersist, isStorageOk,
} from './store.js';
import { EXERCISES, EX_BY_ID, MUSCLES } from './data/exercises.js';
import { PRESET_FOODS } from './data/foods.js';
import {
  ACTIVITY, targets, dayTotals, analyze, weightSeries, recentIntake, weeklyVolume, muscleSets,
  exerciseHistory, currentWeight, profileReady, e1rm,
} from './analysis.js';
import { lineChart, barChart } from './charts.js';
import { DEMOS } from './demo/demos.js';

const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt1 = (n) => (Math.round(n * 10) / 10).toString();
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const fmtDate = (key) => {
  const d = parseDate(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};
const shortDate = (key) => {
  const d = parseDate(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

// ---------- 아이콘 ----------
const I = {
  home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/></svg>',
  lib: '<svg viewBox="0 0 24 24"><path d="M3 10h2V7h2v10H5v-3H3zM17 7h2v3h2v4h-2v3h-2zM8 11h8v2H8z"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M7 2v9a2 2 0 0 1-2 2v9h2v-9a2 2 0 0 1-2-2V2M7 2v6M10 2v6a3 3 0 0 1-3 3M17 2c-2 0-3 3-3 6s1 5 3 5v9h2V2z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10h3v10zM10.5 20V4h3v16zM17 20v-7h3v7z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.6 4.6-1.9-.3a7 7 0 0 1-.6 1.5l1.1 1.6-1.8 1.8-1.6-1.1a7 7 0 0 1-1.5.6l-.3 1.9h-2.5l-.3-1.9a7 7 0 0 1-1.5-.6l-1.6 1.1-1.8-1.8 1.1-1.6a7 7 0 0 1-.6-1.5l-1.9-.3v-2.5l1.9-.3a7 7 0 0 1 .6-1.5L5.4 7.4l1.8-1.8 1.6 1.1a7 7 0 0 1 1.5-.6l.3-1.9h2.5l.3 1.9a7 7 0 0 1 1.5.6l1.6-1.1 1.8 1.8-1.1 1.6a7 7 0 0 1 .6 1.5l1.9.3z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="M12 2 3 7v10l9 5 9-5V7zm0 2.3L18.7 8 12 11.7 5.3 8zM5 9.7l6 3.3v6.6l-6-3.3zm8 9.9V13l6-3.3v6.6z"/></svg>',
};

// ---------- 공용 UI ----------
function header(title, { back = null, right = '' } = {}) {
  return `<header class="top">
    ${back ? `<a class="icon-btn" href="${back}" aria-label="뒤로">${I.back}</a>` : '<span class="brand">GAIN<b>LAB</b></span>'}
    <h1>${esc(title)}</h1>
    <div class="top-right">${right}</div>
  </header>`;
}
function progress(label, value, target, unit) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  return `<div class="prog">
    <div class="prog-row"><span>${label}</span><span><b>${Math.round(value)}</b> / ${target ? Math.round(target) : '-'} ${unit}</span></div>
    <div class="prog-bar"><i style="width:${pct}%"></i></div>
  </div>`;
}
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2200);
}
function confirmBox(msg) {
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
function youtubeId(url) {
  if (!url) return null;
  const m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
function routineForDay(state, key) {
  const dow = parseDate(key).getDay();
  return state.routines.find((r) => r.days.includes(dow)) || null;
}
function workoutOn(state, key) {
  return state.workouts.find((w) => w.date === key) || null;
}
function lastSets(state, exId, beforeDate) {
  const wo = state.workouts
    .filter((w) => w.date < beforeDate && w.entries.some((e) => e.exId === exId && e.sets.some((s) => s.done)))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!wo) return null;
  return wo.entries.find((e) => e.exId === exId).sets.filter((s) => s.done);
}
function setsText(sets, unit) {
  return sets.map((s) => (unit === 'sec' ? `${s.w ? s.w + 'kg×' : ''}${s.r}초` : `${s.w || 0}×${s.r}`)).join(', ');
}
function newEntry(exId, n = 3) {
  return { exId, sets: Array.from({ length: n }, () => ({ w: '', r: '', done: false })) };
}

// ---------- 화면들 ----------
const views = {};

// 홈
views.home = () => {
  const s = load();
  const d = today();
  const tg = targets(s);
  const tot = dayTotals(s, d);
  const r = routineForDay(s, d);
  const wo = workoutOn(s, d);
  const w = currentWeight(s);
  const done = wo ? wo.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0) : 0;
  const all = wo ? wo.entries.reduce((n, e) => n + e.sets.length, 0) : 0;
  const demos = EXERCISES.filter((e) => e.demo);
  const an = analyze(s);
  return `${header(fmtDate(d), { right: `<a class="icon-btn" href="#/settings" aria-label="설정">${I.gear}</a>` })}
  <main class="page">
    ${!profileReady(s.profile) ? `<a class="card cta" href="#/settings"><b>시작하기</b><span>나이·키·체중을 입력하면 증량 목표를 계산해요 →</span></a>` : ''}
    <section class="card">
      <div class="card-h"><h2>오늘 식단</h2><a href="#/diet" class="link">기록 →</a></div>
      ${progress('칼로리', tot.kcal, tg?.kcal, 'kcal')}
      ${progress('단백질', tot.p, tg?.protein, 'g')}
    </section>
    <section class="card">
      <div class="card-h"><h2>오늘 운동</h2><a href="#/routines" class="link">루틴 관리</a></div>
      ${wo ? `<p class="muted">${esc(wo.name)} · ${done}/${all}세트 완료</p><a class="btn red block" href="#/workout">이어서 기록하기</a>`
    : r ? `<p class="big">${esc(r.name)}</p><p class="muted">${r.items.map((i) => esc(EX_BY_ID[i.exId]?.name)).join(' · ')}</p>
          <button class="btn red block" data-act="start-routine" data-id="${r.id}">운동 시작</button>`
      : `<p class="muted">오늘은 쉬는 날이에요. 회복도 증량의 일부예요.</p><a class="btn ghost block" href="#/workout">그래도 운동 기록하기</a>`}
    </section>
    <section class="card">
      <div class="card-h"><h2>체중</h2><a href="#/stats" class="link">분석 →</a></div>
      <div class="row">
        <div class="stat"><b>${w ? fmt1(w) : '-'}</b><span>kg 현재</span></div>
        <div class="stat"><b>${s.profile.goalWeightKg ? fmt1(s.profile.goalWeightKg) : '-'}</b><span>kg 목표</span></div>
        <form class="inline-form" data-form="weight">
          <input name="kg" type="number" step="0.1" inputmode="decimal" placeholder="오늘 체중" required>
          <button class="btn red">기록</button>
        </form>
      </div>
      ${an.level !== 'setup' ? `<p class="hint lv-${an.level}"><b>${esc(an.title)}</b> ${esc(an.text)}</p>` : ''}
    </section>
    <section>
      <div class="card-h pad"><h2>3D 동작 시연</h2><a href="#/library" class="link">전체 운동 →</a></div>
      <div class="hscroll">
        ${demos.map((e) => `<a class="demo-chip" href="#/ex/${e.id}"><span class="ic">${I.cube}</span><b>${esc(e.name)}</b><small>${e.cat === 'grapple' ? '그래플러' : '헬스'}</small></a>`).join('')}
      </div>
    </section>
  </main>`;
};

// 운동 라이브러리
let libFilter = { cat: 'all', muscle: 'all', q: '' };
views.library = () => {
  const s = load();
  const list = EXERCISES.filter((e) => (libFilter.cat === 'all' || e.cat === libFilter.cat)
    && (libFilter.muscle === 'all' || e.muscles.includes(libFilter.muscle))
    && (!libFilter.q || (e.name + e.en).toLowerCase().includes(libFilter.q.toLowerCase())));
  const chip = (k, v, label) => `<button class="chip ${libFilter[k] === v ? 'on' : ''}" data-act="filter" data-k="${k}" data-v="${v}">${label}</button>`;
  return `${header('운동')}
  <main class="page">
    <input class="search" data-bind="lib-q" placeholder="운동 검색" value="${esc(libFilter.q)}">
    <div class="chips">${chip('cat', 'all', '전체')}${chip('cat', 'gym', '헬스')}${chip('cat', 'grapple', '레슬링·주짓수')}</div>
    <div class="chips scroll">${chip('muscle', 'all', '모든 부위')}${Object.entries(MUSCLES).map(([k, v]) => chip('muscle', k, v)).join('')}</div>
    <div class="list">
      ${list.map((e) => `<a class="item" href="#/ex/${e.id}">
        <div><b>${esc(e.name)}</b><small>${esc(e.equip)} · ${e.muscles.map((m) => MUSCLES[m]).join(', ')}</small></div>
        <div class="badges">${e.demo ? '<span class="badge red">3D</span>' : ''}${s.videos[e.id] ? '<span class="badge">영상</span>' : ''}</div>
      </a>`).join('') || '<p class="muted center">조건에 맞는 운동이 없어요</p>'}
    </div>
  </main>`;
};

// 운동 상세 (3D 시연 + 유튜브 + 기록)
let player = null;
function disposePlayer() {
  if (player) { player.dispose(); player = null; }
}
views.ex = (id) => {
  const e = EX_BY_ID[id];
  if (!e) return `${header('운동', { back: '#/library' })}<main class="page"><p>운동을 찾을 수 없어요.</p></main>`;
  return `${header(e.name, { back: '#/library' })}
  <main class="page">
    ${e.demo ? `<div class="demo-wrap"><div id="demo" class="demo-box"></div><button class="demo-toggle" data-act="demo-toggle" aria-label="재생/정지">Ⅱ</button></div>` : ''}
    <div id="ex-body">${exBody(e)}</div>
  </main>`;
};
function exBody(e) {
  const s = load();
  const url = s.videos[e.id] || '';
  const vid = youtubeId(url);
  const hist = exerciseHistory(s, e.id);
  const q = encodeURIComponent(`${e.name} ${e.en} 자세`);
  const unit = e.unit || 'reps';
  return `
    <section class="card">
      <p class="en">${esc(e.en)}</p>
      <div class="chips">${e.muscles.map((m, i) => `<span class="chip static ${i === 0 ? 'on' : ''}">${MUSCLES[m]}</span>`).join('')}<span class="chip static">${esc(e.equip)}</span></div>
      <ol class="cues">${e.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
      <button class="btn red block" data-act="add-to-today" data-id="${e.id}">오늘 운동에 추가</button>
    </section>
    <section class="card">
      <div class="card-h"><h2>영상</h2>${vid ? '<button class="link" data-act="video-clear">링크 삭제</button>' : ''}</div>
      ${vid ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1" title="운동 영상" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
    : `<p class="muted">유튜브에서 마음에 드는 시연 영상을 찾아 링크를 붙여넣으면 여기서 바로 볼 수 있어요. 직접 찍은 영상도 유튜브 '일부 공개'로 올리면 돼요.</p>`}
      <form class="inline-form" data-form="video">
        <input name="url" type="url" placeholder="유튜브 링크 붙여넣기" value="${esc(url)}">
        <button class="btn">${vid ? '변경' : '저장'}</button>
      </form>
      <a class="btn ghost block" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">유튜브에서 검색 ↗</a>
    </section>
    <section class="card">
      <h2>내 기록</h2>
      ${hist.length ? `<table class="tbl"><tr><th>날짜</th><th>세트</th>${unit === 'reps' ? '<th>추정 1RM</th>' : ''}</tr>
        ${hist.map((h) => `<tr><td>${shortDate(h.date)}</td><td>${esc(setsText(h.sets, unit))}</td>${unit === 'reps' ? `<td>${h.e1rm ? fmt1(h.e1rm) + 'kg' : '-'}</td>` : ''}</tr>`).join('')}</table>`
    : '<p class="muted">아직 기록이 없어요.</p>'}
    </section>`;
}

// 오늘 운동 기록
let woDate = null;
views.workout = () => {
  const s = load();
  const d = woDate || today();
  const wo = workoutOn(s, d);
  const r = routineForDay(s, d);
  const nav = `<div class="datenav"><button class="icon-btn" data-act="wo-day" data-n="-1">${I.back}</button><b>${fmtDate(d)}</b><button class="icon-btn flip" data-act="wo-day" data-n="1" ${d >= today() ? 'disabled' : ''}>${I.back}</button></div>`;
  if (!wo) {
    return `${header('운동 기록')}
    <main class="page">${nav}
      <section class="card">
        <h2>루틴으로 시작</h2>
        <div class="list">${s.routines.map((x) => `<button class="item" data-act="start-routine" data-id="${x.id}">
          <div><b>${esc(x.name)}</b><small>${x.days.map((n) => DOW[n]).join('·') || '요일 미지정'} · ${x.items.length}개 운동</small></div>${r?.id === x.id ? '<span class="badge red">오늘</span>' : ''}</button>`).join('')}</div>
        <button class="btn ghost block" data-act="start-empty">빈 운동으로 시작</button>
      </section>
    </main>`;
  }
  const doneSets = wo.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
  return `${header('운동 기록', { right: `<button class="link danger" data-act="wo-delete">삭제</button>` })}
  <main class="page">${nav}
    <p class="muted center">${esc(wo.name)} · ${doneSets}세트 완료</p>
    ${wo.entries.map((e, ei) => {
    const ex = EX_BY_ID[e.exId];
    const unit = ex?.unit || 'reps';
    const prev = lastSets(s, e.exId, wo.date);
    const target = wo.routineId ? s.routines.find((x) => x.id === wo.routineId)?.items.find((i) => i.exId === e.exId) : null;
    return `<section class="card wo-ex">
        <div class="card-h"><a href="#/ex/${e.exId}"><h2>${esc(ex?.name || e.exId)} ${ex?.demo ? '<span class="badge red">3D</span>' : ''}</h2></a>
          <button class="icon-btn small" data-act="ex-remove" data-ei="${ei}" aria-label="운동 삭제">${I.x}</button></div>
        ${target ? `<p class="muted">목표 ${target.sets}세트 × ${esc(target.reps)}</p>` : ''}
        ${prev ? `<p class="muted">지난번: ${esc(setsText(prev, unit))}</p>` : ''}
        <div class="sets">
          <div class="set-h"><span>세트</span><span>kg</span><span>${unit === 'sec' ? '초' : '회'}</span><span>완료</span></div>
          ${e.sets.map((st, si) => `<div class="set ${st.done ? 'done' : ''}">
            <span class="n">${si + 1}</span>
            <input type="number" inputmode="decimal" step="0.5" data-bind="set" data-ei="${ei}" data-si="${si}" data-f="w" value="${esc(st.w)}" placeholder="${esc(prev?.[si]?.w ?? prev?.[prev.length - 1]?.w ?? '')}">
            <input type="number" inputmode="numeric" data-bind="set" data-ei="${ei}" data-si="${si}" data-f="r" value="${esc(st.r)}" placeholder="${esc(prev?.[si]?.r ?? '')}">
            <button class="check" data-act="set-done" data-ei="${ei}" data-si="${si}" aria-label="세트 완료">✓</button>
          </div>`).join('')}
        </div>
        <div class="row">
          <button class="btn ghost small" data-act="set-add" data-ei="${ei}">+ 세트</button>
          ${e.sets.length > 1 ? `<button class="btn ghost small" data-act="set-remove" data-ei="${ei}">- 세트</button>` : ''}
        </div>
      </section>`;
  }).join('')}
    <section class="card">
      <h2>운동 추가</h2>
      <select data-bind="ex-add"><option value="">운동 선택…</option>
        ${['gym', 'grapple'].map((c) => `<optgroup label="${c === 'gym' ? '헬스' : '레슬링·주짓수'}">${EXERCISES.filter((x) => x.cat === c).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}
      </select>
    </section>
    <p class="hint">입력하면 자동 저장돼요. 빈 칸으로 완료를 누르면 지난번 기록(회색 숫자)이 채워져요.</p>
  </main>`;
};

// 루틴 목록 / 편집
views.routines = () => {
  const s = load();
  return `${header('루틴', { back: '#/home' })}
  <main class="page">
    <div class="list">${s.routines.map((r) => `<a class="item" href="#/routine/${r.id}">
      <div><b>${esc(r.name)}</b><small>${r.days.map((n) => DOW[n]).join('·') || '요일 미지정'} · ${r.items.map((i) => esc(EX_BY_ID[i.exId]?.name)).join(', ')}</small></div></a>`).join('')}</div>
    <button class="btn red block" data-act="routine-new">+ 새 루틴</button>
    <p class="hint">요일을 정해두면 홈 화면에 그날의 루틴이 떠요. 기본 루틴은 헬스 기본 운동과 레슬링·주짓수식 보강 운동을 섞어서 넣어 뒀어요.</p>
  </main>`;
};
views.routine = (id) => {
  const s = load();
  const r = s.routines.find((x) => x.id === id);
  if (!r) return `${header('루틴', { back: '#/routines' })}<main class="page"><p>루틴이 없어요.</p></main>`;
  return `${header('루틴 편집', { back: '#/routines', right: '<button class="link danger" data-act="routine-delete">삭제</button>' })}
  <main class="page">
    <section class="card">
      <label class="field"><span>이름</span><input data-bind="routine-name" value="${esc(r.name)}"></label>
      <div class="field"><span>요일</span><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map((n) => `<button class="chip ${r.days.includes(n) ? 'on' : ''}" data-act="routine-day" data-n="${n}">${DOW[n]}</button>`).join('')}</div></div>
    </section>
    <section class="card">
      <h2>운동</h2>
      ${r.items.map((it, i) => `<div class="r-item">
        <div class="r-name"><b>${esc(EX_BY_ID[it.exId]?.name)}</b></div>
        <input type="number" inputmode="numeric" min="1" data-bind="ritem" data-i="${i}" data-f="sets" value="${it.sets}" aria-label="세트">
        <span>×</span>
        <input data-bind="ritem" data-i="${i}" data-f="reps" value="${esc(it.reps)}" aria-label="횟수">
        <div class="r-btns">
          <button class="icon-btn small" data-act="ritem-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon-btn small" data-act="ritem-remove" data-i="${i}">${I.x}</button>
        </div>
      </div>`).join('')}
      <select data-bind="ritem-add"><option value="">+ 운동 추가…</option>
        ${['gym', 'grapple'].map((c) => `<optgroup label="${c === 'gym' ? '헬스' : '레슬링·주짓수'}">${EXERCISES.filter((x) => x.cat === c).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}
      </select>
    </section>
  </main>`;
};

// 식단
let dietDate = null;
let dietTab = 'preset';
views.diet = () => {
  const s = load();
  const d = dietDate || today();
  const tg = targets(s);
  const tot = dayTotals(s, d);
  const meals = s.meals.filter((m) => m.date === d);
  const foods = [...s.foods.map((f) => ({ ...f, mine: true })), ...PRESET_FOODS];
  return `${header('식단')}
  <main class="page">
    <div class="datenav"><button class="icon-btn" data-act="diet-day" data-n="-1">${I.back}</button><b>${fmtDate(d)}</b><button class="icon-btn flip" data-act="diet-day" data-n="1" ${d >= today() ? 'disabled' : ''}>${I.back}</button></div>
    <section class="card">
      ${progress('칼로리', tot.kcal, tg?.kcal, 'kcal')}
      ${progress('단백질', tot.p, tg?.protein, 'g')}
      ${tg ? `<p class="muted small">탄수화물 ${Math.round(tot.c)}/${tg.carbs}g · 지방 ${Math.round(tot.f)}/${tg.fat}g</p>` : '<p class="muted small"><a href="#/settings">설정</a>에서 프로필을 입력하면 목표가 계산돼요.</p>'}
      ${tg && d === today() && tot.kcal < tg.kcal ? `<p class="hint">남은 칼로리 <b>${Math.round(tg.kcal - tot.kcal)}kcal</b> · 단백질 <b>${Math.max(0, Math.round(tg.protein - tot.p))}g</b></p>` : ''}
    </section>
    <section class="card">
      <h2>먹은 것</h2>
      ${meals.length ? `<div class="list">${meals.map((m) => `<div class="item">
        <div><b>${esc(m.name)}</b><small>${m.qty !== 1 ? `×${m.qty} · ` : ''}${Math.round(m.kcal)}kcal · 단백질 ${fmt1(m.p)}g</small></div>
        <button class="icon-btn small" data-act="meal-remove" data-id="${m.id}">${I.x}</button></div>`).join('')}</div>` : '<p class="muted">아직 기록이 없어요.</p>'}
    </section>
    <section class="card">
      <div class="tabs">
        <button class="${dietTab === 'preset' ? 'on' : ''}" data-act="diet-tab" data-v="preset">음식 선택</button>
        <button class="${dietTab === 'quick' ? 'on' : ''}" data-act="diet-tab" data-v="quick">직접 입력</button>
        <button class="${dietTab === 'mine' ? 'on' : ''}" data-act="diet-tab" data-v="mine">내 음식 등록</button>
      </div>
      ${dietTab === 'preset' ? `<form data-form="meal-preset" class="stack">
        <select name="food" required>${foods.map((f) => `<option value="${f.id}">${f.mine ? '★ ' : ''}${esc(f.name)} · ${esc(f.unit)} · ${f.kcal}kcal</option>`).join('')}</select>
        <div class="row"><label class="field grow"><span>수량</span><input name="qty" type="number" step="0.5" min="0.5" value="1" inputmode="decimal"></label><button class="btn red">추가</button></div>
      </form>` : ''}
      ${dietTab === 'quick' ? `<form data-form="meal-quick" class="stack">
        <input name="name" placeholder="음식 이름 (예: 제육덮밥)" required>
        <div class="row"><input name="kcal" type="number" inputmode="numeric" placeholder="kcal" required><input name="p" type="number" step="0.1" inputmode="decimal" placeholder="단백질 g"></div>
        <div class="row"><input name="c" type="number" step="0.1" inputmode="decimal" placeholder="탄수 g"><input name="f" type="number" step="0.1" inputmode="decimal" placeholder="지방 g"></div>
        <button class="btn red block">추가</button>
      </form>` : ''}
      ${dietTab === 'mine' ? `<form data-form="food-new" class="stack">
        <input name="name" placeholder="이름 (예: 우리집 닭가슴살)" required>
        <input name="unit" placeholder="1회 분량 (예: 1팩 100g)" required>
        <div class="row"><input name="kcal" type="number" inputmode="numeric" placeholder="kcal" required><input name="p" type="number" step="0.1" inputmode="decimal" placeholder="단백질 g" required></div>
        <div class="row"><input name="c" type="number" step="0.1" inputmode="decimal" placeholder="탄수 g"><input name="f" type="number" step="0.1" inputmode="decimal" placeholder="지방 g"></div>
        <button class="btn red block">등록</button>
      </form>
      ${s.foods.length ? `<div class="list">${s.foods.map((f) => `<div class="item"><div><b>★ ${esc(f.name)}</b><small>${esc(f.unit)} · ${f.kcal}kcal · 단백질 ${f.p}g</small></div><button class="icon-btn small" data-act="food-remove" data-id="${f.id}">${I.x}</button></div>`).join('')}</div>` : ''}` : ''}
      <p class="hint">기본 음식 값은 대략값이에요. 포장지 영양성분표가 있으면 '내 음식'으로 등록하는 게 더 정확해요.</p>
    </section>
  </main>`;
};

// 분석
views.stats = () => {
  const s = load();
  const an = analyze(s);
  const tg = targets(s);
  const ws = weightSeries(s, 60);
  const start = addDays(today(), -59);
  const xOf = (date) => (parseDate(date) - parseDate(start)) / (59 * 86400000);
  const intake = recentIntake(s, 14);
  const vol = weeklyVolume(s, 8);
  const ms = muscleSets(s);
  const wLabels = [0, 20, 40, 59].map((i) => ({ x: i / 59, text: shortDate(addDays(start, i)) }));
  return `${header('분석')}
  <main class="page">
    <section class="card verdict lv-${an.level}">
      <h2>${esc(an.title)}</h2>
      <p>${esc(an.text)}</p>
      ${an.delta && tg ? `<button class="btn red block" data-act="apply-delta" data-d="${an.delta}">목표를 ${tg.kcal + an.delta}kcal로 바꾸기</button>` : ''}
      ${an.level === 'setup' ? '<a class="btn red block" href="#/settings">프로필 입력</a>' : ''}
    </section>
    <section class="card">
      <div class="card-h"><h2>체중 (60일)</h2>${an.rate ? `<span class="pill">${an.rate.kgPerWeek >= 0 ? '+' : ''}${an.rate.kgPerWeek.toFixed(2)}kg/주</span>` : ''}</div>
      ${lineChart({
    series: [
      { points: ws.pts.map((p) => ({ x: xOf(p.date), y: p.kg })), color: 'rgba(255,255,255,.35)', width: 1, dots: true },
      { points: ws.avg.map((p) => ({ x: xOf(p.date), y: p.kg })), color: 'var(--red)', width: 2.5 },
    ],
    labels: wLabels,
  })}
      <p class="legend"><i class="dot w"></i>매일 기록 <i class="dot r"></i>7일 평균 ${an.band ? `· 목표 속도 주 ${an.band[0].toFixed(2)}~${an.band[1].toFixed(2)}kg` : ''}</p>
      <form class="inline-form" data-form="weight">
        <input name="kg" type="number" step="0.1" inputmode="decimal" placeholder="오늘 체중 kg" required>
        <button class="btn red">기록</button>
      </form>
    </section>
    <section class="card">
      <div class="card-h"><h2>칼로리 (최근 14일)</h2>${intake.logged ? `<span class="pill">평균 ${Math.round(intake.avgKcal)}</span>` : ''}</div>
      ${barChart({ bars: intake.days.map((d, i) => ({ label: i % 3 === 0 ? shortDate(d.date) : '', value: d.kcal, color: tg && d.kcal >= tg.kcal * 0.95 ? 'var(--red)' : 'rgba(255,60,66,.5)' })), target: tg?.kcal })}
      <p class="legend">점선: 목표 ${tg ? tg.kcal + 'kcal' : '-'}</p>
    </section>
    <section class="card">
      <div class="card-h"><h2>단백질 (최근 14일)</h2>${intake.logged ? `<span class="pill">평균 ${Math.round(intake.avgP)}g</span>` : ''}</div>
      ${barChart({ bars: intake.days.map((d, i) => ({ label: i % 3 === 0 ? shortDate(d.date) : '', value: d.p, color: '#e8e8ec' })), target: tg?.protein })}
    </section>
    <section class="card">
      <h2>주간 운동 볼륨 (kg × 횟수)</h2>
      ${barChart({ bars: vol.map((v) => ({ label: shortDate(v.week), value: v.vol })), fmt: (v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : Math.round(v)) })}
      <p class="legend">점진적으로 늘어나면 근육이 자랄 자극이 충분하다는 신호예요.</p>
    </section>
    <section class="card">
      <h2>이번 주 부위별 세트</h2>
      <div class="msets">${Object.entries(MUSCLES).map(([k, v]) => {
    const n = ms[k] || 0;
    return `<div class="mset"><span>${v}</span><div class="mbar"><i style="width:${Math.min(100, (n / 20) * 100)}%" class="${n >= 10 ? 'ok' : ''}"></i><em style="left:50%"></em></div><b>${fmt1(n)}</b></div>`;
  }).join('')}</div>
      <p class="legend">근육 성장 기준: 부위별 주 10~20세트 (가운데 선 = 10세트). 보조로 쓰인 부위는 0.5세트로 계산해요.</p>
    </section>
  </main>`;
};

// 설정
views.settings = () => {
  const s = load();
  const p = s.profile;
  const tg = targets(s);
  return `${header('설정', { back: '#/home' })}
  <main class="page">
    <form class="card stack" data-form="profile">
      <h2>프로필</h2>
      <div class="chips"><label class="chip radio"><input type="radio" name="sex" value="male" ${p.sex === 'male' ? 'checked' : ''}>남성</label><label class="chip radio"><input type="radio" name="sex" value="female" ${p.sex === 'female' ? 'checked' : ''}>여성</label></div>
      <div class="row">
        <label class="field grow"><span>나이</span><input name="age" type="number" inputmode="numeric" value="${p.age ?? ''}" required></label>
        <label class="field grow"><span>키 cm</span><input name="heightCm" type="number" step="0.1" inputmode="decimal" value="${p.heightCm ?? ''}" required></label>
      </div>
      <div class="row">
        <label class="field grow"><span>현재 체중 kg</span><input name="weightKg" type="number" step="0.1" inputmode="decimal" value="${currentWeight(s) ?? ''}" required></label>
        <label class="field grow"><span>목표 체중 kg</span><input name="goalWeightKg" type="number" step="0.1" inputmode="decimal" value="${p.goalWeightKg ?? ''}"></label>
      </div>
      <label class="field"><span>활동량</span><select name="activity">${ACTIVITY.map((a) => `<option value="${a.v}" ${p.activity === a.v ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label class="field"><span>하루 추가 칼로리: <b data-out="surplus">${p.surplus}</b>kcal</span><input name="surplus" type="range" min="200" max="600" step="50" value="${p.surplus}" data-bind="range" data-out="surplus"></label>
      <label class="field"><span>단백질: 체중 1kg당 <b data-out="ppk">${p.proteinPerKg}</b>g</span><input name="proteinPerKg" type="range" min="1.6" max="2.2" step="0.1" value="${p.proteinPerKg}" data-bind="range" data-out="ppk"></label>
      <button class="btn red block">저장</button>
      ${tg ? `<p class="hint">유지 칼로리 약 <b>${tg.tdee}kcal</b> → 목표 <b>${tg.kcal}kcal</b>${s.kcalOverride ? ` (분석 추천으로 조정됨 · <button type="button" class="link" data-act="clear-override">자동 계산으로 되돌리기</button>)` : ''}<br>단백질 ${tg.protein}g · 탄수화물 ${tg.carbs}g · 지방 ${tg.fat}g</p>` : ''}
    </form>
    <section class="card stack">
      <h2>백업</h2>
      <p class="muted">기록은 이 폰 안에만 저장돼요. 폰을 바꾸거나 브라우저 데이터를 지우기 전에 백업 파일을 저장해 두세요.</p>
      <button class="btn block" data-act="backup">백업 파일 저장</button>
      <label class="btn ghost block">백업 파일 불러오기<input type="file" accept="application/json,.json" data-bind="restore" hidden></label>
      <button class="btn ghost block danger" data-act="reset">모든 기록 지우기</button>
      ${!isStorageOk() ? '<p class="hint lv-warn">이 브라우저에서는 저장이 안 되고 있어요. 시크릿 모드라면 일반 모드로 열어 주세요.</p>' : ''}
    </section>
    <p class="muted center small">GAIN LAB · 기록은 기기 안에만 저장되고 어디로도 전송되지 않아요.</p>
  </main>`;
};

// ---------- 라우터 ----------
const TABS = [
  ['home', '홈', I.home], ['library', '운동', I.lib], ['workout', '기록', I.log], ['diet', '식단', I.food], ['stats', '분석', I.stats],
];
const TAB_OF = { ex: 'library', routines: 'home', routine: 'home', settings: 'home' };
let route = { name: 'home', arg: null };

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  return { name: views[name] ? name : 'home', arg: arg ? decodeURIComponent(arg) : null };
}

function render({ keepScroll = false } = {}) {
  const y = window.scrollY;
  const active = TAB_OF[route.name] || route.name;
  // 운동 상세에서는 3D 시연을 유지하고 아래 내용만 갱신
  if (route.name === 'ex' && player && document.getElementById('ex-body')) {
    const e = EX_BY_ID[route.arg];
    document.getElementById('ex-body').innerHTML = exBody(e);
    return;
  }
  disposePlayer();
  $app.innerHTML = `<div class="view">${views[route.name](route.arg)}</div>
    <nav class="tabbar">${TABS.map(([k, l, ic]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${ic}<span>${l}</span></a>`).join('')}</nav>`;
  if (route.name === 'ex') mountDemo();
  if (keepScroll) window.scrollTo(0, y);
}

function mountDemo() {
  const e = EX_BY_ID[route.arg];
  const el = document.getElementById('demo');
  if (!e?.demo || !el || !DEMOS[e.demo]) return;
  import('./demo/engine.js').then(({ DemoPlayer }) => {
    if (route.name !== 'ex' || route.arg !== e.id || !document.getElementById('demo')) return;
    try {
      player = new DemoPlayer(el, DEMOS[e.demo]);
      player.play();
    } catch (err) {
      el.innerHTML = '<p class="muted center pad">이 기기에서는 3D 시연을 표시할 수 없어요.</p>';
      console.error(err);
    }
  });
}

window.addEventListener('hashchange', () => {
  route = parseRoute();
  render();
  window.scrollTo(0, 0);
});
subscribe(() => render({ keepScroll: true }));

// ---------- 동작 ----------
function startWorkout(routineId) {
  const d = woDate || today();
  update((s) => {
    if (workoutOn(s, d)) return;
    const r = s.routines.find((x) => x.id === routineId);
    s.workouts.push({
      id: uid(), date: d, name: r ? r.name : '자유 운동', routineId: r?.id || null,
      entries: r ? r.items.map((i) => newEntry(i.exId, Number(i.sets) || 3)) : [],
    });
  }, { silent: true });
  if (location.hash !== '#/workout') location.hash = '#/workout';
  else render();
}

const actions = {
  'start-routine': (el) => startWorkout(el.dataset.id),
  'start-empty': () => startWorkout(null),
  filter: (el) => { libFilter[el.dataset.k] = el.dataset.v; render({ keepScroll: true }); },
  'demo-toggle': (el) => {
    if (!player) return;
    if (player.running) { player.pause(); el.textContent = '▶'; } else { player.play(); el.textContent = 'Ⅱ'; }
  },
  'add-to-today': (el) => {
    const d = today();
    update((s) => {
      let wo = workoutOn(s, d);
      if (!wo) { wo = { id: uid(), date: d, name: '자유 운동', routineId: null, entries: [] }; s.workouts.push(wo); }
      if (!wo.entries.some((e) => e.exId === el.dataset.id)) wo.entries.push(newEntry(el.dataset.id));
    });
    woDate = null;
    toast('오늘 운동에 추가했어요');
  },
  'video-clear': () => update((s) => { delete s.videos[route.arg]; }),
  'wo-day': (el) => {
    const d = addDays(woDate || today(), Number(el.dataset.n));
    woDate = d > today() ? today() : d;
    render();
  },
  'wo-delete': async () => {
    if (!(await confirmBox('이 날의 운동 기록을 삭제할까요?'))) return;
    const d = woDate || today();
    update((s) => { s.workouts = s.workouts.filter((w) => w.date !== d); });
  },
  'set-done': (el) => {
    const d = woDate || today();
    update((s) => {
      const wo = workoutOn(s, d);
      const e = wo.entries[el.dataset.ei];
      const st = e.sets[el.dataset.si];
      if (!st.done) {
        // 빈 칸이면 지난번 기록이나 이전 세트 값으로 채움
        const prev = lastSets(s, e.exId, d);
        const before = e.sets[el.dataset.si - 1];
        if (st.w === '') st.w = before?.w || prev?.[el.dataset.si]?.w || prev?.[prev.length - 1]?.w || '';
        if (st.r === '') st.r = before?.r || prev?.[el.dataset.si]?.r || '';
      }
      st.done = !st.done;
    });
  },
  'set-add': (el) => update((s) => {
    const e = workoutOn(s, woDate || today()).entries[el.dataset.ei];
    const last = e.sets[e.sets.length - 1];
    e.sets.push({ w: last?.w ?? '', r: last?.r ?? '', done: false });
  }),
  'set-remove': (el) => update((s) => { workoutOn(s, woDate || today()).entries[el.dataset.ei].sets.pop(); }),
  'ex-remove': async (el) => {
    if (!(await confirmBox('이 운동을 오늘 기록에서 뺄까요?'))) return;
    update((s) => { workoutOn(s, woDate || today()).entries.splice(el.dataset.ei, 1); });
  },
  'routine-new': () => {
    const id = uid();
    update((s) => { s.routines.push({ id, name: '새 루틴', days: [], items: [] }); }, { silent: true });
    location.hash = `#/routine/${id}`;
  },
  'routine-delete': async () => {
    if (!(await confirmBox('이 루틴을 삭제할까요? (지난 운동 기록은 남아요)'))) return;
    const id = route.arg;
    update((s) => { s.routines = s.routines.filter((r) => r.id !== id); }, { silent: true });
    location.hash = '#/routines';
  },
  'routine-day': (el) => update((s) => {
    const r = s.routines.find((x) => x.id === route.arg);
    const n = Number(el.dataset.n);
    r.days = r.days.includes(n) ? r.days.filter((x) => x !== n) : [...r.days, n].sort();
  }),
  'ritem-move': (el) => update((s) => {
    const it = s.routines.find((x) => x.id === route.arg).items;
    const i = Number(el.dataset.i);
    [it[i - 1], it[i]] = [it[i], it[i - 1]];
  }),
  'ritem-remove': (el) => update((s) => { s.routines.find((x) => x.id === route.arg).items.splice(el.dataset.i, 1); }),
  'diet-day': (el) => {
    const d = addDays(dietDate || today(), Number(el.dataset.n));
    dietDate = d > today() ? today() : d;
    render();
  },
  'diet-tab': (el) => { dietTab = el.dataset.v; render({ keepScroll: true }); },
  'meal-remove': (el) => update((s) => { s.meals = s.meals.filter((m) => m.id !== el.dataset.id); }),
  'food-remove': async (el) => {
    if (!(await confirmBox('이 음식을 목록에서 지울까요? (먹은 기록은 남아요)'))) return;
    update((s) => { s.foods = s.foods.filter((f) => f.id !== el.dataset.id); });
  },
  'apply-delta': (el) => {
    const tg = targets(load());
    update((s) => { s.kcalOverride = tg.kcal + Number(el.dataset.d); });
    toast('목표 칼로리를 바꿨어요. 2주 뒤 다시 확인해요');
  },
  'clear-override': () => update((s) => { s.kcalOverride = null; }),
  backup: () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gainlab-backup-${today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  reset: async () => {
    if (!(await confirmBox('모든 기록을 지울까요? 되돌릴 수 없어요. 먼저 백업하는 걸 추천해요.'))) return;
    resetAll();
    toast('모두 지웠어요');
  },
};

$app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  ev.preventDefault();
  actions[el.dataset.act]?.(el);
});

const forms = {
  weight: (f) => {
    const kg = parseFloat(f.kg.value);
    if (!(kg > 20 && kg < 300)) return toast('체중을 확인해 주세요');
    update((s) => {
      s.weights = s.weights.filter((w) => w.date !== today());
      s.weights.push({ date: today(), kg });
    });
    toast(`${kg}kg 기록했어요`);
  },
  video: (f) => {
    const url = f.url.value.trim();
    if (url && !youtubeId(url)) return toast('유튜브 링크를 확인해 주세요');
    update((s) => { if (url) s.videos[route.arg] = url; else delete s.videos[route.arg]; });
    toast(url ? '영상을 저장했어요' : '영상 링크를 지웠어요');
  },
  'meal-preset': (f) => {
    const s = load();
    const food = [...s.foods, ...PRESET_FOODS].find((x) => x.id === f.food.value);
    const qty = parseFloat(f.qty.value) || 1;
    if (!food) return;
    update((st) => {
      st.meals.push({
        id: uid(), date: dietDate || today(), name: `${food.name} (${food.unit})`, qty,
        kcal: food.kcal * qty, p: food.p * qty, c: (food.c || 0) * qty, f: (food.f || 0) * qty,
      });
    });
  },
  'meal-quick': (f) => {
    update((st) => {
      st.meals.push({
        id: uid(), date: dietDate || today(), name: f.name.value.trim(), qty: 1,
        kcal: Number(f.kcal.value) || 0, p: Number(f.p.value) || 0, c: Number(f.c.value) || 0, f: Number(f.f.value) || 0,
      });
    });
  },
  'food-new': (f) => {
    update((st) => {
      st.foods.push({
        id: 'my-' + uid(), name: f.name.value.trim(), unit: f.unit.value.trim(),
        kcal: Number(f.kcal.value) || 0, p: Number(f.p.value) || 0, c: Number(f.c.value) || 0, f: Number(f.f.value) || 0,
      });
    });
    dietTab = 'preset';
    render({ keepScroll: true });
    toast('내 음식으로 등록했어요');
  },
  profile: (f) => {
    const fd = new FormData(f);
    const kg = parseFloat(fd.get('weightKg'));
    update((s) => {
      Object.assign(s.profile, {
        sex: fd.get('sex') || 'male',
        age: parseInt(fd.get('age'), 10) || null,
        heightCm: parseFloat(fd.get('heightCm')) || null,
        weightKg: kg || s.profile.weightKg,
        goalWeightKg: parseFloat(fd.get('goalWeightKg')) || null,
        activity: parseFloat(fd.get('activity')),
        surplus: parseInt(fd.get('surplus'), 10),
        proteinPerKg: parseFloat(fd.get('proteinPerKg')),
      });
      if (kg && currentWeight(s) !== kg) {
        s.weights = s.weights.filter((w) => w.date !== today());
        s.weights.push({ date: today(), kg });
      }
    });
    toast('저장했어요');
  },
};

$app.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-form]');
  if (!f) return;
  ev.preventDefault();
  forms[f.dataset.form]?.(f);
});

$app.addEventListener('input', (ev) => {
  const el = ev.target;
  const b = el.dataset.bind;
  if (b === 'set') {
    // 입력 중에는 화면을 다시 그리지 않고 저장만
    update((s) => {
      workoutOn(s, woDate || today()).entries[el.dataset.ei].sets[el.dataset.si][el.dataset.f] = el.value;
    }, { silent: true });
  } else if (b === 'lib-q') {
    libFilter.q = el.value;
    const pos = el.selectionStart;
    render({ keepScroll: true });
    const inp = document.querySelector('[data-bind="lib-q"]');
    inp.focus();
    inp.setSelectionRange(pos, pos);
  } else if (b === 'routine-name') {
    update((s) => { s.routines.find((x) => x.id === route.arg).name = el.value; }, { silent: true });
  } else if (b === 'ritem') {
    update((s) => {
      const it = s.routines.find((x) => x.id === route.arg).items[el.dataset.i];
      it[el.dataset.f] = el.dataset.f === 'sets' ? Math.max(1, parseInt(el.value, 10) || 1) : el.value;
    }, { silent: true });
  } else if (b === 'range') {
    const out = document.querySelector(`[data-out="${el.dataset.out}"]:not(input)`);
    if (out) out.textContent = el.value;
  }
});

$app.addEventListener('change', async (ev) => {
  const el = ev.target;
  const b = el.dataset.bind;
  if (b === 'ex-add' && el.value) {
    const id = el.value;
    update((s) => {
      const wo = workoutOn(s, woDate || today());
      if (!wo.entries.some((e) => e.exId === id)) wo.entries.push(newEntry(id));
    });
  } else if (b === 'ritem-add' && el.value) {
    const id = el.value;
    update((s) => { s.routines.find((x) => x.id === route.arg).items.push({ exId: id, sets: 3, reps: '8-12' }); });
  } else if (b === 'restore' && el.files[0]) {
    try {
      const text = await el.files[0].text();
      if (!(await confirmBox('지금 기록을 백업 파일 내용으로 바꿀까요?'))) return;
      importJSON(text);
      toast('불러왔어요');
    } catch (err) {
      toast(err.message || '불러오지 못했어요');
    }
  }
});

// ---------- 시작 ----------
load();
route = parseRoute();
render();
requestPersist();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
