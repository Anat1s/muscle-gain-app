// GAIN LAB — 체중 증량 운동·식단·분석 앱
import {
  load, update, subscribe, uid, today, addDays, parseDate, exportJSON, importJSON, resetAll,
  requestPersist, isStorageOk,
} from './store.js';
import { EXERCISES, EX_BY_ID, MUSCLES } from './data/exercises.js';
import { PRESET_FOODS, BASIC_FOODS, searchFoods } from './data/foods.js';
import { mealPlan } from './data/mealplan.js';
import { recommend, gymDays } from './data/recommend.js';
import { ROUTINE_CATS, WEEK_PLANS, routineMinutes, routineSets } from './data/routines.js';
import { getKey, setKey } from './claude.js';
import { shrink, sharePrompt, parseReply, analyzePhoto } from './photo.js';
import {
  ACTIVITY, targets, dayTotals, analyze, weightSeries, recentIntake, weeklyVolume, muscleSets,
  exerciseHistory, currentWeight, profileReady, gainPlan, weeklyWeights, scheduledDays,
} from './analysis.js';
import { lineChart, barChart } from './charts.js';
import { DEMOS } from './demo/demos.js';
import { saveClip, loadClip, removeClip, clearClips } from './videos.js';
import { TARGETS, MUSCLE_KO } from './demo/muscles.js';
import { esc, fmt1, DOW, fmtDate, shortDate, I, exPic, foodName, header, progress, toast, confirmBox, restText, copyText } from './ui.js';
import {
  routineForDay, nextRoutine, workoutOn, workDay, lastSets, setsText, setsOf, shownRoutine, routineEntry, addedEntry, completeSet, remaining,
} from './workout.js';
import { askNotify } from './timer.js';
import * as play from './features/play.js';
import * as body from './features/body.js';
import * as photos from './features/photos.js';
import * as scan from './features/scan.js';
import * as formCheck from './features/form-check.js';
import * as trainer from './features/trainer.js';

const $app = document.getElementById('app');
// 화면 하나는 views(그리기)·mounts(그린 뒤)·keeps(일부만 갱신)·leaves(떠날 때)로 이뤄짐. 새 화면은 features/ 에서 등록
const views = {};
const app = { views, mounts: {}, keeps: {}, leaves: {}, actions: {}, forms: {}, inputs: {}, changes: {}, resets: [] };

function youtubeId(url) {
  if (!url) return null;
  const m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
// 인스타 게시물 주소에서 종류와 코드를 꺼냄 (/share/ 주소는 실제 게시물 코드가 아니라서 받지 않음)
function instaPost(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.)?instagram\.com\/(?!share\/)(?:[A-Za-z0-9_.]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]+)/);
  return m ? { kind: m[1] === 'reels' ? 'reel' : m[1], code: m[2] } : null;
}
// 화면의 <video>에 저장해 둔 파일을 연결. 다시 그릴 때마다 파일을 또 읽지 않게 주소를 하나 기억해 둠
let clipCache = null; // {key, url}
async function mountClip() {
  const el = document.querySelector('video[data-clip]');
  if (!el) return;
  const id = el.dataset.clip;
  const key = `${id}:${load().clips[id]?.at}`;
  const fail = (text) => { el.parentElement.innerHTML = `<p class="hint lv-warn">${text}</p>`; };
  el.addEventListener('error', () => fail('이 영상 형식은 재생할 수 없어요. 다른 파일을 골라 주세요.'));
  try {
    if (clipCache?.key !== key) {
      const file = await loadClip(id);
      if (!file) return fail('이 폰에는 영상 파일이 없어요. 아래에서 다시 골라 주세요.');
      if (clipCache) URL.revokeObjectURL(clipCache.url);
      clipCache = { key, url: URL.createObjectURL(file) };
    }
    el.src = `${clipCache.url}#t=0.001`; // 첫 장면이 보이게
  } catch {
    fail('저장한 영상을 읽지 못했어요.');
  }
}
function recCard(exId) {
  const s = load();
  const r = recommend(s, exId);
  if (!r) return '<section class="card"><h2>추천 세트</h2><p class="muted"><a href="#/stats">분석</a> 탭에서 키·체중을 입력하면 추천해 드려요.</p></section>';
  return `<section class="card">
      <h2>추천 세트</h2>
      <p class="rec"><b>${r.sets}세트 × ${r.reps}${r.reps.endsWith('초') ? '' : '회'}</b>${r.weight ? ` · <b>${fmt1(r.weight)}kg</b>` : ''}</p>
      <p class="muted small">${r.note}</p>
      <p class="muted small">쉬는 시간 ${restText(r.rest)} · 체중 ${fmt1(currentWeight(s))}kg${s.profile.goalWeightKg > currentWeight(s) ? ` → 목표 ${fmt1(s.profile.goalWeightKg)}kg (근육 키우기 횟수)` : ''} · 주 ${gymDays(s)}회 기준 (<a class="link" href="#/stats">분석</a>에서 수정)</p>
    </section>`;
}

// 부위 분류로 고르는 루틴 목록 (루틴 화면과 기록 화면에서 같이 씀)
let routineCat = 'all';
function routineList(s, todayId = null) {
  const list = s.routines.filter((r) => routineCat === 'all' || r.cat === routineCat);
  // 일주일에 1~2번이면 전신 루틴과 집에서 하는 맨몸 루틴을 맨 위로
  const rank = (k) => (gymDays(s) > 2 ? 0 : k === 'full' ? -2 : k === 'bodyweight' ? -1 : 0);
  const cats = Object.entries(ROUTINE_CATS).sort(([a], [b]) => rank(a) - rank(b));
  const groups = cats.map(([k, label]) => [label, list.filter((r) => (ROUTINE_CATS[r.cat] ? r.cat : 'full') === k)]).filter(([, l]) => l.length);
  return `<div class="chips scroll full">${[['all', '전체'], ...cats].map(([k, v]) => `<button class="chip ${routineCat === k ? 'on' : ''}" data-act="routine-cat" data-v="${k}">${v}</button>`).join('')}</div>
    ${groups.map(([label, l]) => `<section class="card"><h2>${label}</h2><div class="list">${l.map((r) => `<a class="item" href="#/routine/${r.id}">
      <div class="grow"><b>${esc(r.name)}${r.id === todayId ? ' <span class="badge red">오늘</span>' : r.days.length ? ` <span class="badge">${r.days.map((n) => DOW[n]).join('·')}</span>` : ''}</b><small>${r.items.length}개 운동 · ${routineSets(shownRoutine(s, r))}세트 · 약 ${routineMinutes(shownRoutine(s, r))}분</small></div>
      <span class="pics">${r.items.slice(0, 3).map((i) => exPic(i.exId, true)).join('')}</span></a>`).join('')}</div></section>`).join('') || '<p class="muted center">이 부위의 루틴이 없어요</p>'}`;
}

// ---------- 화면들 ----------

