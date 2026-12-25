// 운동 중 화면(#/play)과 마무리 화면(#/done/<기록 id>)
import { load, update, today } from '../store.js';
import { EX_BY_ID } from '../data/exercises.js';
import { workoutSummary, targets, dayTotals } from '../analysis.js';
import { recommend } from '../data/recommend.js';
import { MUSCLE_KO } from '../demo/muscles.js';
import { workoutOn, workDay, lastSets, setsText, setDefaults, completeSet, focusEntry, remaining, weightStep } from '../workout.js';
import { startRest, stopRest, addRest, restState, onRest, hideRestBar, keepAwake } from '../timer.js';
import { clock } from '../rest-clock.js';
import { esc, fmt1, fmtDate, I, exPic, header, toast, confirmBox } from '../ui.js';

export function register(app) {
  let ei = null; // 보고 있는 운동
  let draft = null; // 아직 완료하지 않은 세트에 적은 값 {key, w, r}
  let showDemo = true;
  let secTimer = 0;
  const wo = () => workoutOn(load(), workDay(load()));
  const unitOf = (exId) => EX_BY_ID[exId]?.unit || 'reps';
  const setKey = (si) => `${ei}:${si}`;
  const curSet = (e) => e.sets.findIndex((s) => !s.done);

  // 지금 입력 칸에 보일 값
  function values(w, si) {
    if (draft?.key === setKey(si)) return draft;
    const st = w.entries[ei].sets[si];
    const d = setDefaults(load(), w, ei, si);
    return { key: setKey(si), w: st.w === '' ? d.w : st.w, r: st.r === '' ? d.r : st.r };
  }

  const stepper = (f, label, v) => `<div class="stepper"><button data-act="play-step" data-f="${f}" data-n="-1" aria-label="${label} 줄이기">−</button>
      <label><input type="number" inputmode="decimal" step="any" min="0" data-bind="play-${f}" value="${esc(v)}" placeholder="0"><span>${label}</span></label>
      <button data-act="play-step" data-f="${f}" data-n="1" aria-label="${label} 늘리기">+</button></div>`;

  function restPanel(w) {
    const { left, total, ended } = restState();
    if (left == null && !ended) return '';
    const e = w.entries[ei];
    const si = curSet(e);
    const next = si < 0 ? '' : `${EX_BY_ID[e.exId]?.name} ${si + 1}세트`;
    if (left == null) return `<div class="play-rest ended"><b>쉬는 시간 끝!</b><small>${esc(next)} 시작하세요</small></div>`;
    return `<div class="play-rest">
        <div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="53"/><circle cx="60" cy="60" r="53" pathLength="100" stroke-dasharray="${(left / total) * 100} 100"/></svg><b role="timer">${clock(left)}</b></div>
        <div class="grow"><small>쉬는 시간${next ? ` · 다음 ${esc(next)}` : ''}</small>
          <div class="row"><button class="btn small" data-act="play-rest" data-n="-15">−15초</button><button class="btn small" data-act="play-rest" data-n="15">+15초</button><button class="btn small" data-act="play-rest" data-n="skip">건너뛰기</button></div></div>
      </div>`;
  }

  function setPanel(w) {
    const e = w.entries[ei];
    const unit = unitOf(e.exId);
    const si = curSet(e);
    if (si < 0) {
      const nextEi = focusEntry(w);
      return remaining(w)
        ? `<div class="play-set"><p class="big center">이 운동은 다 했어요</p><button class="btn red block huge" data-act="play-go" data-ei="${nextEi}">다음: ${esc(EX_BY_ID[w.entries[nextEi].exId]?.name)}</button></div>`
        : '<div class="play-set"><p class="big center">오늘 운동을 다 했어요</p><button class="btn red block huge" data-act="play-finish">운동 끝내기</button></div>';
    }
    const v = values(w, si);
    return `<div class="play-set">
        <p class="play-n"><b>${si + 1}</b> / ${e.sets.length} 세트</p>
        ${stepper('w', 'kg', v.w)}${stepper('r', unit === 'sec' ? '초' : '회', v.r)}
        <button class="btn red block huge" data-act="play-done">세트 완료</button>
      </div>`;
  }

  function mainPanel(w) {
    const s = load();
    const e = w.entries[ei];
    const ex = EX_BY_ID[e.exId];
    const unit = unitOf(e.exId);
    const prev = lastSets(s, e.exId, w.date);
    const t = e.target;
    const next = w.entries[ei + 1];
    return `<div class="play-steps">${w.entries.map((x, i) => {
      const n = x.sets.filter((q) => q.done).length;
      return `<button class="${i === ei ? 'on' : ''} ${n === x.sets.length ? 'ok' : ''}" data-act="play-go" data-ei="${i}">${esc(EX_BY_ID[x.exId]?.name)}<small>${n}/${x.sets.length}</small></button>`;
    }).join('')}</div>
      <div class="play-title"><h2>${esc(ex?.name)}</h2>${app.views.form ? `<a class="link" href="#/form/${e.exId}">자세 체크</a>` : ''}</div>
      <p class="muted">${t ? `목표 ${esc(t.sets)}세트 × ${esc(t.reps)}${t.weight ? ` · 추천 ${fmt1(t.weight)}kg` : ''}` : ''}${prev ? `${t ? '<br>' : ''}지난번 ${esc(setsText(prev, unit))}` : ''}</p>
      <div id="play-rest">${restPanel(w)}</div>
      ${setPanel(w)}
      <div class="play-sets">${e.sets.map((q, i) => (q.done
    ? `<button data-act="play-undo" data-si="${i}" aria-label="${i + 1}세트 되돌리기">✓ ${esc(setsText([q], unit))}</button>` : `<span>${i + 1}세트</span>`)).join('')}
        <button class="add" data-act="play-add">+ 세트</button></div>
      <ul class="cues small">${(ex?.cues || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      ${next ? `<button class="play-next" data-act="play-go" data-ei="${ei + 1}">${EX_BY_ID[next.exId] ? exPic(next.exId) : ''}<small>다음 운동</small><b>${esc(EX_BY_ID[next.exId]?.name)}</b>${I.back}</button>` : ''}`;
  }

  app.views.play = () => {
    const w = wo();
    if (!w?.entries.length) return `${header('운동 중', { back: '#/workout' })}<main class="page"><p class="muted center">아직 시작한 운동이 없어요.</p><a class="btn red block" href="#/workout">루틴 고르기</a></main>`;
    if (ei == null || ei >= w.entries.length) ei = focusEntry(w);
    const ex = EX_BY_ID[w.entries[ei].exId];
    return `<div class="play ${showDemo ? '' : 'no-demo'}">
      <header class="play-top"><a class="icon-btn" href="#/workout" aria-label="닫기">${I.x}</a>
        <div class="center"><b>${esc(w.name)}</b><small id="play-time"></small></div>
        <button class="link" data-act="play-finish">끝내기</button></header>
      <div class="play-demo">${ex?.demo && showDemo ? `${app.demoBox('play-canvas')}` : ''}
        ${ex?.demo ? `<button class="play-fold" data-act="play-demo">${showDemo ? '시연 접기' : '3D 시연 보기'}</button>` : ''}</div>
      <main class="play-main" id="play-main">${mainPanel(w)}</main>
    </div>`;
  };
  // 값이 바뀔 때마다 3D 시연까지 다시 만들지 않게 오른쪽 내용만 갱신
  app.keeps.play = () => {
    const box = document.getElementById('play-main');
    const w = wo();
    if (!box || !w?.entries[ei]) return false;
    box.innerHTML = mainPanel(w);
    return true;
  };
  app.mounts.play = () => {
    hideRestBar(true);
    keepAwake('play', true);
    const w = wo();
    if (!w?.entries[ei]) return;
    const { demo } = EX_BY_ID[w.entries[ei].exId] || {};
    if (demo && showDemo) app.mountDemo('play-canvas', demo);
    document.querySelector('.play-steps .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const time = () => {
      const el = document.getElementById('play-time');
      const start = wo()?.startedAt;
      if (el) el.textContent = start && Date.now() - start < 6 * 3600e3 ? `${Math.floor((Date.now() - start) / 60000)}분째` : '';
    };
    time();
    secTimer = setInterval(time, 5000);
  };
  app.leaves.play = () => { clearInterval(secTimer); hideRestBar(false); keepAwake('play', false); };
  onRest(() => {
    const box = document.getElementById('play-rest');
    const w = box && wo();
    if (w?.entries[ei]) box.innerHTML = restPanel(w);
  });

  const go = (i) => { ei = i; draft = null; app.render(); window.scrollTo(0, 0); };
  Object.assign(app.actions, {
    'play-go': (el) => go(Number(el.dataset.ei)),
    'play-demo': () => { showDemo = !showDemo; app.render(); },
    'play-step': (el) => {
      const w = wo();
      const e = w.entries[ei];
      const v = { ...values(w, curSet(e)) };
      const f = el.dataset.f;
      const step = f === 'w' ? weightStep(e.exId, v.w) : unitOf(e.exId) === 'sec' ? 5 : 1;
      v[f] = Math.max(0, Math.round(((Number(v[f]) || 0) + step * Number(el.dataset.n)) * 100) / 100);
      draft = v;
      el.parentElement.querySelector('input').value = v[f];
    },
    'play-done': () => {
      const w = wo();
      const e = w.entries[ei];
      const si = curSet(e);
      const v = values(w, si);
      if (!(Number(v.r) > 0)) return toast(unitOf(e.exId) === 'sec' ? '버틴 시간을 넣어 주세요' : '횟수를 넣어 주세요');
      draft = null;
      const doneEi = ei;
      update(() => {
        Object.assign(e.sets[si], { w: v.w === '' ? '' : Number(v.w), r: Number(v.r) });
        completeSet(load(), w, ei, si);
        w.startedAt ||= Date.now();
      }, { silent: true });
      if (remaining(w)) {
        if (curSet(e) < 0) ei = focusEntry(w); // 이 운동이 끝나면 쉬는 동안 다음 운동을 보여 줌
        app.restAfter(w, doneEi, ei);
      } else stopRest();
      if (ei === doneEi) app.keeps.play(); else { app.render(); window.scrollTo(0, 0); }
    },
    'play-undo': (el) => {
      const si = Number(el.dataset.si);
      const st = wo().entries[ei].sets[si];
      draft = { key: setKey(si), w: st.w, r: st.r };
      update(() => { st.done = false; });
      toast('값을 고치고 다시 완료를 누르세요');
    },
    'play-add': () => update(() => { wo().entries[ei].sets.push({ w: '', r: '', done: false }); }),
    'play-rest': (el) => { if (el.dataset.n === 'skip') stopRest(); else addRest(Number(el.dataset.n)); },
    'play-finish': async () => {
      const w = wo();
      if (!w) return;
      if (!w.entries.some((e) => e.sets.some((s) => s.done))) return toast('완료한 세트가 아직 없어요');
      const left = remaining(w);
      if (left && !(await confirmBox(`아직 ${left}세트가 남았어요. 여기까지 하고 끝낼까요?`))) return;
      stopRest();
      update(() => { w.endedAt = Date.now(); }, { silent: true });
      ei = null;
      location.hash = `#/done/${w.id}`;
    },
  });
  const typed = (f) => (el) => { const w = wo(); draft = { ...values(w, curSet(w.entries[ei])), [f]: el.value }; };
  app.inputs['play-w'] = typed('w');
  app.inputs['play-r'] = typed('r');

  // ---------- 마무리 ----------
  app.views.done = (id) => {
    const s = load();
    const w = s.workouts.find((x) => x.id === id);
    if (!w) return `${header('운동 마무리', { back: '#/home' })}<main class="page"><p class="muted center">기록이 없어요.</p></main>`;
    const r = workoutSummary(s, w);
    const up = w.entries.map((e) => ({ e, rec: recommend(s, e.exId, e.target?.reps) }))
      .filter(({ e, rec }) => rec?.weight && e.sets.some((x) => x.done && Number(x.w) && Number(x.w) < rec.weight));
    const tg = targets(s);
    const leftP = tg ? Math.max(0, Math.round(tg.protein - dayTotals(s, w.date).p)) : 0;
    const body = !r.volume; // 맨몸 운동만 한 날
    const diff = body ? r.repsDiff : r.volumeDiff;
    const stats = [[r.sets, '완료한 세트'], body ? r.reps && [`${r.reps}회`, '모두 합친 횟수'] : [r.volume >= 1000 ? `${(r.volume / 1000).toFixed(1)}t` : `${fmt1(r.volume)}kg`, '들어 올린 무게'], r.minutes && [`${r.minutes}분`, '운동 시간'], r.records.length && [r.records.length, '최고 기록']].filter(Boolean);
    const nameOf = (x) => esc(EX_BY_ID[x]?.name || x);
    const pic = (x) => (EX_BY_ID[x] ? exPic(x) : '');
    return `${header('운동 마무리', { back: '#/home' })}
      <main class="page wide2">
        <div class="col">
          <section class="card done-hero"><p class="done-mark">✓</p><h2>수고했어요!</h2><p class="muted">${esc(w.name)} · ${fmtDate(w.date)}</p>
            <div class="gstats n${stats.length}">${stats.map(([v, l]) => `<div class="gstat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
            ${diff != null ? `<p class="hint lv-${diff >= 0 ? 'good' : 'info'}">지난번 같은 루틴(${fmtDate(r.last.date)})보다 ${body ? '횟수가' : '총무게가'} <b>${Math.abs(Math.round(diff))}% ${diff >= 0 ? '늘었어요' : '줄었어요'}</b>${diff < 0 ? '. 잠이나 식사가 부족했다면 자연스러운 일이에요' : ''}</p>` : ''}
          </section>
          ${r.records.length || r.firsts.length ? `<section class="card"><h2>기록</h2><div class="list">
            ${r.records.map((x) => `<div class="item">${pic(x.exId)}<div class="grow"><b>${nameOf(x.exId)}</b><small>${x.text}</small></div><span class="badge red">최고 기록</span></div>`).join('')}
            ${r.firsts.length ? `<div class="item"><div><b>처음 기록한 운동 ${r.firsts.length}개</b><small>${r.firsts.map(nameOf).join(' · ')}. 다음부터 비교해 드려요</small></div></div>` : ''}</div></section>` : ''}
        </div>
        <div class="col">
          ${up.length ? `<section class="card"><h2>다음에 올릴 운동</h2><div class="list">${up.map(({ e, rec }) => `<div class="item">${pic(e.exId)}<div class="grow"><b>${nameOf(e.exId)}</b><small>${esc(rec.note)}</small></div><b class="up">${fmt1(rec.weight)}kg</b></div>`).join('')}</div></section>` : ''}
          <section class="card"><h2>오늘 쓴 근육</h2><div class="chips">${r.muscles.slice(0, 8).map((m) => `<span class="chip static">${MUSCLE_KO[m]}</span>`).join('')}</div>
            ${app.views.body ? `<${w.date === today() ? 'button data-act="body-today"' : 'a href="#/body/map"'} class="btn ghost block">근육 지도에서 보기</${w.date === today() ? 'button' : 'a'}>` : ''}</section>
          ${tg && w.date === today() ? `<section class="card"><h2>이제 먹을 차례</h2><p class="muted">${leftP > 0 ? `오늘 단백질이 <b>${leftP}g</b> 남았어요. 우유 한 컵에 8g, 달걀 하나에 6g쯤 돼요.` : '오늘 단백질 목표를 채웠어요. 잘 자는 것까지가 운동이에요.'}</p>
            <a class="btn ghost block" href="#/diet">식단 기록하기</a></section>` : ''}
          <a class="btn block" href="#/home">홈으로</a>
        </div>
      </main>`;
  };

  // 세트를 끝냈을 때 쉬는 시간 시작 (기록 화면에서도 같이 씀)
  app.restAfter = (w, i, nextI = i) => {
    if (load().prefs.restAuto === false) return;
    const e = w.entries[i];
    const n = w.entries[nextI];
    const si = n.sets.findIndex((s) => !s.done);
    const sec = e.target?.rest || recommend(load(), e.exId)?.rest || 90;
    startRest(sec, si < 0 ? '' : `다음 ${EX_BY_ID[n.exId]?.name} ${si + 1}세트`);
  };
}
