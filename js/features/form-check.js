// 운동 자세 체크(#/form, #/form/<운동>, #/form/<운동>/result)
// 폰을 세워 두고 운동하면 횟수를 세고 고칠 점을 말해 주고, 끝나면 틀린 장면에 바른 자리를 겹쳐 보여 줌
import { load, update, uid, today } from '../store.js';
import { EXERCISES, EX_BY_ID, MUSCLES } from '../data/exercises.js';
import { DEMOS } from '../demo/demos.js';
import { esc, fmtDate, I, exPic, header, toast, busy, confirmBox } from '../ui.js';
import { tone } from '../sound.js';
import { workoutOn, workDay, routineForDay, completeSet, remaining } from '../workout.js';
import { analyzeForm, specOf } from '../pose/form.js';
import { CHECKS, wordsOf } from '../pose/form-rules.js';
import { drawBody } from '../pose/form-view.js';
import { LiveCoach, doneFrames, probeTimes, syncOffset, viewsOf } from '../pose/form-live.js';
import { backCurve, backMoments } from '../pose/back.js';
import { Replay, viewBox } from '../pose/replay.js';
import { makeSync } from '../pose/sync.js';
import { J } from '../pose/joints.js';
import { eachFrame, openVideo, sampleVideo, seek, pickFiles, hasCamera } from '../pose/camera.js';
import { readyPose } from '../pose/shot.js';
import { Stage } from '../pose/stage.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const SIDE_KO = { side: '옆에서', front: '앞에서', back: '뒤에서' };
// 누워서 하는 운동은 폰을 가로로 눕혀야 몸이 크게 나옴
const LYING = new Set(['bench-press', 'db-bench', 'db-fly', 'close-grip-bench', 'push-up', 'plank', 'hip-thrust', 'skull-crusher', 'leg-curl', 'back-extension', 'neck-flexion', 'neck-extension', 'turkish-getup',
  'glute-bridge', 'superman', 'pike-push-up', 'diamond-push-up', 'hindu-push-up', 'side-plank', 'mountain-climber', 'sprawl']);
const LONGEST = 150; // 고른 영상에서 볼 길이(초)
const SPEEDS = [0.25, 0.5, 1];
const uniq = (a) => [...new Set(a)];

export const scoreText = (r) => (r.unit === '초'
  ? `${Math.round(r.total)}초 중 ${Math.round(r.good)}초 좋았어요`
  : r.total === r.good ? `${r.total}번 모두 좋았어요` : r.good ? `${r.total}번 중 ${r.good}번 좋았어요` : `${r.total}번 모두 고칠 점이 있어요`);

