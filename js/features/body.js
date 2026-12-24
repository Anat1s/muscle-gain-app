// 내 몸 화면(#/body/<탭>): 근육 지도, 몸 성장. 몸 사진·체형 분석 탭은 scan.js 가 등록
import { load, update } from '../store.js';
import { MUSCLE_KO } from '../demo/muscles.js';
import { RANGES, FULL_SETS, mapCounts, mapLevels, leastUsed, exercisesFor, growth } from '../body-state.js';
import { esc, fmt1, fmtDate, I, exPic, header, toast } from '../ui.js';

export function register(app) {
  const tabs = (app.bodyTabs = {}); // 이름 → {label, html(), mount(), keep(), leave()}
  let viewer = null;
  let range = 'week';
  let picked = null;
  let shape = 'now'; // 몸 성장에서 보고 있는 모양

  const stage = (extra) => `<div class="col stick"><div class="body-stage ${extra ? 'with-tip' : ''}"><div id="body-canvas" class="body-canvas"></div>${extra}
      <div class="body-face"><button class="btn small" data-act="body-face" data-v="0.35">앞</button><button class="btn small" data-act="body-face" data-v="3.45">뒤</button></div></div></div>`;

  app.views.body = (arg) => {
    const key = tabs[arg] ? arg : 'map';
    return `${header('내 몸', { back: '#/home' })}
    <main class="page wide2 body-page">
      <nav class="tabs full">${Object.entries(tabs).map(([k, t]) => `<a class="${k === key ? 'on' : ''}" href="#/body/${k}">${t.label}</a>`).join('')}</nav>
      ${tabs[key].html()}
    </main>`;
  };
  const cur = (arg) => tabs[arg] || tabs.map;
  app.mounts.body = (arg) => cur(arg).mount?.();
  app.keeps.body = (arg) => cur(arg).keep?.() ?? false;
  app.leaves.body = (arg, next) => { cur(arg).leave?.(next); viewer?.dispose(); viewer = null; };

  function openViewer(opt, onReady) {
    const el = document.getElementById('body-canvas');
    if (!el) return;
    import('../demo/body-viewer.js').then(({ BodyViewer }) => {
      if (!el.isConnected) return;
      viewer?.dispose();
      viewer = new BodyViewer(el, opt);
      onReady(viewer);
    }).catch((e) => { console.error(e); if (el.isConnected) el.innerHTML = '<p class="muted center pad">이 기기에서는 3D 화면을 표시할 수 없어요.</p>'; });
  }

  // ---------- 근육 지도 ----------
  const setsWord = (n) => `${fmt1(n)}세트`;
  function lastDay(state, muscle) {
    const ids = new Set(exercisesFor(muscle).main.map((e) => e.id));
    return state.workouts.filter((w) => w.entries.some((e) => ids.has(e.exId) && e.sets.some((x) => x.done))).reduce((d, w) => (w.date > d ? w.date : d), '');
  }
  function pickedCard(s, counts) {
    if (!picked) return '';
    const n = counts[picked] || 0;
    const { main, sub } = exercisesFor(picked);
    const last = lastDay(s, picked);
    const word = range === 'month' ? `일주일 평균 ${setsWord(n)}` : `${RANGES[range][0]} ${setsWord(n)}`;
    return `<section class="card picked"><div class="card-h"><h2>${MUSCLE_KO[picked]}</h2><button class="icon-btn small" data-act="body-unpick" aria-label="닫기">${I.x}</button></div>
        <p class="muted">${word}${last ? ` · 마지막으로 한 날 ${fmtDate(last)}` : ''}</p>
        ${main.length || sub.length ? `<div class="list">${[...main.map((e) => [e, '주로 써요']), ...sub.map((e) => [e, '같이 써요'])].slice(0, 6).map(([e, t]) => `<a class="item" href="#/ex/${e.id}">${exPic(e.id)}<div class="grow"><b>${esc(e.name)}</b><small>${esc(e.equip)} · ${t}</small></div>${I.play}</a>`).join('')}</div>`
    : '<p class="muted small">이 근육만 따로 하는 운동은 앱에 없어요. 걷기와 하체 운동에서 자연스럽게 쓰여요.</p>'}</section>`;
  }
  function mapSide() {
    const s = load();
    const counts = mapCounts(s, range);
    const used = Object.keys(counts).filter((k) => counts[k] > 0).sort((a, b) => counts[b] - counts[a]);
    const least = leastUsed(counts);
    return `<div class="chips">${Object.entries(RANGES).map(([k, [label]]) => `<button class="chip ${range === k ? 'on' : ''}" data-act="body-range" data-v="${k}">${label}</button>`).join('')}</div>
      <div class="map-legend"><span>0</span><i></i><span>${FULL_SETS}세트 이상${range === 'month' ? ' (일주일 평균)' : ''}</span></div>
      ${pickedCard(s, counts)}
      ${used.length ? `<section class="card"><h2>많이 쓴 근육</h2><div class="msets">${used.slice(0, 6).map((k) => `<button class="mset" data-act="body-pick" data-id="${k}"><span>${MUSCLE_KO[k]}</span><div class="mbar"><i class="ok" style="width:${Math.min(100, (counts[k] / FULL_SETS) * 100)}%"></i></div><b>${fmt1(counts[k])}</b></button>`).join('')}</div>
        <p class="legend">주로 쓰는 근육은 1세트, 같이 쓰는 근육은 0.5세트로 세요.</p></section>` : `<section class="card"><p class="muted">${RANGES[range][0]} 완료한 세트가 없어서 모두 회색이에요. 운동을 기록하면 쓴 만큼 초록색으로 진해져요.</p><a class="btn red block" href="#/workout">운동 기록하기</a></section>`}
      <section class="card"><h2>덜 쓴 근육</h2><div class="list">${least.map((k) => {
    const ex = exercisesFor(k).main[0];
    return `<div class="item"><button class="grow" data-act="body-pick" data-id="${k}"><b>${MUSCLE_KO[k]}</b><small>${setsWord(counts[k] || 0)} · 추천 ${esc(ex.name)}</small></button><a class="link" href="#/ex/${ex.id}">보기</a></div>`;
  }).join('')}</div>
        <p class="hint">일주일에 근육마다 4세트부터 효과가 나고, 10세트쯤이면 충분해요. 한 번에 다 채우려고 무리하지 않아도 돼요.</p></section>`;
  }
  const showMap = () => {
    const box = document.getElementById('body-side');
    if (box) box.innerHTML = mapSide();
    viewer?.setLevels(mapLevels(mapCounts(load(), range)));
  };
  const choose = (id, { onBody = false } = {}) => {
    picked = id;
    const box = document.getElementById('body-side');
    if (box) box.innerHTML = mapSide();
    if (id && !onBody) viewer?.pick(id);
    document.getElementById('body-tip')?.replaceWith(document.createRange().createContextualFragment(tip()).firstChild);
  };
  // 누른 근육 이름은 몸 바로 아래에 바로 보여 주고, 더 누르면 운동 목록으로
  const tip = () => (picked
    ? `<button id="body-tip" class="body-tip on" data-act="body-more"><b>${MUSCLE_KO[picked]}</b> ${setsWord(mapCounts(load(), range)[picked] || 0)} · 운동 보기</button>`
    : '<p id="body-tip" class="body-tip">옆으로 밀면 돌아가고, 누르면 근육 이름이 나와요</p>');
  tabs.map = {
    label: '근육 지도',
    html: () => `${stage(tip())}<div class="col" id="body-side">${mapSide()}</div>`,
    mount: () => openViewer({ plain: true, onPick: (id) => choose(id, { onBody: true }) }, (v) => v.setLevels(mapLevels(mapCounts(load(), range)))),
    keep: () => { if (!document.getElementById('body-side')) return false; showMap(); return true; },
  };
  Object.assign(app.actions, {
    'body-face': (el) => viewer?.face(Number(el.dataset.v)),
    'body-range': (el) => { range = el.dataset.v; showMap(); choose(picked, { onBody: true }); },
    'body-more': () => document.querySelector('.picked')?.scrollIntoView({ block: innerWidth < 800 ? 'center' : 'nearest', behavior: 'smooth' }),
    'body-pick': (el) => choose(el.dataset.id),
    'body-unpick': () => choose(null),
    'body-today': () => { range = 'today'; picked = null; location.hash = '#/body/map'; },
  });

  // ---------- 몸 성장 ----------
  const pct = (v) => `${Math.round(v * 100)}%`;
  function growSide(g) {
    const left = g.goal - g.now;
    const step = Math.min(g.goal, Math.floor(g.now) + 1); // 다음 1kg
    const chip = (k, label, kg) => `<button class="shape ${shape === k ? 'on' : ''}" data-act="body-shape" data-v="${k}"><small>${label}</small><b>${fmt1(kg)}kg</b></button>`;
    return `<section class="card"><div class="shapes">${chip('start', '시작', g.start)}${chip('now', '지금', g.now)}${chip('goal', '목표', g.goal)}</div>
        <input type="range" class="grow-range" min="0" max="100" value="${Math.round((shape === 'start' ? 0 : shape === 'goal' ? 1 : g.progress) * 100)}" data-bind="body-grow" aria-label="몸 변화 미리보기">
        <p class="big center">${g.progress >= 1 ? '목표에 도착했어요!' : `목표까지 ${pct(g.progress)} 왔어요`}</p>
        <p class="muted center">${g.now > g.start ? `시작보다 +${fmt1(g.now - g.start)}kg` : '아직 시작 체중 그대로예요'}${left > 0 ? ` · 앞으로 ${fmt1(left)}kg` : ''}</p>
        ${left > 0 ? `<p class="hint lv-good">다음 목표는 <b>${fmt1(step)}kg</b>이에요. ${fmt1(Math.max(0.1, step - g.now))}kg만 더 늘면 마네킹도 한 단계 커져요.${g.doneDate ? ` 지금 계획대로면 ${fmtDate(g.doneDate)}쯤 목표 체중이에요.` : ''}</p>` : ''}
      </section>
      <section class="card"><h2>오늘 체중</h2><form class="inline-form" data-form="weight"><input name="kg" type="number" step="0.1" inputmode="decimal" placeholder="오늘 체중 kg" required><button class="btn red">기록</button></form>
        <p class="legend">체중을 기록할 때마다 마네킹이 조금씩 자라요. 내 몸을 그대로 본뜬 모양은 아니고, 시작 체중에서 목표 체중까지 온 만큼 근육을 붙여서 보여 줘요.</p></section>
      <a class="btn ghost block" href="#/stats">체중 분석 보기</a>`;
  }
  tabs.grow = {
    label: '몸 성장',
    html: () => {
      const g = growth(load());
      if (!g) {
        return `<section class="card full"><h2>목표 체중이 필요해요</h2><p class="muted">키, 지금 체중, 지금보다 높은 목표 체중을 넣으면 마네킹이 시작 모습에서 목표 모습으로 자라요.</p><a class="btn red block" href="#/stats">입력하러 가기</a></section>`;
      }
      return `${stage('')}<div class="col" id="body-side">${growSide(g)}</div>`;
    },
    mount: () => {
      const g = growth(load());
      if (!g) return;
      shape = 'now';
      // 처음 모습에서 지금 모습으로 자라는 것부터 보여 줌
      openViewer({ slim: true, spin: false }, (v) => {
        v.setSlim(g.slim.start);
        v.ready.then(() => setTimeout(() => v.setSlim(growth(load())?.slim.now ?? 0, { animate: true }), 500));
      });
    },
    keep: () => {
      const g = growth(load());
      const box = document.getElementById('body-side');
      if (!g || !box) return false;
      shape = 'now';
      box.innerHTML = growSide(g);
      viewer?.setSlim(g.slim.now, { animate: true });
      return true;
    },
  };
  app.actions['body-shape'] = (el) => {
    const g = growth(load());
    shape = el.dataset.v;
    document.getElementById('body-side').innerHTML = growSide(g);
    viewer?.setSlim(g.slim[shape], { animate: true });
  };
  app.inputs['body-grow'] = (el) => {
    const g = growth(load());
    const t = Number(el.value) / 100;
    viewer?.setSlim(g.slim.start + (g.slim.goal - g.slim.start) * t);
    document.querySelectorAll('.shape').forEach((b) => b.classList.remove('on'));
  };
  // 목표까지 25%씩 지날 때 한 번 축하
  app.cheerGrowth = () => {
    const g = growth(load());
    if (!g) return;
    const stageNow = Math.floor(g.progress * 4 + 1e-9);
    const before = load().prefs.growStage ?? 0;
    if (stageNow === before) return;
    update((s) => { s.prefs.growStage = stageNow; }, { silent: true });
    if (stageNow > before) setTimeout(() => toast(stageNow >= 4 ? '목표 체중에 도착했어요! 정말 대단해요' : `목표의 ${stageNow * 25}%를 넘었어요! 마네킹이 자랐어요`), 2400);
  };
}