// 홈
const QUICK = [
  ['body/map', I.map, '근육 지도'], ['body/grow', I.grow, '몸 성장'], ['body/photos', I.photo, '몸 사진'],
  ['body/scan', I.scan, '체형 분석'], ['form', I.form, '자세 체크'], ['trainer', I.chat, 'AI 트레이너'],
];
views.home = () => {
  const s = load();
  const d = today();
  const tg = targets(s);
  const tot = dayTotals(s, d);
  const r = routineForDay(s, d);
  const wo = workoutOn(s, workDay(s));
  const w = currentWeight(s);
  const done = wo ? wo.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0) : 0;
  const all = wo ? wo.entries.reduce((n, e) => n + e.sets.length, 0) : 0;
  // 오늘 루틴에 있는 운동을 먼저, 12개까지만 (나머지는 전체 운동에서)
  const inToday = new Set(r?.items.map((i) => i.exId));
  const demos = EXERCISES.filter((e) => e.demo).sort((a, b) => inToday.has(b.id) - inToday.has(a.id)).slice(0, 12);
  const an = analyze(s);
  const next = !wo && !r ? nextRoutine(s) : null;
  return `${header(fmtDate(d), { right: `<a class="icon-btn" href="#/settings" aria-label="설정">${I.gear}</a>` })}
  <main class="page wide2">
    <div class="col">
    ${!profileReady(s.profile) ? `<a class="card cta" href="#/settings"><b>시작하기</b><span>나이·키·체중을 입력하면 증량 목표를 계산해요 →</span></a>` : app.trainerCard(s)}
    <section class="card">
      <div class="card-h"><h2>오늘 운동</h2><a href="#/routines" class="link">루틴 관리</a></div>
      ${wo ? `<p class="muted">${esc(wo.name)} · ${done}/${all}세트 완료</p>${picRow(wo.entries)}${done < all || !all ? `<a class="btn red block" href="${wo.entries.length ? '#/play' : '#/workout'}">이어서 운동하기</a>` : `<a class="btn ghost block" href="#/done/${wo.id}">오늘 결과 보기</a>`}`
    : r ? `<p class="big">${esc(r.name)}</p>${picRow(r.items)}<p class="muted">${r.items.map((i) => esc(EX_BY_ID[i.exId]?.name)).join(' · ')}</p>
          <button class="btn red block" data-act="start-routine" data-id="${r.id}">운동 시작</button>`
      : `<p class="muted">오늘은 쉬는 날이에요. 회복도 증량의 일부예요.</p>
          ${next ? `<button class="btn ghost block" data-act="start-routine" data-id="${next.id}">오늘 갈 수 있어요 · ${esc(next.name)} 시작</button>` : '<a class="btn ghost block" href="#/workout">그래도 운동 기록하기</a>'}`}
    </section>
    ${fitCard(s)}
    <section class="card">
      <div class="card-h"><h2>체중</h2><a href="#/stats" class="link">분석 →</a></div>
      <div class="row wrap">
        <div class="stat"><b>${w ? fmt1(w) : '-'}</b><span>kg 현재</span></div>
        <div class="stat"><b>${s.profile.goalWeightKg ? fmt1(s.profile.goalWeightKg) : '-'}</b><span>kg 목표</span></div>
        <form class="inline-form" data-form="weight">
          <input name="kg" type="number" step="0.1" inputmode="decimal" placeholder="오늘 체중" required>
          <button class="btn red">기록</button>
        </form>
      </div>
      ${an.level !== 'setup' ? `<p class="hint lv-${an.level}"><b>${esc(an.title)}</b> ${esc(an.text)}</p>` : ''}
    </section>
    </div>
    <div class="col">
    <section class="card">
      <div class="card-h"><h2>오늘 식단</h2><a href="#/diet" class="link">기록 →</a></div>
      ${progress('칼로리', tot.kcal, tg?.kcal, 'kcal')}
      ${progress('단백질', tot.p, tg?.protein, 'g')}
    </section>
    <section class="card">
      <h2>내 몸</h2>
      <div class="quick">${QUICK.filter(([to]) => views[to.split('/')[0]] && (!to.startsWith('body/') || app.bodyTabs[to.slice(5)])).map(([to, ic, label]) => `<a href="#/${to}">${ic}${label}</a>`).join('')}</div>
    </section>
    <section>
      <div class="card-h pad"><h2>3D 동작 시연</h2><a href="#/library" class="link">전체 운동 →</a></div>
      <div class="hscroll">
        ${demos.map((e) => `<a class="demo-chip" href="#/ex/${e.id}">${exPic(e.id)}<b>${esc(e.name)}</b><small>${e.cat === 'grapple' ? '그래플러' : '헬스'}</small></a>`).join('')}
      </div>
    </section>
    </div>
  </main>`;
};
// 하는 운동을 그림으로 한 줄에
const picRow = (items) => (items.length ? `<div class="pic-row">${items.slice(0, 8).map((i) => `<a href="#/ex/${i.exId}" aria-label="${esc(EX_BY_ID[i.exId]?.name || '')}">${exPic(i.exId)}</a>`).join('')}</div>` : '');
// 정해 둔 요일이 실제로 가는 횟수보다 많으면 한 번에 맞춰 줌
function fitCard(s) {
  const n = gymDays(s);
  const now = scheduledDays(s).length;
  const plan = WEEK_PLANS.find((p) => p.per === n);
  if (!plan || now <= n || !Object.keys(plan.days).every((id) => s.routines.some((r) => r.id === id))) return '';
  return `<section class="card"><h2>루틴이 주 ${now}회로 잡혀 있어요</h2><p class="muted">${s.profile.gymDays ? `주 ${n}회 간다고 하셨으니` : `일주일에 ${n}번쯤 간다면`}, 갈 때마다 전신을 채우는 루틴이 더 잘 맞아요. (${plan.text})</p>
      <button class="btn block" data-act="week-plan" data-id="${plan.id}">주 ${n}회로 맞추기</button></section>`;
}

// 운동 라이브러리
let libFilter = { cat: 'all', muscle: 'all', q: '' };
// 검색어를 칠 때는 목록만 다시 그려서 한글 입력이 끊기지 않게 함
function libItems(s) {
  const list = EXERCISES.filter((e) => (libFilter.cat === 'all' || e.cat === libFilter.cat)
    && (libFilter.muscle === 'all' || e.muscles.includes(libFilter.muscle))
    && (!libFilter.q || `${e.name} ${e.en} ${e.equip}`.toLowerCase().includes(libFilter.q.toLowerCase())));
  return list.map((e) => `<a class="item" href="#/ex/${e.id}">${exPic(e.id, true)}
        <div class="grow"><b>${esc(e.name)}</b><small>${esc(e.equip)} · ${e.muscles.map((m) => MUSCLES[m]).join(', ')}</small></div>
        ${s.videos[e.id] || s.clips[e.id] ? '<span class="badge">영상</span>' : ''}
      </a>`).join('') || '<p class="muted center">조건에 맞는 운동이 없어요</p>';
}
views.library = () => {
  const s = load();
  const chip = (k, v, label) => `<button class="chip ${libFilter[k] === v ? 'on' : ''}" data-act="filter" data-k="${k}" data-v="${v}">${label}</button>`;
  return `${header('운동')}
  <main class="page full-w">
    <a class="card cta" href="#/routines"><b>루틴</b><span>어깨 · 팔 · 가슴 · 등 · 하체 · 전신 · 맨몸 →</span></a>
    <input class="search" data-bind="lib-q" placeholder="운동 검색" value="${esc(libFilter.q)}">
    <div class="chips">${chip('cat', 'all', '전체')}${chip('cat', 'gym', '헬스')}${chip('cat', 'grapple', '레슬링·주짓수')}</div>
    <div class="chips scroll">${chip('muscle', 'all', '모든 부위')}${Object.entries(MUSCLES).map(([k, v]) => chip('muscle', k, v)).join('')}</div>
    <div class="list grid" id="lib-list">${libItems(s)}</div>
  </main>`;
};