export function register(app) {
  let cur = null; // 보고 있는 결과 { exId, id, res, video, url, blob, source, rec }
  let want = null; // 찍을 방향
  let query = '';
  let speed = 1;
  let pair = null; // 3D 를 나란히 볼지 (null: 넓은 화면에서만)
  let replay = null;
  let guide = null;
  let dragging = false;

  const sideOf = (id) => { const v = viewsOf(id); return v[want] ? want : specOf(id)?.view || 'side'; };
  const onResult = () => !!cur && cur.exId === app.route.arg && location.hash.endsWith('/result');
  const open = (hash) => { if (location.hash === hash) { app.render(); scrollTo(0, 0); } else location.hash = hash; };
  const wide = () => innerWidth >= 800;
  const paired = () => pair ?? wide();
  function forget() {
    if (!cur) return;
    if (cur.video) { cur.video.removeAttribute('src'); cur.video.load(); }
    if (cur.url) URL.revokeObjectURL(cur.url);
    cur = null;
  }

  // ---------- 운동 고르기 ----------
  function item(e, s) {
    const last = [...s.forms].reverse().find((f) => f.exId === e.id);
    const sp = specOf(e.id);
    return `<a class="item" href="#/form/${e.id}">${exPic(e.id, true)}<div class="grow"><b>${esc(e.name)}</b><small>${last ? `${fmtDate(last.date)} · ${scoreText(last)}` : sp?.none ? '뼈대를 보며 직접 확인' : `${Object.keys(viewsOf(e.id)).map((v) => SIDE_KO[v]).join(' · ')} 찍어요`}</small></div>${I.play}</a>`;
  }
  function groups(s) {
    const hit = (e) => `${e.name} ${e.en} ${e.equip}`.toLowerCase().includes(query.toLowerCase());
    if (query) return `<section class="card"><div class="list grid">${EXERCISES.filter(hit).map((e) => item(e, s)).join('') || '<p class="muted center">찾는 운동이 없어요</p>'}</div></section>`;
    const now = uniq((workoutOn(s, workDay(s))?.entries || routineForDay(s, today())?.items || []).map((x) => x.exId)).map((id) => EX_BY_ID[id]).filter(Boolean);
    const by = {};
    for (const e of EXERCISES) (by[e.muscles[0]] ||= []).push(e);
    const box = (title, l) => (l.length ? `<section class="card"><h2>${title}</h2><div class="list grid">${l.map((e) => item(e, s)).join('')}</div></section>` : '');
    return box('오늘 하는 운동', now) + Object.entries(MUSCLES).map(([k, name]) => box(name, by[k] || [])).join('');
  }
  function listHtml() {
    const s = load();
    const past = [...s.forms].reverse().slice(0, 5);
    return `${header('자세 체크', { back: '#/home' })}
      <main class="page full-w">
        <section class="card fintro"><h2>내 자세가 맞는지 확인해요</h2><p class="muted">폰을 세워 두고 운동하면 횟수를 세면서 고칠 점을 말로 알려 줘요. 끝나면 틀린 장면에 바른 자세를 겹쳐서 보여 드려요. 영상은 이 폰 안에서만 봐요.</p></section>
        ${past.length ? `<section class="card"><h2>지난 기록</h2><div class="list grid">${past.map(pastItem).join('')}</div></section>` : ''}
        <input class="search" data-bind="form-q" placeholder="어떤 운동을 찍을까요?" value="${esc(query)}">
        <div id="form-list" class="fgroups">${groups(s)}</div>
      </main>`;
  }
  const pastItem = (r) => `<button class="item" data-act="form-open" data-id="${r.id}">${EX_BY_ID[r.exId] ? exPic(r.exId) : ''}<div class="grow"><b>${esc(EX_BY_ID[r.exId]?.name || r.exId)}</b><small>${fmtDate(r.date)} · ${scoreText(r)}</small>${r.issues.length ? `<small>${r.issues.map((x) => esc(x.name)).join(', ')}</small>` : ''}</div>${I.play}</button>`;

  // ---------- 찍기 전 안내 ----------
  function guideHtml(id) {
    const e = EX_BY_ID[id];
    const spec = specOf(id);
    const s = load();
    const views = viewsOf(id);
    const side = sideOf(id);
    const past = s.forms.filter((f) => f.exId === id).slice(-8);
    const from = app.from?.name;
    const back = from === 'play' ? '#/play' : from === 'ex' && app.from.arg === id ? `#/ex/${id}` : '#/form';
    const step = (b, t) => `<li><b>${b}</b><span>${t}</span></li>`;
    const home = e.equip === '맨몸'; // 집에는 벤치가 없을 수 있음
    return `${header(e.name, { back })}
      <main class="page wide2">
        <div class="col stick"><section class="card fguide"><div class="card-h"><h2>이렇게 찍히면 돼요</h2>${Object.keys(views).length > 1 ? `<div class="seg">${['side', 'front'].map((v) => `<button class="${v === side ? 'on' : ''}" data-act="form-side" data-v="${v}">${SIDE_KO[v]}</button>`).join('')}</div>` : ''}</div>
          <div class="fphone ${LYING.has(id) ? 'flat' : ''}"><div id="form-guide"></div></div></section></div>
        <div class="col">
          <section class="card">
            ${hasCamera() ? `<button class="btn red block huge" data-act="form-live">${I.cam} 지금 찍으면서 하기</button>` : ''}
            <button class="btn ghost block" data-act="form-file">찍어 둔 영상 고르기</button>
            ${spec?.none ? `<p class="hint">${esc(spec.none)} 대신 뼈대를 그려서 느리게 돌려 볼 수 있어요.</p>` : ''}</section>
          <section class="card"><h2>폰 놓는 법</h2><ol class="howto">
            ${LYING.has(id) ? step('폰을 가로로 눕혀 세워 두세요.', home ? '바닥에 두고 물병이나 책에 기대면 돼요.' : '벤치나 가방에 기대면 돼요. 바닥에서 하면 바닥에 두세요.') : step('폰을 허리 높이에 세워 두세요.', home ? '의자나 책상에 올리고, 똑바로 세워 주세요.' : '벤치나 덤벨 걸이에 기대고, 똑바로 세워 주세요.')}
            ${spec?.turn && side === 'side' ? step('머리 쪽 대각선에 두세요.', '바로 옆에서 찍으면 원판이 손과 몸을 가려요. 2~3m 떨어져서 온몸이 다 나오게요.') : step(spec?.only ? '가슴이 폰을 보게 옆으로 누우세요.' : side === 'side' ? '내 옆모습이 보이게 두세요.' : '내 앞모습이 보이게 두세요.', '2~3m 떨어져서 머리부터 발끝까지 다 나오게요.')}
            ${step('화면에 나 혼자만 나오게 해 주세요.', '뒤에 다른 사람이 있으면 헷갈릴 수 있어요.')}</ol></section>
          ${views[side] ? `<section class="card"><h2>${SIDE_KO[side]} 찍으면 보는 것</h2><div class="chips">${views[side].map((n) => `<span class="chip static">${esc(n)}</span>`).join('')}</div></section>` : `<section class="card"><h2>이런 걸 확인해 보세요</h2><ol class="cues">${e.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></section>`}
          ${past.length ? `<section class="card"><h2>지난 기록</h2>${past.length > 1 ? `<div class="fbars" aria-hidden="true">${past.map((r) => { const v = r.total ? r.good / r.total : 0; return `<div><i style="height:${Math.max(6, v * 100)}%"></i><small>${Math.round(v * 100)}</small></div>`; }).join('')}</div>` : ''}<div class="list">${[...past].reverse().map(pastItem).join('')}</div></section>` : ''}
        </div>
      </main>`;
  }

  // ---------- 결과 ----------
  // 저장된 기록도 같은 모양으로 읽음
  const summary = () => (cur.res ? { ...cur.res, date: today() } : cur.rec);
  function note(r) {
    if (!r.total && specOf(r.exId ?? cur.exId)?.turn) return ['횟수를 세지 못했어요', '원판이 손과 몸을 가렸을 수 있어요. 머리 쪽 대각선에서 온몸이 다 나오게 다시 찍어 보세요.'];
    if (!r.total) return ['횟수를 세지 못했어요', '온몸이 다 나왔는지, 고른 운동이 맞는지 확인해 주세요. 옷이 너무 헐렁하거나 어두워도 잘 안 돼요.'];
    if (!r.issues.length) return [scoreText(r), '이 자세 그대로 횟수나 무게를 조금씩 늘려 보세요.'];
    return [scoreText(r), `먼저 <b>${esc(r.issues[0].name)}</b>만 고쳐 보세요. 하나씩 고치는 게 가장 빨라요.`];
  }
  function countText(r, x) {
    if (r.unit === '초') return `${x.count}초 동안`;
    const at = x.reps && x.count < r.total && x.count <= 6 ? ` (${x.reps.map((n) => n + 1).join(', ')}번째)` : '';
    return x.count === r.total ? `${r.total}번 모두` : `${r.total}번 중 ${x.count}번${at}`;
  }
  // 오늘 기록 중 이 운동에서 아직 안 한 세트
  function openSet() {
    const wo = workoutOn(load(), workDay(load()));
    const ei = wo ? wo.entries.findIndex((e) => e.exId === cur.exId && e.sets.some((x) => !x.done)) : -1;
    return ei < 0 ? null : { wo, ei, si: wo.entries[ei].sets.findIndex((x) => !x.done) };
  }
  function resultHtml() {
    const { res, exId, id } = cur;
    const r = summary();
    const e = EX_BY_ID[exId];
    const free = !!specOf(exId)?.none;
    const [title, sub] = free ? ['뼈대를 보며 확인해 보세요', '이 운동은 자동으로 맞고 틀림을 정하지 않아요. 느리게 돌려 보면서 아래 내용을 확인해 주세요.'] : note(r);
    const pct = r.total ? r.good / r.total : 0;
    const prev = [...load().forms].reverse().find((f) => f.exId === exId && f.id !== id && f.total && (cur.rec ? f.at < cur.rec.at : true));
    const was = prev ? prev.good / prev.total : null;
    const bad = r.issues.map((x) => x.name);
    const good = res ? uniq(res.checked.map((c) => CHECKS[c].name)).filter((n) => !bad.includes(n)) : [];
    const other = res && res.view === 'side' ? 'front' : 'side';
    const more = res && !free ? uniq(res.missed.map((c) => CHECKS[c].name)).filter((n) => !res.checked.some((c) => CHECKS[c].name === n)) : [];
    const byEye = res && res.reps.length && res.view === 'side' && res.spec.checks.includes('round') && !res.checked.includes('round');
    const wo = workoutOn(load(), workDay(load()));
    const logged = load().forms.find((f) => f.id === id)?.logged;
    const set = r.total && r.date === today() && !logged && openSet();
    const go = wo && remaining(wo) && (logged || app.from?.name === 'play'); // 운동하다가 온 경우 돌아가는 길
    const again = cur.source === 'file' ? ['form-file', '다른 영상 고르기'] : ['form-live', '한 세트 더 찍기'];
    const level = !r.total || free ? '' : pct >= 0.8 ? 'lv0' : pct >= 0.4 ? 'lv1' : 'lv2';
    const box = res && viewBox(res);
    return `${header(e.name, { back: `#/form/${exId}` })}
      <main class="page wide2 fres">
        ${res ? `<div class="col stick"><section class="card fcard">
          <div class="fv-pair ${paired() ? 'two' : ''}"><div class="fv" style="--a:${(box.w / box.h).toFixed(3)}" data-act="form-toggle"><canvas></canvas><b class="fv-n"></b></div><div class="fg"><div id="form-3d"></div><small>바른 자세</small></div></div>
          ${res.reps.length ? '<p class="fv-cap" aria-live="polite"><b></b><span></span></p>' : ''}
          <div class="fbar"><button class="fplay" data-act="form-toggle" aria-label="재생/정지">${I.play}</button><input type="range" id="form-seek" min="0" max="1" step="0.001" value="0" data-bind="form-seek" aria-label="영상 위치">
            <div class="fspeed" role="group" aria-label="재생 속도">${SPEEDS.map((v) => `<button class="${v === speed ? 'on' : ''}" data-act="form-speed" data-v="${v}">${v}x</button>`).join('')}</div></div>
          ${res.reps.length ? `<div class="freps"><button class="frep on" data-act="form-rep" data-i="">전체</button>${res.reps.map((x, i) => `<button class="frep lv${x.level}" data-act="form-rep" data-i="${i}">${res.unit === '초' ? `${Math.round(x.t0 - res.reps[0].t0)}초` : i + 1}</button>`).join('')}</div>` : ''}
          ${DEMOS[e.demo] ? `<button class="chip fpair ${paired() ? 'on' : ''}" data-act="form-pair">${I.cube} 3D 바른 자세 나란히</button>` : ''}</section></div>` : ''}
        <div class="col">
          <section class="card fscore ${level}"><small class="muted">${cur.rec ? fmtDate(r.date) : '방금 찍은 세트'}${r.total ? ` · ${SIDE_KO[r.view]} 봤어요` : ''}</small><h2>${title}</h2>
            ${r.total && !free ? `<div class="prog-bar"><i style="width:${pct * 100}%"></i></div>` : ''}<p>${sub}</p>
            ${was !== null && r.total ? `<p class="small ${pct > was + 0.05 ? 't-better' : 'muted'}">${pct > was + 0.05 ? '지난번보다 좋아졌어요' : pct < was - 0.05 ? '지난번에는' : '지난번과 비슷해요'} (${Math.round(was * 100)}%${pct < was - 0.05 ? '였어요' : ` → ${Math.round(pct * 100)}%`})</p>` : ''}
            ${set ? `<button class="btn red block" data-act="form-log">오늘 기록 ${set.si + 1}세트에 ${Math.round(r.total)}${r.unit === '초' ? '초' : '회'}로 넣기</button>` : ''}
            ${go ? `<a class="btn ${set ? 'ghost' : 'red'} block" href="#/play">운동 이어서 하기</a>` : ''}
            ${!r.total && !free ? `<button class="btn red block" data-act="${again[0]}">${cur.source === 'file' ? again[1] : '다시 찍기'}</button>` : ''}</section>
          ${r.issues.length ? `<section class="card"><h2>고칠 점</h2><div class="pitems">${r.issues.map((x, i) => `<button class="fissue lv${x.level}" ${res ? `data-act="form-issue" data-i="${i}"` : 'disabled'}><i></i><div><b>${esc(x.text || wordsOf(exId, x.id).text || x.name)}</b><small>${countText(r, x)}</small><p>${esc(x.fix || wordsOf(exId, x.id).fix || '')}</p></div>${res ? '<em>장면 보기</em>' : ''}</button>`).join('')}</div>
            <button class="chip fask" data-act="trainer-fill" data-q="${esc(`${e.name} 자세 체크에서 '${r.issues[0].text || wordsOf(exId, r.issues[0].id).text || r.issues[0].name}'가 나왔어. 어떻게 고치면 돼?`)}">${I.chat} 트레이너에게 물어보기</button></section>` : ''}
          ${free ? `<section class="card"><h2>이런 걸 확인해 보세요</h2><ol class="cues">${e.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol></section>` : ''}
          ${good.length && r.total ? `<section class="card"><h2>잘한 점</h2><div class="chips">${good.map((n) => `<span class="chip static ok">✓ ${esc(n)}</span>`).join('')}</div></section>` : ''}
          ${byEye ? `<section class="card"><h2>등은 직접 확인해 보세요</h2><p class="muted">이번 영상에서는 등이 말리는지 재지 못했어요. 가장 숙인 장면에서 등이 초록 점선처럼 곧은지 봐 주세요.</p><button class="btn ghost block" data-act="form-back">그 장면 보기</button></section>` : ''}
          ${res?.X?.slant && !res.spec.turn ? '<p class="hint">조금 비스듬히 찍혔어요. 폰을 정확히 옆에 두면 더 잘 맞아요.</p>' : ''}
          ${more.length && r.total ? `<p class="hint">${SIDE_KO[other]} 찍으면 ${more.map(esc).join(', ')}도 볼 수 있어요.</p>` : ''}
          ${!res ? '<p class="hint">영상은 저장하지 않아서 결과만 남아 있어요.</p>' : ''}
          <div class="row">${r.total || free ? `<button class="btn ghost grow" data-act="${again[0]}">${again[1]}</button>` : ''}${cur.blob && cur.source === 'live' ? '<button class="btn ghost grow" data-act="form-save">영상 저장</button>' : ''}</div>
          <div class="row"><a class="btn ghost grow" href="#/ex/${exId}">3D 시연 보기</a>${id ? '<button class="btn ghost" data-act="form-del">기록 삭제</button>' : ''}</div>
          <p class="legend">영상으로 어림잡은 결과라 틀릴 수 있어요. 아픈 곳이 있으면 운동을 멈추고 병원에서 확인해 주세요. 영상은 폰 밖으로 나가지 않아요.</p>
        </div>
      </main>`;
  }

  // ---------- 화면 붙이기 ----------
  const turnOf = (id, view) => ({ turn: view === 'side' ? specOf(id)?.turn || 0 : 0 });
  async function show3d(box, exId, view, opt = {}) {
    const demo = DEMOS[EX_BY_ID[exId].demo];
    if (!box || !demo) return null;
    try {
      const { GuideView } = await import('../demo/guide-view.js');
      if (!box.isConnected) return null;
      const g = new GuideView(box, demo, { view, ...opt });
      await g.ready;
      if (!box.isConnected) { g.dispose(); return null; }
      return g;
    } catch (err) {
      console.error(err);
      if (box.isConnected) box.innerHTML = '<p class="muted center pad">3D를 불러오지 못했어요.</p>';
      return null;
    }
  }
  function close3d() { guide?.g?.dispose(); guide = null; }
  async function mountPair() {
    close3d();
    const me = (guide = {});
    const box = document.getElementById('form-3d');
    if (!paired() || !cur?.res) return;
    const g = await show3d(box, cur.exId, cur.res.view, turnOf(cur.exId, cur.res.view));
    if (!g || guide !== me) { g?.dispose(); return; }
    me.g = g;
    me.sync = makeSync(cur.res, g.scan());
    // 내가 바라보는 쪽과 같게
    if (g.faces && cur.res.X && g.faces !== cur.res.X.d) box.classList.add('flip');
    if (me.sync) { g.poseAt(me.sync(replay?.time ?? 0)); g.render(); } else g.play();
  }
  function onTick({ t, playing, rep }) {
    const seekbar = document.getElementById('form-seek');
    const [a, b] = replay.full;
    if (seekbar && !dragging) seekbar.value = (t - a) / (b - a || 1);
    const btn = document.querySelector('.fplay');
    if (btn && btn.dataset.on !== String(playing)) { btn.dataset.on = playing; btn.innerHTML = playing ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : I.play; }
    if (rep !== onTick.rep) { onTick.rep = rep; document.querySelectorAll('.frep').forEach((x) => x.classList.toggle('now', x.dataset.i !== '' && Number(x.dataset.i) === rep)); }
    if (guide?.g && guide.sync) { guide.g.poseAt(guide.sync(t)); guide.g.render(); }
  }

  app.views.form = (id) => {
    if (!id || !EX_BY_ID[id]) return listHtml();
    return onResult() ? resultHtml() : guideHtml(id);
  };
  app.keeps.form = (id) => !!id;
  app.mounts.form = async (id) => {
    if (!id || !EX_BY_ID[id]) return;
    if (!onResult()) {
      const me = (guide = {});
      const g = await show3d(document.getElementById('form-guide'), id, sideOf(id), turnOf(id, sideOf(id)));
      if (!g || guide !== me) { g?.dispose(); return; }
      me.g = g;
      g.speed = 0.8;
      g.play();
      return;
    }
    if (!cur.res) return;
    replay = new Replay(document.querySelector('.fv'), cur.res, { video: cur.video, cap: document.querySelector('.fv-cap'), onTick });
    replay.rate(speed);
    onTick.rep = undefined;
    if (cur.res.issues.length) replay.show(cur.res.issues[0]); else replay.play();
    mark(cur.res.issues.length ? 0 : null);
    mountPair();
  };
  app.leaves.form = () => {
    close3d();
    replay?.dispose();
    replay = null;
  };
  // 어느 카드의 장면을 보고 있는지 표시
  const mark = (i) => document.querySelectorAll('.fissue').forEach((x) => x.classList.toggle('on', x.dataset.i === String(i)));
  const chip = (i) => document.querySelectorAll('.frep').forEach((x) => x.classList.toggle('on', x.dataset.i === String(i ?? '')));
  const toVideo = () => { if (!wide()) document.querySelector('.fcard')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };

  // ---------- 계산하고 결과 보여 주기 ----------
  async function finish(exId, frames, { video, blob, url, source, b }) {
    const pose = await readyPose(b.set);
    const opts = {};
    if (source === 'live' && video) {
      b.set('영상과 맞추는 중');
      await pose.setMode('IMAGE');
      const probes = [];
      for (const t of probeTimes(analyzeForm(exId, frames))) {
        await seek(video, t);
        await wait(30);
        const f = pose.image(video);
        if (f) probes.push({ ...f, t });
      }
      const o = syncOffset(frames, probes);
      frames = frames.map((f) => ({ ...f, t: f.t - o }));
    }
    let res = analyzeForm(exId, frames, opts);
    const at = video ? backMoments(res) : [];
    if (at.length) {
      b.set('등 모양을 보는 중');
      await pose.setMode('IMAGE', { masks: true });
      if (pose.masks) {
        const backs = [];
        for (const t of at) {
          await seek(video, t);
          await wait(30);
          const q = backCurve(pose.image(video), res.X.d);
          if (q) backs.push({ t, ...q });
        }
        // 절반도 못 쟀으면 재지 않은 것으로
        if (backs.length * 2 >= at.length) res = analyzeForm(exId, frames, { backs });
      }
      await pose.setMode('IMAGE');
    }
    forget();
    cur = { exId, res, video, blob, url, source, id: null };
    if (res.total && !specOf(exId).none) {
      cur.id = uid();
      const rec = { id: cur.id, date: today(), at: Date.now(), exId, view: res.view, unit: res.unit, total: Math.round(res.total * 10) / 10, good: Math.round(res.good * 10) / 10, issues: res.issues.map(({ id, name, count, level }) => ({ id, name, count, level })) };
      update((s) => { s.forms = [...s.forms.slice(-299), rec]; }, { silent: true });
    }
    b.close();
    open(`#/form/${exId}/result`);
  }

  // ---------- 찍으면서 하기 ----------
  async function live() {
    const exId = app.route.arg;
    if (!EX_BY_ID[exId] || document.querySelector('.cam')) return;
    const free = !!specOf(exId).none;
    close3d();
    replay?.pause();
    let side = sideOf(exId);
    let coach = new LiveCoach(exId, side);
    let stop = () => {};
    let ending = false;
    let ready = false;
    let rec0 = null;
    let said = '';
    let saidAt = 0;
    const views = Object.keys(viewsOf(exId));
    const bar = () => stage.bottom(coach.state === 'place'
      ? `${views.length > 1 ? `<div class="cam-opts"><div class="seg">${['side', 'front'].map((v) => `<button class="${v === side ? 'on' : ''}" data-c="${v}">${SIDE_KO[v]}</button>`).join('')}</div></div>` : ''}<div class="row"><button class="btn ghost grow" data-c="quit">그만하기</button><button class="btn red grow" data-c="go">바로 시작</button></div>`
      : '<button class="btn red block huge" data-c="end">세트 끝내기</button>');
    const now = () => performance.now() / 1000;
    const begin = (r) => {
      try { stage.cam.record(); rec0 = now(); } catch { rec0 = null; }
      tone(1320, { dur: 0.3 });
      navigator.vibrate?.(120);
      stage.say(r.say, { cut: true });
      stage.el.classList.add('live'); // 찍는 동안 카메라를 바꾸면 녹화가 끊겨서 단추를 숨김
      bar();
    };
    const end = async () => {
      if (ending) return;
      ending = true;
      stop();
      tone(880, { dur: 0.14 }); tone(1320, { at: 0.16, dur: 0.24 });
      const blob = rec0 === null ? null : await stage.cam.stopRecord().catch(() => null);
      await stage.close();
      const start = rec0 ?? coach.t0;
      const frames = doneFrames(coach).map((f) => ({ ...f, t: f.t - start })).filter((f) => f.t >= 0);
      if (frames.length < 8) { toast('찍은 장면이 너무 짧아요'); app.render(); return; }
      const b = busy('자세를 살펴보는 중');
      try {
        let video = null;
        let url = null;
        if (blob?.size) {
          video = document.createElement('video');
          try { await openVideo(video, blob); url = video.src; } catch { video = null; } // 녹화한 영상을 못 열면 뼈대만
        }
        await finish(exId, frames, { video, blob, url, source: 'live', b });
      } catch (e) {
        b.close();
        toast(e.message);
        app.render();
      }
    };
    const stage = new Stage({
      title: EX_BY_ID[exId].name,
      onClose: () => { stop(); if (!ending) app.render(); },
      onAct: (c) => {
        if (c === 'go' && ready && coach.state === 'place') begin(coach.begin(now()));
        if (c === 'end') end();
        if (c === 'quit') stage.close();
        if (c === 'side' || c === 'front') { side = want = c; coach = new LiveCoach(exId, side); bar(); }
      },
    });
    bar();
    stage.msg('준비하는 중');
    let pose;
    try {
      [, pose] = await Promise.all([stage.camera({ height: 720 }), readyPose((t, sub) => stage.open && stage.msg(t, sub))]);
      await pose.setMode('VIDEO');
    } catch (e) {
      stage.fail('시작하지 못했어요', e.message);
      return;
    }
    if (!stage.open) return;
    ready = true;
    stage.say(side === 'side' ? '폰을 세워 두고, 옆모습이 보이게 서 주세요' : '폰을 세워 두고, 카메라를 보고 서 주세요', { cut: true });
    said = '첫 안내';
    saidAt = now() + 1;
    stop = eachFrame(stage.video, (t) => {
      if (!stage.open || ending) return;
      const f = pose.video(stage.video, t);
      const r = coach.push(f, t);
      if (r.start) begin(r);
      stage.clear();
      if (f) drawBody(stage.ctx, f, stage.to, { u: stage.u, X: coach.X, found: coach.found, issues: coach.found.map(({ id }) => ({ id, part: CHECKS[id].part })), calm: r.state === 'place' && r.at !== 'ok', alpha: 0.9 });
      if (r.state === 'place') {
        stage.msg(r.msg, r.sub, r.at === 'ok' ? 'ok' : '');
        if (r.say && t - saidAt > (r.say === said ? 7 : 2.5)) { stage.say(r.say); said = r.say; saidAt = t; }
        return;
      }
      if (free) { stage.msg('찍는 중', '다 하면 세트 끝내기를 눌러 주세요', 'ok'); return; }
      const sub = r.left !== null ? `${r.left}초 뒤에 저절로 끝나요` : r.cue || (r.count ? '좋아요' : '');
      stage.msg(r.count ? String(r.count) : '시작하세요', sub, r.count ? `reps${r.level && r.left === null ? (r.level > 1 ? ' bad' : ' warn') : ''}` : 'ok');
      if (r.rep) tone(r.level ? 520 : 1040, { dur: 0.08, vol: 0.22 });
      if (r.say && !r.start) stage.say(r.say, { cut: true });
      if (r.state === 'done') end();
    });
  }

  // ---------- 찍어 둔 영상 ----------
  async function fromFile() {
    const exId = app.route.arg;
    const [file] = await pickFiles('video/*');
    if (!file) return;
    if (!file.type.startsWith('video/')) { toast('영상 파일을 골라 주세요'); return; }
    const signal = { aborted: false };
    const b = busy('영상을 여는 중', { onCancel: () => { signal.aborted = true; b.close(); } });
    close3d();
    replay?.pause();
    try {
      const pose = await readyPose(b.set);
      const video = document.createElement('video');
      const long = (await openVideo(video, file)) > LONGEST;
      await pose.setMode('VIDEO');
      const frames = [];
      await sampleVideo(video, {
        fps: 12, until: LONGEST, signal,
        onFrame: (t) => { const f = pose.video(video, t); if (f) frames.push(f); },
        onProgress: (p) => { if (!signal.aborted) b.set('동작을 보는 중', long ? '영상이 길어서 앞 2분 30초만 봐요' : '한 장면씩 관절 위치를 찾고 있어요', p); },
      });
      if (signal.aborted) { URL.revokeObjectURL(video.src); app.render(); return; }
      if (frames.length < 8) throw new Error('영상에서 사람을 찾지 못했어요. 온몸이 나오는 영상을 골라 주세요.');
      frames.sort((x, y) => x.t - y.t);
      await finish(exId, frames, { video, blob: file, url: video.src, source: 'file', b });
    } catch (e) {
      b.close();
      if (!signal.aborted) toast(e.message);
      app.render();
    }
  }

  Object.assign(app.actions, {
    'form-live': live,
    'form-file': fromFile,
    'form-side': (el) => {
      want = el.dataset.v;
      app.render({ keepScroll: false });
    },
    'form-toggle': () => { if (!replay) return; mark(null); replay.toggle(); },
    'form-speed': (el) => { speed = Number(el.dataset.v); replay?.rate(speed); document.querySelectorAll('.fspeed button').forEach((x) => x.classList.toggle('on', x === el)); },
    'form-rep': (el) => { mark(null); chip(el.dataset.i); replay.only(el.dataset.i === '' ? null : Number(el.dataset.i)); },
    'form-issue': (el) => { chip(null); mark(el.dataset.i); replay.show(cur.res.issues[el.dataset.i]); toVideo(); },
    'form-back': () => {
      const { res } = cur;
      const r = res.reps[Math.floor(res.reps.length / 2)];
      let i = r.a;
      for (let k = r.a; k <= r.b; k++) if (res.X.M.trunk[k] > res.X.M.trunk[i]) i = k;
      const f = res.frames[i];
      const [s, h] = ['shoulder', 'hip'].map((n) => f.lm[J[n + res.X.s]]);
      const [dx, dy] = [(s.x - h.x) * 0.36, (s.y - h.y) * 0.36];
      const off = (p) => ({ x: p.x + res.X.d * dy, y: p.y - res.X.d * dx }); // 뼈대 선을 등 쪽으로 옮김
      mark(null);
      replay.look(f.t, { lines: [[off(h), off(s)]], arrow: [off(s), off(s)] });
      toVideo();
    },
    'form-pair': (el) => {
      pair = !paired();
      el.classList.toggle('on', pair);
      document.querySelector('.fv-pair').classList.toggle('two', pair);
      mountPair();
    },
    'form-open': (el) => {
      const rec = load().forms.find((x) => x.id === el.dataset.id);
      if (!rec) return;
      if (cur?.id !== rec.id) { forget(); cur = { exId: rec.exId, id: rec.id, rec }; }
      open(`#/form/${rec.exId}/result`);
    },
    'form-log': () => {
      const at = openSet();
      if (!at) return;
      const n = Math.round(summary().total);
      update((s) => {
        const st = at.wo.entries[at.ei].sets[at.si];
        st.r = n;
        completeSet(s, at.wo, at.ei, at.si);
        at.wo.startedAt ||= Date.now();
        const rec = s.forms.find((f) => f.id === cur.id);
        if (rec) rec.logged = true;
      }, { silent: true });
      if (remaining(at.wo)) app.restAfter(at.wo, at.ei);
      toast(`${at.si + 1}세트에 ${n}${summary().unit === '초' ? '초' : '회'}로 넣었어요`);
      app.render({ keepScroll: false });
    },
    'form-save': () => {
      const a = document.createElement('a');
      a.href = cur.url || URL.createObjectURL(cur.blob);
      a.download = `자세-${EX_BY_ID[cur.exId].name}-${today()}.${cur.blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
      a.click();
      toast('다운로드 폴더에 저장했어요');
    },
    'form-del': async () => {
      if (!(await confirmBox('이 자세 기록을 지울까요?'))) return;
      const { id, exId } = cur;
      update((s) => { s.forms = s.forms.filter((x) => x.id !== id); }, { silent: true });
      forget();
      open(`#/form/${exId}`);
    },
  });
  app.inputs['form-q'] = (el) => { query = el.value.trim(); document.getElementById('form-list').innerHTML = groups(load()); };
  app.inputs['form-seek'] = (el) => {
    if (!replay) return;
    dragging = true;
    clearTimeout(el.off);
    el.off = setTimeout(() => { dragging = false; }, 300);
    mark(null);
    replay.pause();
    const [a, b] = replay.full;
    replay.seek(a + (b - a) * Number(el.value));
  };
  app.resets.push(() => forget());
}