// 운동 상세 (3D 시연 + 유튜브 + 기록)
let player = null;
function disposePlayer() {
  if (player) { player.dispose(); player = null; }
}
// 시연 재생 속도: 다른 운동으로 넘어가도 고른 속도를 유지
const DEMO_SPEEDS = [1, 0.5, 0.25];
let demoSpeed = 1;
views.ex = (id) => {
  const e = EX_BY_ID[id];
  if (!e) return `${header('운동', { back: '#/library' })}<main class="page"><p>운동을 찾을 수 없어요.</p></main>`;
  return `${header(e.name, { back: '#/library' })}
  <main class="page wide2">
    ${e.demo ? `<div class="col stick">${demoBox('demo')}${targetLegend(e.demo)}</div>` : ''}
    <div class="col" id="ex-body">${exBody(e)}</div>
  </main>`;
};
// 3D 시연 상자와 재생·속도 버튼
function demoBox(id) {
  return `<div class="demo-wrap"><div id="${id}" class="demo-box"></div><button class="demo-toggle" data-act="demo-toggle" aria-label="재생/정지">Ⅱ</button><div class="demo-speed" role="group" aria-label="재생 속도">${DEMO_SPEEDS.map((v) => `<button class="${v === demoSpeed ? 'on' : ''}" data-act="demo-speed" data-v="${v}" aria-pressed="${v === demoSpeed}">${v}x</button>`).join('')}</div></div>`;
}
app.demoBox = demoBox;
// 시연 말고 아래 내용만 갱신해서 3D가 끊기지 않게 함
app.keeps.ex = (id) => {
  const el = document.getElementById('ex-body');
  if (!el || !EX_BY_ID[id]) return false;
  el.innerHTML = exBody(EX_BY_ID[id]);
  mountClip();
  return true;
};
app.mounts.ex = (id) => { mountDemo('demo', EX_BY_ID[id]?.demo); mountClip(); };
// 마네킹에 칠한 초록색이 어느 근육인지 글로도 표시
function targetLegend(demo) {
  const t = TARGETS[demo];
  if (!t) return '';
  const row = (cls, name, list) => (list.length ? `<p><i class="${cls}"></i><b>${name}</b>${list.map((m) => MUSCLE_KO[m]).join(' · ')}</p>` : '');
  return `<div class="targets">${row('main', '타겟', t.main)}${row('sub', '보조', t.sub)}</div>`;
}
function exBody(e) {
  const s = load();
  const url = s.videos[e.id] || '';
  const vid = youtubeId(url);
  const insta = instaPost(url);
  const clip = s.clips[e.id];
  const hist = exerciseHistory(s, e.id);
  const q = encodeURIComponent(`${e.name} ${e.en} 자세`);
  const unit = e.unit || 'reps';
  return `
    <section class="card">
      <p class="en">${esc(e.en)}</p>
      <div class="chips">${e.muscles.map((m, i) => `<span class="chip static ${i === 0 ? 'on' : ''}">${MUSCLES[m]}</span>`).join('')}<span class="chip static">${esc(e.equip)}</span></div>
      <ol class="cues">${e.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
      <button class="btn red block" data-act="add-to-today" data-id="${e.id}">오늘 운동에 추가</button>
      <a class="btn ghost block" href="#/form/${e.id}">${I.form} 내 자세 체크하기</a>
    </section>
    ${recCard(e.id)}
    <section class="card">
      <div class="card-h"><h2>영상</h2>${vid || insta ? '<button class="link" data-act="video-clear">링크 삭제</button>' : ''}</div>
      ${vid ? `<div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1" title="운동 영상" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : ''}
      ${insta ? `<div class="insta"><iframe src="https://www.instagram.com/${insta.kind}/${insta.code}/embed/" title="인스타그램 영상" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>
      <p class="muted small">화면에서 안 나오면 <a class="link" href="https://www.instagram.com/${insta.kind}/${insta.code}/" target="_blank" rel="noopener">인스타에서 열기 ↗</a> (비공개 계정 게시물은 여기서 볼 수 없어요)</p>` : ''}
      ${clip ? `<div class="clip"><video data-clip="${e.id}" controls playsinline loop preload="metadata"></video></div>
      <div class="card-h"><p class="muted small">${esc(clip.name)}</p><button class="link danger" data-act="clip-remove">파일 삭제</button></div>` : ''}
      ${!vid && !insta && !clip ? `<p class="muted">유튜브·인스타 링크를 붙여넣거나, 폰에 저장한 영상 파일을 골라 넣으면 여기서 볼 수 있어요.</p>` : ''}
      <form class="inline-form" data-form="video">
        <input name="url" type="url" placeholder="유튜브·인스타 링크 붙여넣기" value="${esc(url)}">
        <button class="btn">${url ? '변경' : '저장'}</button>
      </form>
      <label class="btn ghost block">${clip ? '영상 파일 바꾸기' : '폰에서 영상 파일 고르기'}<input type="file" accept="video/*" data-bind="clip" hidden></label>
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
let woDate = null; // 날짜를 넘겨 보는 중이면 그 날
const woDay = () => woDate || workDay(load());
views.workout = () => {
  const s = load();
  const d = woDay();
  const wo = workoutOn(s, d);
  const r = routineForDay(s, d);
  const nav = `<div class="datenav"><button class="icon-btn" data-act="wo-day" data-n="-1" aria-label="이전 날">${I.back}</button><b>${fmtDate(d)}</b><button class="icon-btn flip" data-act="wo-day" data-n="1" aria-label="다음 날" ${d >= today() ? 'disabled' : ''}>${I.back}</button></div>`;
  if (!wo) {
    return `${header('운동 기록')}
    <main class="page tiles"><div class="full">${nav}</div>
      ${r ? `<section class="card full"><h2>오늘 루틴</h2><p class="big">${esc(r.name)}</p><p class="muted">${routineSets(shownRoutine(s, r))}세트 · 약 ${routineMinutes(shownRoutine(s, r))}분</p><button class="btn red block" data-act="start-routine" data-id="${r.id}">운동 시작</button></section>` : ''}
      <div class="card-h pad full"><h2>루틴 고르기</h2><button class="link" data-act="start-empty">빈 운동으로 시작</button></div>
      ${routineList(s, r?.id)}
    </main>`;
  }
  const doneSets = wo.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
  return `${header('운동 기록', { right: `<button class="link danger" data-act="wo-delete">삭제</button>` })}
  <main class="page tiles"><div class="full">${nav}
    <p class="muted center">${esc(wo.name)} · ${doneSets}세트 완료</p>
    ${d === workDay(s) && wo.entries.length ? `<div class="row"><a class="btn red grow" href="#/play">${I.play} 운동 중 화면</a>${doneSets ? '<button class="btn grow" data-act="play-finish">운동 끝내기</button>' : ''}</div>`
    : doneSets ? `<a class="btn ghost block" href="#/done/${wo.id}">이 날 결과 보기</a>` : ''}</div>
    ${wo.entries.map((e, ei) => {
    const ex = EX_BY_ID[e.exId];
    const unit = ex?.unit || 'reps';
    const prev = lastSets(s, e.exId, wo.date);
    const target = e.target || (wo.routineId ? s.routines.find((x) => x.id === wo.routineId)?.items.find((i) => i.exId === e.exId) : null);
    return `<section class="card wo-ex">
        <div class="card-h"><a class="ex-h" href="#/ex/${e.exId}">${ex ? exPic(e.exId) : ''}<h2>${esc(ex?.name || e.exId)}</h2></a>
          <button class="icon-btn small" data-act="ex-remove" data-ei="${ei}" aria-label="운동 삭제">${I.x}</button></div>
        ${target ? `<p class="muted">목표 ${esc(target.sets)}세트 × ${esc(target.reps)}${target.rest ? ` · 쉬는 시간 ${restText(target.rest)}` : ''}${target.weight ? ` · 추천 ${fmt1(target.weight)}kg` : ''}</p>` : ''}
        ${prev ? `<p class="muted">지난번: ${esc(setsText(prev, unit))}</p>` : ''}
        <div class="sets">
          <div class="set-h"><span>세트</span><span>kg</span><span>${unit === 'sec' ? '초' : '회'}</span><span>완료</span></div>
          ${e.sets.map((st, si) => `<div class="set ${st.done ? 'done' : ''}">
            <span class="n">${si + 1}</span>
            <input type="number" inputmode="decimal" step="0.5" data-bind="set" data-ei="${ei}" data-si="${si}" data-f="w" aria-label="${si + 1}세트 무게" value="${esc(st.w)}" placeholder="${esc(target?.weight ?? prev?.[si]?.w ?? prev?.[prev.length - 1]?.w ?? '')}">
            <input type="number" inputmode="numeric" data-bind="set" data-ei="${ei}" data-si="${si}" data-f="r" aria-label="${si + 1}세트 ${unit === 'sec' ? '초' : '횟수'}" value="${esc(st.r)}" placeholder="${esc(prev?.[si]?.r ?? '')}">
            <button class="check" data-act="set-done" data-ei="${ei}" data-si="${si}" aria-label="세트 완료">✓</button>
          </div>`).join('')}
        </div>
        <div class="row">
          <button class="btn ghost small" data-act="set-add" data-ei="${ei}">+ 세트</button>
          ${e.sets.length > 1 ? `<button class="btn ghost small" data-act="set-remove" data-ei="${ei}">- 세트</button>` : ''}
        </div>
      </section>`;
  }).join('')}
    <section class="card full">
      <h2>운동 추가</h2>
      <select data-bind="ex-add"><option value="">운동 선택…</option>
        ${['gym', 'grapple'].map((c) => `<optgroup label="${c === 'gym' ? '헬스' : '레슬링·주짓수'}">${EXERCISES.filter((x) => x.cat === c).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}
      </select>
    </section>
    <p class="hint full">입력하면 자동 저장돼요. 빈 칸으로 완료를 누르면 추천 무게·지난번 기록이 채워지고 쉬는 시간이 시작돼요.</p>
  </main>`;
};

// 루틴 목록 / 편집
views.routines = () => {
  const s = load();
  return `${header('루틴', { back: '#/home' })}
  <main class="page tiles">
    ${routineList(s, routineForDay(s, today())?.id)}
    <button class="btn red block full" data-act="routine-new">+ 새 루틴 만들기</button>
    <section class="card full">
      <h2>요일 한 번에 정하기</h2>
      <div class="list">${WEEK_PLANS.map((p) => `<button class="item" data-act="week-plan" data-id="${p.id}"><div><b>${p.name}</b><small>${p.text}</small></div></button>`).join('')}</div>
      <p class="hint">요일을 정해두면 홈 화면에 그날의 루틴이 떠요. 일주일에 1~2번만 갈 수 있으면 갈 때마다 전신을 하는 게 부위별로 나누는 것보다 잘 맞아요.</p>
    </section>
  </main>`;
};
views.routine = (id) => {
  const s = load();
  const r = s.routines.find((x) => x.id === id);
  if (!r) return `${header('루틴', { back: '#/routines' })}<main class="page"><p>루틴이 없어요.</p></main>`;
  return `${header(r.name, { back: '#/routines', right: '<button class="link danger" data-act="routine-delete">삭제</button>' })}
  <main class="page wide2">
    <div class="col">
    <section class="card">
      ${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}
      <p class="muted small">${routineSets(shownRoutine(s, r))}세트 · 약 ${routineMinutes(shownRoutine(s, r))}분 (준비 운동 제외)</p>
      ${r.items.length ? `<button class="btn red block" data-act="start-routine" data-id="${r.id}">이 루틴으로 운동 시작</button>` : ''}
      ${profileReady(s.profile) ? `<button class="btn ghost block" data-act="auto-sets">자동 세트 추천: ${s.profile.autoSets === false ? '꺼짐' : '켜짐'}</button>
      <p class="muted small">${s.profile.autoSets === false ? '저장해 둔 세트 수로 시작해요.' : `세트 수는 주 ${gymDays(s)}회 기준 추천값이고, 직접 고친 운동은 그대로 둬요.`}</p>` : ''}
    </section>
    <section class="card stack">
      <label class="field"><span>이름</span><input data-bind="routine-name" value="${esc(r.name)}"></label>
      <div class="field"><span>부위</span><div class="chips">${Object.entries(ROUTINE_CATS).map(([k, v]) => `<button class="chip ${(r.cat || 'full') === k ? 'on' : ''}" data-act="routine-set-cat" data-v="${k}">${v}</button>`).join('')}</div></div>
      <div class="field"><span>요일</span><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map((n) => `<button class="chip ${r.days.includes(n) ? 'on' : ''}" data-act="routine-day" data-n="${n}">${DOW[n]}</button>`).join('')}</div></div>
    </section>
    </div>
    <section class="card col">
      <h2>운동</h2>
      ${r.items.map((it, i) => `<div class="r-item">
        <a class="r-pic" href="#/ex/${it.exId}" tabindex="-1" aria-hidden="true">${exPic(it.exId)}</a>
        <a class="r-name" href="#/ex/${it.exId}"><b>${esc(EX_BY_ID[it.exId]?.name)}</b>${it.rest ? `<small>쉬는 시간 ${restText(it.rest)}</small>` : ''}</a>
        <div class="r-btns">
          <button class="icon-btn small" data-act="ritem-move" data-i="${i}" data-d="-1" aria-label="위로 옮기기" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon-btn small" data-act="ritem-remove" data-i="${i}" aria-label="운동 빼기">${I.x}</button>
        </div>
        <div class="r-sets"><input type="number" inputmode="numeric" min="1" data-bind="ritem" data-i="${i}" data-f="sets" value="${setsOf(s, it)}" aria-label="세트"><span>세트 ×</span><input data-bind="ritem" data-i="${i}" data-f="reps" value="${esc(it.reps)}" aria-label="횟수"></div>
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
let planOpen = false;
const planShift = {};
// 보고 있는 날짜의 추천 식단 (같은 날짜에는 같은 메뉴)
const planFor = (tg, d) => mealPlan(tg, Math.round(parseDate(d).getTime() / 86400000), planShift);
function planCard(tg, d) {
  if (!tg) return '';
  if (!planOpen) return '<button class="btn block plan-btn" data-act="plan-toggle">추천 식단 보기</button>';
  const plan = planFor(tg, d);
  const total = (k) => Math.round(plan.reduce((t, m) => t + m[k], 0));
  return `<section class="card">
      <div class="card-h"><h2>추천 식단</h2><button class="link" data-act="plan-toggle">접기</button></div>
      <p class="muted small">하루 ${total('kcal')}kcal · 단백질 ${total('p')}g (목표 ${tg.kcal}kcal · ${tg.protein}g)</p>
      ${plan.map((m) => `<div class="plan-meal">
        <div class="card-h"><b>${m.slot} · ${m.name}</b><small>${Math.round(m.kcal)}kcal · 단백질 ${Math.round(m.p)}g</small></div>
        <p class="muted small">${m.items.map((it) => `${it.name} ${it.unit}${it.qty !== 1 ? ` ×${it.qty}` : ''}`).join(', ')}</p>
        <div class="row"><button class="btn small" data-act="plan-next" data-v="${m.id}">다른 메뉴</button><button class="btn small red" data-act="plan-add" data-v="${m.id}">먹었어요</button></div>
      </div>`).join('')}
      <p class="hint">분량과 영양값은 대략값이에요. 알레르기나 못 먹는 음식은 '다른 메뉴'로 바꿔 주세요.</p>
    </section>`;
}
// 음식 검색: 입력하는 동안에는 결과 영역만 다시 그려서 한글 입력이 끊기지 않게 함
let foodQ = '';
let foodPick = null;
let quickName = '';
const allFoods = (s) => [...s.foods.map((f) => ({ ...f, mine: true })), ...PRESET_FOODS];
const macroText = (f, q) => `단백질 ${fmt1(f.p * q)}g · 탄수 ${fmt1((f.c || 0) * q)}g · 지방 ${fmt1((f.f || 0) * q)}g`;
// 검색어가 없을 때: 내 음식 → 최근 먹은 것 → 기본 음식
function usualFoods(s, list) {
  const byLabel = new Map(list.map((f) => [`${f.name} (${f.unit})`, f]));
  const recent = [...s.meals].reverse().map((m) => byLabel.get(m.name)).filter(Boolean);
  const basic = BASIC_FOODS.map((n) => list.find((f) => !f.mine && f.name === n));
  return [...new Set([...list.filter((f) => f.mine), ...recent, ...basic])].slice(0, 8);
}
function foodResults(s) {
  const list = allFoods(s);
  const pick = list.find((f) => f.id === foodPick);
  if (pick) {
    return `<form data-form="meal-preset" class="stack food-pick">
      <input type="hidden" name="food" value="${esc(pick.id)}">
      <div class="card-h"><b>${pick.mine ? '★ ' : ''}${esc(pick.name)}</b><button type="button" class="link" data-act="food-unpick">다른 음식</button></div>
      <p class="food-kcal"><b data-out="food-kcal">${Math.round(pick.kcal)}</b> kcal</p>
      <p class="muted small" data-out="food-macro">${macroText(pick, 1)}</p>
      <div class="chips">${[0.5, 1, 1.5, 2].map((v) => `<button type="button" class="chip ${v === 1 ? 'on' : ''}" data-act="food-qty" data-v="${v}">${v}</button>`).join('')}</div>
      <label class="field"><span>수량 (1 = ${esc(pick.unit)})</span><input name="qty" type="number" step="any" min="0.1" max="50" value="1" inputmode="decimal" data-bind="food-qty"></label>
      <button class="btn red block">먹은 것에 추가</button>
    </form>`;
  }
  const q = foodQ.trim();
  const found = q ? searchFoods(list, q) : usualFoods(s, list);
  if (q && !found.length) {
    return `<p class="muted">'${esc(q)}'은(는) 목록에 없어요.</p><button class="btn ghost block" data-act="food-manual">직접 입력하기</button>`;
  }
  return `<p class="muted small">${q ? `${found.length}개 찾음` : '자주 먹는 음식'}</p>
    <div class="food-list">${found.slice(0, 20).map((f) => `<button type="button" class="food-row" data-act="food-pick" data-id="${esc(f.id)}">
      <span><b>${f.mine ? '★ ' : ''}${esc(f.name)}</b><small>${esc(f.unit)} · 단백질 ${fmt1(f.p)}g</small></span><em>${Math.round(f.kcal)}kcal</em></button>`).join('')}</div>
    ${found.length > 20 ? '<p class="muted small">더 있어요. 이름을 더 자세히 입력해 보세요.</p>' : ''}`;
}
function showFoods() {
  const box = document.getElementById('food-results');
  if (box) box.innerHTML = foodResults(load());
}
// 고른 음식의 수량이 바뀌면 칼로리만 고쳐 씀
function showQty(value) {
  const food = allFoods(load()).find((f) => f.id === foodPick);
  if (!food) return;
  const q = Math.max(0, parseFloat(value) || 0);
  document.querySelector('[data-out="food-kcal"]').textContent = Math.round(food.kcal * q);
  document.querySelector('[data-out="food-macro"]').textContent = macroText(food, q);
  document.querySelectorAll('[data-act="food-qty"]').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === q));
}
views.diet = () => {
  const s = load();
  const d = dietDate || today();
  const tg = targets(s);
  const tot = dayTotals(s, d);
  const meals = s.meals.filter((m) => m.date === d);
  return `${header('식단')}
  <main class="page wide2">
    <div class="col">
    <div class="datenav"><button class="icon-btn" data-act="diet-day" data-n="-1" aria-label="이전 날">${I.back}</button><b>${fmtDate(d)}</b><button class="icon-btn flip" data-act="diet-day" data-n="1" aria-label="다음 날" ${d >= today() ? 'disabled' : ''}>${I.back}</button></div>
    <section class="card">
      ${progress('칼로리', tot.kcal, tg?.kcal, 'kcal')}
      ${progress('단백질', tot.p, tg?.protein, 'g')}
      ${tg ? `<p class="muted small">탄수화물 ${Math.round(tot.c)}/${tg.carbs}g · 지방 ${Math.round(tot.f)}/${tg.fat}g</p>` : '<p class="muted small"><a href="#/settings">설정</a>에서 프로필을 입력하면 목표가 계산돼요.</p>'}
      ${tg && d === today() && tot.kcal < tg.kcal ? `<p class="hint">남은 칼로리 <b>${Math.round(tg.kcal - tot.kcal)}kcal</b> · 단백질 <b>${Math.max(0, Math.round(tg.protein - tot.p))}g</b></p>` : ''}
    </section>
    <a class="btn red block photo-btn" href="#/photo">${I.cam} 사진으로 칼로리 계산</a>
    ${planCard(tg, d)}
    </div>
    <div class="col">
    <section class="card">
      <h2>먹은 것</h2>
      ${meals.length ? `<div class="list">${meals.map((m) => `<div class="item">
        <div><b>${esc(foodName(m.name))}</b><small>${m.qty !== 1 ? `×${m.qty} · ` : ''}${Math.round(m.kcal)}kcal · 단백질 ${fmt1(m.p)}g</small></div>
        <button class="icon-btn small" data-act="meal-remove" data-id="${m.id}" aria-label="삭제">${I.x}</button></div>`).join('')}</div>` : '<p class="muted">아직 기록이 없어요.</p>'}
    </section>
    <section class="card">
      <div class="tabs">
        <button class="${dietTab === 'preset' ? 'on' : ''}" data-act="diet-tab" data-v="preset">음식 검색</button>
        <button class="${dietTab === 'quick' ? 'on' : ''}" data-act="diet-tab" data-v="quick">직접 입력</button>
        <button class="${dietTab === 'mine' ? 'on' : ''}" data-act="diet-tab" data-v="mine">내 음식 등록</button>
      </div>
      ${dietTab === 'preset' ? `<div class="stack">
        <input type="search" data-bind="food-q" value="${esc(foodQ)}" placeholder="음식 검색 (예: 김치찌개, ㄷㄱㅅㅅ)" aria-label="음식 검색" autocomplete="off" enterkeyhint="search">
        <div id="food-results">${foodResults(s)}</div>
      </div>` : ''}
      ${dietTab === 'quick' ? `<form data-form="meal-quick" class="stack">
        <input name="name" placeholder="음식 이름 (예: 제육덮밥)" value="${esc(quickName)}" required>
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
      <p class="hint">검색되는 음식 값은 대략값이에요. 포장지 영양성분표가 있으면 '내 음식'으로 등록하는 게 더 정확해요.</p>
    </section>
    </div>
  </main>`;
};

// 사진으로 칼로리 계산
const photo = { blob: null, url: '', hint: '', busy: null, result: null, error: '', paste: '' };
const itemSum = (k) => photo.result.items.reduce((t, i) => t + i[k] * i.qty, 0);
views.photo = () => {
  const { url, result, busy, error } = photo;
  const key = getKey();
  return `${header('사진으로 칼로리 계산', { back: '#/diet' })}
  <main class="page wide2">
    <div class="col">
    ${url ? `<img class="photo" src="${url}" alt="고른 음식 사진">` : `<section class="card"><p class="muted">음식 전체가 나오게 위에서 비스듬히 찍어 주세요. 숟가락이나 손이 같이 나오면 양을 더 잘 맞혀요. 포장 음식은 영양성분표를 찍는 게 제일 정확해요.</p></section>`}
    <div class="row">
      <label class="btn ${url ? '' : 'red'} grow">${I.cam} ${url ? '다시 찍기' : '사진 찍기'}<input type="file" accept="image/*" capture="environment" data-bind="photo" hidden></label>
      <label class="btn grow">앨범에서 고르기<input type="file" accept="image/*" data-bind="photo" hidden></label>
    </div>
    ${url && !result ? `<section class="card stack">
      <label class="field"><span>설명 (선택)</span><input data-bind="photo-hint" value="${esc(photo.hint)}" placeholder="예: 밥은 반만 먹음, 곱빼기" maxlength="200"></label>
      ${busy ? '<p class="muted center"><span class="spin"></span> Claude가 사진을 보고 있어요…</p><button class="btn ghost block" data-act="photo-cancel">취소</button>'
    : key ? `<button class="btn red block" data-act="photo-analyze">칼로리 계산</button>`
      : `<button class="btn red block" data-act="photo-share">Claude 앱으로 보내기</button>
        <p class="muted small">보낼 곳에서 Claude를 고르고, 받은 답을 복사해 아래에 붙여넣으면 돼요. 앱에서 바로 계산하려면 <a class="link" href="#/settings">설정에서 API 키</a>를 연결하세요.</p>`}
    </section>` : ''}
    ${error ? `<p class="hint lv-warn">${esc(error)}</p>` : ''}
    </div>
    <div class="col">
    ${result ? `<section class="card">
      <h2>계산 결과</h2>
      ${result.items.length ? `<div class="ph-list">${result.items.map((it, i) => `<div class="ph-item">
        <div class="grow"><b>${esc(it.name)}</b>${it.low ? ' <span class="badge">확인 필요</span>' : ''}<small>${esc(it.amount)}</small>
          <small>단백질 ${fmt1(it.p * it.qty)}g · 탄수 ${fmt1(it.c * it.qty)}g · 지방 ${fmt1(it.f * it.qty)}g</small></div>
        <button class="icon-btn small" data-act="photo-remove" data-i="${i}" aria-label="빼기">${I.x}</button>
        <label class="ph-kcal"><input type="number" inputmode="numeric" min="0" data-bind="photo-kcal" data-i="${i}" value="${Math.round(it.kcal * it.qty)}" aria-label="칼로리"> kcal</label>
        <div class="ph-qty"><button class="btn small" data-act="photo-qty" data-i="${i}" data-n="-0.25" ${it.qty <= 0.25 ? 'disabled' : ''}>−</button><span>×${it.qty}</span><button class="btn small" data-act="photo-qty" data-i="${i}" data-n="0.25">+</button></div>
      </div>`).join('')}</div>
      <p class="ph-total">합계 <b>${Math.round(itemSum('kcal'))}</b> kcal · 단백질 <b>${fmt1(itemSum('p'))}</b>g</p>
      <button class="btn red block" data-act="photo-add">${fmtDate(dietDate || today())} 식단에 추가</button>` : '<p class="muted">사진에서 음식을 찾지 못했어요.</p>'}
      ${result.note ? `<p class="hint">${esc(result.note)}</p>` : ''}
      <p class="muted small">사진만 보고 추정한 값이라 실제와 꽤 다를 수 있어요. 특히 기름, 소스, 그릇에 가려진 양이 그래요. 많이 다르면 숫자를 고쳐 주세요.</p>
      ${url ? '<button class="btn ghost block" data-act="photo-redo">다시 계산</button>' : ''}
    </section>` : ''}
    ${!result && !busy ? `<section class="card stack">
      <h2>Claude 답 붙여넣기</h2>
      <p class="muted small">Claude 앱에서 받은 답을 복사해 넣으세요.</p>
      <textarea data-bind="photo-paste" rows="3" placeholder='{"items": …}'>${esc(photo.paste)}</textarea>
      <div class="row"><button class="btn grow" data-act="photo-paste">복사한 답 읽기</button><button class="btn ghost" data-act="photo-prompt">질문 복사</button></div>
    </section>` : ''}
    </div>
  </main>`;
};
function setPhoto(patch) {
  Object.assign(photo, patch);
  if (route.name === 'photo') render({ keepScroll: true });
}
function readReply(text) {
  try {
    setPhoto({ result: parseReply(text), error: '', paste: '' });
  } catch (e) {
    setPhoto({ error: e.message });
  }
}

// 분석
// 분석 탭: 증량 계획 (입력 → 칼로리·주당 증가량·목표 시기)
let planEdit = false;
function gainCard(s) {
  const p = s.profile;
  const g = gainPlan(s);
  const num = (name, label, v, extra = '') => `<label class="field grow"><span>${label}</span><input name="${name}" type="number" step="0.1" inputmode="decimal" value="${v ?? ''}" ${extra}></label>`;
  const form = `<form data-form="gain-profile" class="stack">
      <div class="chips"><label class="chip radio"><input type="radio" name="sex" value="male" ${p.sex === 'male' ? 'checked' : ''}>남성</label><label class="chip radio"><input type="radio" name="sex" value="female" ${p.sex === 'female' ? 'checked' : ''}>여성</label></div>
      <div class="row">${num('age', '나이', p.age, 'required')}${num('heightCm', '키 cm', p.heightCm, 'required')}</div>
      <div class="row">${num('weightKg', '현재 체중 kg', currentWeight(s), 'required')}${num('goalWeightKg', '목표 체중 kg', p.goalWeightKg, 'required')}</div>
      <label class="field"><span>활동량</span><select name="activity">${ACTIVITY.map((a) => `<option value="${a.v}" ${p.activity === a.v ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label class="field"><span>주당 운동 횟수 (세트 추천에 사용)</span><select name="gymDays">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${gymDays(s) === n ? 'selected' : ''}>주 ${n}회</option>`).join('')}</select></label>
      <button class="btn red block">계산하기</button>
    </form>`;
  if (!g) return `<section class="card"><h2>증량 계획</h2><p class="muted">입력하면 하루 칼로리와 주당 증량을 계산해요.</p>${form}</section>`;
  const stat = (label, value, sub) => `<div class="gstat"><span>${label}</span><b>${value}</b><small>${sub}</small></div>`;
  const goalText = !g.goal ? '목표 체중을 입력해 주세요'
    : g.left <= 0 ? '목표 체중에 도달했어요'
      : g.weeks ? `${fmtDate(g.doneDate)}쯤` : '칼로리를 더 올려야 늘어요';
  return `<section class="card">
      <div class="card-h"><h2>증량 계획</h2><button class="link" data-act="gain-edit">${planEdit ? '닫기' : '정보 수정'}</button></div>
      ${planEdit ? form : ''}
      <div class="gstats">
        ${stat('하루 칼로리', `${g.tg.kcal}kcal`, `유지 ${g.tg.tdee} ${g.surplus >= 0 ? '+' : ''}${g.surplus}`)}
        ${stat('주당 증량', `${g.perWeek.toFixed(2)}kg`, `한 달 약 ${(g.perWeek * 30 / 7).toFixed(1)}kg`)}
        ${stat('목표까지', g.weeks ? `약 ${g.weeks}주` : g.goal && g.left <= 0 ? '달성' : '-', goalText)}
        ${stat('BMI', g.bmiNow.v.toFixed(1), `${g.bmiNow.label}${g.bmiGoal ? ` → 목표 ${g.bmiGoal.v.toFixed(1)}` : ''}`)}
      </div>
      ${g.progress != null ? `<p class="muted small">시작 ${fmt1(g.start)}kg → 지금 ${fmt1(g.tg.weight)}kg → 목표 ${fmt1(g.goal)}kg (${Math.round(g.progress * 100)}%)</p><div class="mbar gbar"><i class="ok" style="width:${g.progress * 100}%"></i></div>` : ''}
      <h3>예상 일정표</h3>
      <table class="wtable"><thead><tr><th>시점</th><th>날짜</th><th>예상 체중</th><th>하루 kcal</th></tr></thead><tbody>
        ${g.rows.map((r) => `<tr><td>${r.week ? `${r.week}주 뒤` : '지금'}</td><td>${shortDate(r.date)}</td><td>${r.kg.toFixed(1)}kg</td><td>${r.kcal}</td></tr>`).join('')}
      </tbody></table>
      <p class="hint">예상은 잉여 7,700kcal ≈ 1kg으로 잡은 대략값이에요. 사람마다 달라서 아래 실제 기록을 보고 조정하세요. BMI는 근육이 많으면 높게 나와요.</p>
    </section>`;
}
function weightTable(s) {
  const rows = weeklyWeights(s);
  const judge = { slow: '느림', good: '적정', fast: '빠름' };
  return `<section class="card">
      <h2>체중 분석표</h2>
      ${rows.length ? `<table class="wtable"><thead><tr><th>주 시작</th><th>평균 체중</th><th>주당 변화</th><th>판정</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${shortDate(r.week)} <small>${r.n}회</small></td><td>${r.avg.toFixed(1)}kg</td><td>${r.diff == null ? '-' : `${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(2)}kg`}</td><td>${r.judge ? `<span class="judge ${r.judge}">${judge[r.judge]}</span>` : '-'}</td></tr>`).join('')}
      </tbody></table>
      <p class="legend">적정: 주당 체중의 0.25~0.75% 증가</p>` : '<p class="muted">체중을 기록하면 주별 표가 만들어져요.</p>'}
    </section>`;
}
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
  <main class="page wide2">
    <div class="col">
    <section class="card verdict lv-${an.level}">
      <h2>${esc(an.title)}</h2>
      <p>${esc(an.text)}</p>
      ${an.delta && tg ? `<button class="btn red block" data-act="apply-delta" data-d="${an.delta}">목표를 ${tg.kcal + an.delta}kcal로 바꾸기</button>` : ''}
    </section>
    ${gainCard(s)}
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
    ${weightTable(s)}
    </div>
    <div class="col">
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
      <div class="card-h"><h2>이번 주 부위별 세트</h2><a href="#/body/map" class="link">근육 지도 →</a></div>
      <div class="msets">${Object.entries(MUSCLES).map(([k, v]) => {
    const n = ms[k] || 0;
    return `<div class="mset"><span>${v}</span><div class="mbar"><i style="width:${Math.min(100, (n / 20) * 100)}%" class="${n >= 10 ? 'ok' : ''}"></i><em style="left:50%"></em></div><b>${fmt1(n)}</b></div>`;
  }).join('')}</div>
      <p class="legend">근육 성장 기준: 부위별 주 10~20세트 (가운데 선 = 10세트). 보조로 쓰인 부위는 0.5세트로 계산해요.</p>
    </section>
    </div>
  </main>`;
};

// 설정
views.settings = () => {
  const s = load();
  const p = s.profile;
  const tg = targets(s);
  const pref = (k, name, text) => `<button class="item" data-act="pref" data-k="${k}" role="switch" aria-checked="${s.prefs[k] !== false}"><div><b>${name}</b><small>${text}</small></div><i class="sw ${s.prefs[k] !== false ? 'on' : ''}"></i></button>`;
  return `${header('설정', { back: '#/home' })}
  <main class="page wide2">
    <div class="col">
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
    </div>
    <div class="col">
    <section class="card">
      <h2>쉬는 시간 타이머</h2>
      <div class="list">${pref('restAuto', '자동 시작', '세트를 완료하면 바로 시작해요')}${pref('restVibrate', '진동', '쉬는 시간이 끝나면 진동으로 알려요')}${pref('restSound', '소리', '짧은 알림음을 내요')}${pref('restNotify', '다른 앱을 볼 때도 알림', '알림 허용이 필요해요. 폰 절전 상태에 따라 늦을 수 있어요')}</div>
    </section>
    <form class="card stack" data-form="claude-key">
      <h2>Claude 연결 ${getKey() ? '<span class="badge red">연결됨</span>' : ''}</h2>
      <p class="muted">Claude API 키를 넣으면 사진 칼로리 계산과 AI 트레이너가 앱에서 바로 답해요. 키가 없어도 Claude 앱으로 보내는 방법은 쓸 수 있어요.</p>
      ${getKey() ? '<button type="button" class="btn ghost block danger" data-act="key-clear">키 지우기</button>' : `<input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…" required>
      <button class="btn block">연결</button>
      <ol class="cues small"><li><a class="link" href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">Claude Console</a>에 가입하고 크레딧을 충전해요.</li><li>API Keys에서 키를 만들어 복사해요.</li><li>월 사용 한도를 낮게 정해 두면 안전해요.</li></ol>
      <p class="muted small">Claude 구독(Pro·Max)과는 따로 결제돼요. 사진 한 장이나 질문 하나에 대략 수십 원에서 100원쯤이에요.</p>`}
      <p class="muted small">키는 이 폰에만 저장되고 백업 파일에는 들어가지 않아요. 남의 폰에는 넣지 마세요.</p>
    </form>
    <section class="card stack">
      <h2>백업</h2>
      <p class="muted">기록은 이 폰 안에만 저장돼요. 폰을 바꾸거나 브라우저 데이터를 지우기 전에 백업 파일을 저장해 두세요. 폰에서 넣은 영상 파일은 백업에 들어가지 않아요.</p>
      <button class="btn block" data-act="backup">백업 파일 저장</button>
      <label class="btn ghost block">백업 파일 불러오기<input type="file" accept="application/json,.json" data-bind="restore" hidden></label>
      <button class="btn ghost block danger" data-act="reset">모든 기록 지우기</button>
      ${!isStorageOk() ? '<p class="hint lv-warn">이 브라우저에서는 저장이 안 되고 있어요. 시크릿 모드라면 일반 모드로 열어 주세요.</p>' : ''}
    </section>
    <p class="muted center small">GAIN LAB · 기록은 기기 안에만 저장돼요. 사진 칼로리를 계산하거나 트레이너에게 질문을 보낼 때만 그 사진이나 기록 요약이 Claude로 전송돼요.</p>
    </div>
  </main>`;
};

// ---------- 라우터 ----------
const TABS = [
  ['home', '홈', I.home], ['library', '운동', I.lib], ['workout', '기록', I.log], ['diet', '식단', I.food], ['stats', '분석', I.stats],
];
const TAB_OF = { ex: 'library', routines: 'home', routine: 'home', settings: 'home', photo: 'diet', play: 'workout', done: 'workout', form: 'library', body: 'home', trainer: 'home' };
let route = { name: 'home', arg: null };
let shown = null; // 지금 화면에 그려져 있는 route

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  return { name: Object.hasOwn(views, name) ? name : 'home', arg: arg ? decodeURIComponent(arg) : null };
}

function render({ keepScroll = false } = {}) {
  const y = window.scrollY;
  const same = shown?.name === route.name && shown.arg === route.arg;
  if (same && keepScroll && app.keeps[route.name]?.(route.arg)) return;
  if (shown) app.leaves[shown.name]?.(shown.arg, route);
  if (shown && shown.name !== route.name) app.from = shown; // 바로 전에 보던 화면
  disposePlayer();
  shown = route;
  const active = TAB_OF[route.name] || route.name;
  $app.innerHTML = `<div class="view v-${route.name}">${views[route.name](route.arg)}</div>
    <nav class="tabbar">${TABS.map(([k, l, ic]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${ic}<span>${l}</span></a>`).join('')}</nav>`;
  app.mounts[route.name]?.(route.arg);
  if (keepScroll) window.scrollTo(0, y);
}
Object.defineProperty(app, 'route', { get: () => route });
app.render = render;

// 3D 시연 넣기. 화면이 바뀐 뒤에 늦게 도착하면 버림
function mountDemo(id, demo) {
  const el = document.getElementById(id);
  if (!demo || !el || !DEMOS[demo]) return;
  import('./demo/engine.js').then(({ DemoPlayer }) => {
    if (!el.isConnected) return;
    try {
      disposePlayer();
      player = new DemoPlayer(el, DEMOS[demo]);
      player.speed = demoSpeed;
      player.play();
    } catch (err) {
      el.innerHTML = '<p class="muted center pad">이 기기에서는 3D 시연을 표시할 수 없어요.</p>';
      console.error(err);
    }
  }).catch(() => { if (el.isConnected) el.innerHTML = '<p class="muted center pad">3D 시연을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>'; });
}
app.mountDemo = mountDemo;

window.addEventListener('hashchange', () => {
  route = parseRoute();
  render();
  window.scrollTo(0, 0);
});
subscribe(() => render({ keepScroll: true }));

// ---------- 동작 ----------
async function startWorkout(routineId) {
  const d = woDay();
  const r = load().routines.find((x) => x.id === routineId);
  const cur = workoutOn(load(), d);
  if (cur && r && cur.routineId !== r.id && !(await confirmBox(`${d === today() ? '오늘' : fmtDate(d)} 이미 '${cur.name}' 기록이 있어요. 이 루틴의 운동을 거기에 더할까요?`))) return;
  update((s) => {
    const wo = workoutOn(s, d);
    if (!wo) {
      s.workouts.push({ id: uid(), date: d, name: r ? r.name : '자유 운동', routineId: r?.id || null, ...(d === today() ? { startedAt: Date.now() } : {}), entries: r ? r.items.map(routineEntry) : [] });
    } else if (r && wo.routineId !== r.id) {
      const add = r.items.filter((i) => !wo.entries.some((e) => e.exId === i.exId));
      wo.entries.push(...add.map(routineEntry));
    }
  }, { silent: true });
  const next = r && d === workDay(load()) ? '#/play' : '#/workout';
  if (location.hash !== next) location.hash = next;
  else render();
}

const { actions, forms, inputs, changes } = app;
Object.assign(actions, {
  'start-routine': (el) => startWorkout(el.dataset.id),
  'start-empty': () => startWorkout(null),
  'routine-cat': (el) => { routineCat = el.dataset.v; render({ keepScroll: true }); },
  'routine-set-cat': (el) => update((s) => { s.routines.find((x) => x.id === route.arg).cat = el.dataset.v; }),
  'week-plan': async (el) => {
    const p = WEEK_PLANS.find((x) => x.id === el.dataset.id);
    const missing = Object.keys(p.days).filter((id) => !load().routines.some((r) => r.id === id));
    if (missing.length) return toast('이 계획에 쓰는 루틴 일부를 지우셨어요');
    if (!(await confirmBox(`${p.text}. 지금 정해 둔 요일을 이걸로 바꿀까요?`))) return;
    update((s) => { s.routines.forEach((r) => { r.days = [...(p.days[r.id] || [])]; }); });
    toast('요일을 정했어요');
  },
  'photo-analyze': async () => {
    const ctl = new AbortController();
    setPhoto({ busy: ctl, error: '' });
    const { blob } = photo;
    try {
      const result = await analyzePhoto(blob, photo.hint.trim(), ctl.signal);
      if (photo.busy !== ctl) return;
      setPhoto({ busy: null, result });
      if (route.name !== 'photo') toast('칼로리 계산이 끝났어요. 식단에서 확인하세요');
    } catch (e) {
      if (photo.busy === ctl) setPhoto({ busy: null, error: e.canceled ? '' : e.message });
    }
  },
  'photo-cancel': () => { photo.busy?.abort(); setPhoto({ busy: null }); },
  'photo-share': async () => {
    const text = sharePrompt(photo.hint.trim());
    const files = [new File([photo.blob], 'food.jpg', { type: 'image/jpeg' })];
    const copied = await copyText(text);
    if (!navigator.canShare?.({ files })) return setPhoto({ error: `이 브라우저에서는 바로 보낼 수 없어요. Claude 앱에 사진을 올리고 ${copied ? '복사해 둔 질문을 붙여넣어' : "아래 '질문 복사'를 눌러 붙여넣어"} 주세요.` });
    try {
      await navigator.share({ files, text });
      if (copied) toast('질문이 비어 있으면 붙여넣기 하세요');
    } catch (e) {
      if (e.name !== 'AbortError') setPhoto({ error: '보내지 못했어요. Claude 앱에서 사진을 직접 올려 주세요.' });
    }
  },
  'photo-prompt': async () => toast((await copyText(sharePrompt(photo.hint.trim()))) ? '질문을 복사했어요' : '복사하지 못했어요'),
  'photo-paste': async () => {
    let t = photo.paste.trim();
    if (!t) { try { t = await navigator.clipboard.readText(); } catch { /* 권한 없음 */ } }
    if (!t) return toast('Claude 답을 칸에 붙여넣어 주세요');
    readReply(t);
  },
  'photo-remove': (el) => { photo.result.items.splice(el.dataset.i, 1); setPhoto({}); },
  'photo-qty': (el) => {
    const it = photo.result.items[el.dataset.i];
    it.qty = Math.max(0.25, it.qty + Number(el.dataset.n));
    setPhoto({});
  },
  'photo-redo': () => setPhoto({ result: null, error: '' }),
  'photo-add': () => {
    const { items } = photo.result;
    const d = dietDate || today();
    update((s) => {
      items.forEach((i) => s.meals.push({ id: uid(), date: d, name: i.amount ? `${i.name} (${i.amount})` : i.name, qty: i.qty, kcal: i.kcal * i.qty, p: i.p * i.qty, c: i.c * i.qty, f: i.f * i.qty }));
    }, { silent: true });
    if (photo.url) URL.revokeObjectURL(photo.url);
    Object.assign(photo, { blob: null, url: '', hint: '', result: null, error: '' });
    location.hash = '#/diet';
    toast(`${items.length}개 음식을 추가했어요`);
  },
  'key-clear': async () => {
    if (!(await confirmBox('이 폰에서 API 키를 지울까요?'))) return;
    setKey('');
    render({ keepScroll: true });
  },
  filter: (el) => { libFilter[el.dataset.k] = el.dataset.v; render({ keepScroll: true }); },
  'demo-toggle': (el) => {
    if (!player) return;
    if (player.running) { player.pause(); el.textContent = '▶'; } else { player.play(); el.textContent = 'Ⅱ'; }
  },
  'demo-speed': (el) => {
    demoSpeed = Number(el.dataset.v);
    if (player) player.speed = demoSpeed;
    el.parentElement.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b === el);
      b.setAttribute('aria-pressed', b === el);
    });
  },
  'food-pick': (el) => { foodPick = el.dataset.id; showFoods(); },
  'food-unpick': () => { foodPick = null; showFoods(); },
  'food-qty': (el) => {
    document.querySelector('[data-bind="food-qty"]').value = el.dataset.v;
    showQty(el.dataset.v);
  },
  'food-manual': () => { quickName = foodQ.trim(); dietTab = 'quick'; render({ keepScroll: true }); },
  'add-to-today': (el) => {
    const d = workDay(load());
    update((s) => {
      let wo = workoutOn(s, d);
      if (!wo) { wo = { id: uid(), date: d, name: '자유 운동', routineId: null, entries: [] }; s.workouts.push(wo); }
      if (!wo.entries.some((e) => e.exId === el.dataset.id)) wo.entries.push(addedEntry(el.dataset.id));
    });
    woDate = null;
    toast('오늘 운동에 추가했어요');
  },
  'video-clear': () => update((s) => { delete s.videos[route.arg]; }),
  'clip-remove': async () => {
    const id = route.arg;
    if (!(await confirmBox('넣은 영상 파일을 지울까요? (갤러리의 원본은 남아요)'))) return;
    await removeClip(id).catch(() => {});
    update((s) => { delete s.clips[id]; });
  },
  'wo-day': (el) => {
    const d = addDays(woDay(), Number(el.dataset.n));
    woDate = d > today() ? today() : d;
    render();
  },
  'wo-delete': async () => {
    if (!(await confirmBox('이 날의 운동 기록을 삭제할까요?'))) return;
    const d = woDay();
    update((s) => { s.workouts = s.workouts.filter((w) => w.date !== d); });
  },
  'set-done': (el) => {
    const d = woDay();
    const [ei, si] = [Number(el.dataset.ei), Number(el.dataset.si)];
    update((s) => completeSet(s, workoutOn(s, d), ei, si));
    const wo = workoutOn(load(), d);
    if (d === workDay(load()) && wo.entries[ei].sets[si].done && remaining(wo)) app.restAfter(wo, ei);
  },
  'set-add': (el) => update((s) => {
    const e = workoutOn(s, woDay()).entries[el.dataset.ei];
    const last = e.sets[e.sets.length - 1];
    e.sets.push({ w: last?.w ?? '', r: last?.r ?? '', done: false });
  }),
  'set-remove': (el) => update((s) => { workoutOn(s, woDay()).entries[el.dataset.ei].sets.pop(); }),
  'ex-remove': async (el) => {
    if (!(await confirmBox('이 운동을 오늘 기록에서 뺄까요?'))) return;
    update((s) => { workoutOn(s, woDay()).entries.splice(el.dataset.ei, 1); });
  },
  'routine-new': () => {
    const id = uid();
    update((s) => { s.routines.push({ id, name: '새 루틴', cat: routineCat === 'all' ? 'full' : routineCat, days: [], items: [] }); }, { silent: true });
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
  'auto-sets': () => update((s) => { s.profile.autoSets = s.profile.autoSets === false; }),
  'gain-edit': () => { planEdit = !planEdit; render({ keepScroll: true }); },
  'plan-toggle': () => { planOpen = !planOpen; render({ keepScroll: true }); },
  'plan-next': (el) => { planShift[el.dataset.v] = (planShift[el.dataset.v] || 0) + 1; render({ keepScroll: true }); },
  'plan-add': (el) => {
    const d = dietDate || today();
    const meal = planFor(targets(load()), d).find((m) => m.id === el.dataset.v);
    update((s) => {
      meal.items.forEach((it) => s.meals.push({ id: uid(), date: d, name: `${it.name} (${it.unit})`, qty: it.qty, kcal: it.kcal, p: it.p, c: it.c, f: it.f }));
    });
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
    await Promise.all([clearClips(), ...app.resets.map((fn) => fn())].map((x) => Promise.resolve(x).catch(() => {})));
    toast('모두 지웠어요');
  },
  pref: async (el) => {
    const k = el.dataset.k;
    const on = load().prefs[k] !== false && load().prefs[k] !== undefined ? !load().prefs[k] : true;
    if (k === 'restNotify' && on && !(await askNotify())) return toast('알림이 막혀 있어요. 폰 설정에서 이 앱의 알림을 켜 주세요');
    update((s) => { s.prefs[k] = on; });
  },
});

$app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  ev.preventDefault();
  actions[el.dataset.act]?.(el);
});

Object.assign(forms, {
  weight: (f) => {
    const kg = parseFloat(f.kg.value);
    if (!(kg > 20 && kg < 300)) return toast('체중을 확인해 주세요');
    update((s) => {
      s.weights = s.weights.filter((w) => w.date !== today());
      s.weights.push({ date: today(), kg });
    });
    toast(`${kg}kg 기록했어요`);
    app.cheerGrowth();
  },
  video: (f) => {
    const url = f.url.value.trim();
    if (url && !youtubeId(url) && !instaPost(url)) return toast(url.includes('instagram.com') ? '게시물을 열고 "링크 복사"한 주소를 넣어 주세요' : '유튜브나 인스타 링크를 확인해 주세요');
    update((s) => { if (url) s.videos[route.arg] = url; else delete s.videos[route.arg]; });
    toast(url ? '영상을 저장했어요' : '영상 링크를 지웠어요');
  },
  'meal-preset': (f) => {
    const food = allFoods(load()).find((x) => x.id === f.food.value);
    const qty = parseFloat(f.qty.value) || 1;
    if (!food || !(qty > 0 && qty <= 50)) return toast('수량을 확인해 주세요');
    foodPick = null;
    foodQ = '';
    toast(`${food.name} ${Math.round(food.kcal * qty)}kcal 추가했어요`);
    update((st) => {
      st.meals.push({
        id: uid(), date: dietDate || today(), name: `${food.name} (${food.unit})`, qty,
        kcal: food.kcal * qty, p: food.p * qty, c: (food.c || 0) * qty, f: (food.f || 0) * qty,
      });
    });
  },
  'meal-quick': (f) => {
    quickName = '';
    update((st) => {
      st.meals.push({
        id: uid(), date: dietDate || today(), name: f.name.value.trim(), qty: 1,
        kcal: Number(f.kcal.value) || 0, p: Number(f.p.value) || 0, c: Number(f.c.value) || 0, f: Number(f.f.value) || 0,
      });
    });
  },
  'claude-key': (f) => {
    const k = f.key.value.trim();
    if (!/^sk-ant-[\w-]{20,}$/.test(k)) return toast('sk-ant- 로 시작하는 키 전체를 넣어 주세요');
    try { setKey(k); } catch { return toast('이 브라우저에 저장할 수 없어요'); }
    render({ keepScroll: true });
    toast('연결했어요');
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
  'gain-profile': (f) => {
    const fd = new FormData(f);
    const v = (k) => parseFloat(fd.get(k));
    const [age, heightCm, kg, goal] = [v('age'), v('heightCm'), v('weightKg'), v('goalWeightKg')];
    if (!(age >= 10 && age <= 100 && heightCm >= 100 && heightCm <= 250 && kg > 20 && kg < 300 && goal > 20 && goal < 300)) return toast('입력한 값을 확인해 주세요');
    planEdit = false;
    update((s) => {
      const changed = currentWeight(s) !== kg;
      Object.assign(s.profile, { sex: fd.get('sex') || 'male', age: Math.round(age), heightCm, weightKg: kg, goalWeightKg: goal, activity: v('activity'), gymDays: v('gymDays') });
      if (changed || !s.weights.length) {
        s.weights = s.weights.filter((w) => w.date !== today());
        s.weights.push({ date: today(), kg });
      }
    });
    toast('계산했어요');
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
});

$app.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-form]');
  if (!f) return;
  ev.preventDefault();
  forms[f.dataset.form]?.(f);
});

$app.addEventListener('input', (ev) => {
  const el = ev.target;
  const b = el.dataset.bind;
  if (inputs[b]) {
    inputs[b](el);
  } else if (b === 'set') {
    // 입력 중에는 화면을 다시 그리지 않고 저장만
    update((s) => {
      workoutOn(s, woDay()).entries[el.dataset.ei].sets[el.dataset.si][el.dataset.f] = el.value;
    }, { silent: true });
  } else if (b === 'lib-q') {
    libFilter.q = el.value;
    document.getElementById('lib-list').innerHTML = libItems(load());
  } else if (b === 'food-q') {
    foodQ = el.value;
    foodPick = null;
    showFoods();
  } else if (b === 'food-qty') {
    showQty(el.value);
  } else if (b === 'routine-name') {
    update((s) => { s.routines.find((x) => x.id === route.arg).name = el.value; }, { silent: true });
  } else if (b === 'ritem') {
    update((s) => {
      const it = s.routines.find((x) => x.id === route.arg).items[el.dataset.i];
      it[el.dataset.f] = el.dataset.f === 'sets' ? Math.max(1, parseInt(el.value, 10) || 1) : el.value;
      if (el.dataset.f === 'sets') it.custom = true; // 직접 고친 세트 수는 추천이 덮어쓰지 않음
    }, { silent: true });
  } else if (b === 'photo-hint') {
    photo.hint = el.value;
  } else if (b === 'photo-paste') {
    photo.paste = el.value;
  } else if (b === 'range') {
    const out = document.querySelector(`[data-out="${el.dataset.out}"]:not(input)`);
    if (out) out.textContent = el.value;
  }
});

$app.addEventListener('change', async (ev) => {
  const el = ev.target;
  const b = el.dataset.bind;
  if (changes[b]) {
    changes[b](el);
  } else if (b === 'ex-add' && el.value) {
    const id = el.value;
    update((s) => {
      const wo = workoutOn(s, woDay());
      if (!wo.entries.some((e) => e.exId === id)) wo.entries.push(addedEntry(id));
    });
  } else if (b === 'ritem-add' && el.value) {
    const id = el.value;
    update((s) => { s.routines.find((x) => x.id === route.arg).items.push({ exId: id, sets: 3, reps: '8-12', rest: 90 }); });
  } else if (b === 'photo' && el.files[0]) {
    try {
      const blob = await shrink(el.files[0]);
      photo.busy?.abort();
      if (photo.url) URL.revokeObjectURL(photo.url);
      setPhoto({ blob, url: URL.createObjectURL(blob), result: null, error: '', busy: null });
    } catch {
      setPhoto({ error: '이 사진은 열 수 없어요. 다른 사진으로 해 주세요.' });
    }
  } else if (b === 'photo-kcal') {
    // 칼로리를 고치면 영양소도 같은 비율로
    const it = photo.result.items[el.dataset.i];
    const v = Math.max(0, Math.min(10000, Number(el.value) || 0)) / it.qty;
    const k = it.kcal ? v / it.kcal : 1;
    Object.assign(it, { kcal: v, p: it.p * k, c: it.c * k, f: it.f * k });
    setPhoto({});
  } else if (b === 'clip' && el.files[0]) {
    const file = el.files[0];
    const id = route.arg;
    if (!file.type.startsWith('video/')) return toast('영상 파일을 골라 주세요');
    if (file.size > 300 * 1024 * 1024) return toast('300MB보다 작은 영상을 골라 주세요');
    try {
      await saveClip(id, file);
    } catch {
      return toast('저장 공간이 부족해서 넣지 못했어요');
    }
    requestPersist();
    update((s) => { s.clips[id] = { name: file.name, size: file.size, at: Date.now() }; });
    toast('영상을 넣었어요');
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
[play, body, photos, scan, formCheck, trainer].forEach((f) => f.register(app));
load();
route = parseRoute();
render();
requestPersist();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const updating = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updating || document.querySelector('.new-ver')) return;
    const b = document.createElement('button');
    b.className = 'new-ver';
    b.textContent = '새 버전이 준비됐어요 · 눌러서 새로고침';
    b.addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  });
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
