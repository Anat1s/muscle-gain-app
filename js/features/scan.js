// 체형 분석(#/body/scan): 카메라가 정면·옆·뒤를 차례로 안내해서 찍고, 폰 안에서 자세와 체형을 계산
import { load, update, uid, today } from '../store.js';
import { EX_BY_ID } from '../data/exercises.js';
import { esc, fmt1, fmtDate, I, toast, busy, confirmBox } from '../ui.js';
import { tone } from '../sound.js';
import { average, analyzeBody, pickStills, toRecord, trend, focusOf, viewOf } from '../pose/posture.js';
import { ScanGuide, STEPS } from '../pose/guide.js';
import { eachFrame, grab, openVideo, sampleVideo, seek, pickFiles, toBlob, hasCamera } from '../pose/camera.js';
import { posture, skeleton, COLOR } from '../pose/draw.js';
import { readyPose, cropTo } from '../pose/shot.js';
import { Stage } from '../pose/stage.js';
import { putPhoto, listPhotos, removePhoto, VIEW_KO } from '../photos.js';

const LEVEL = ['괜찮아요', '조금', '신경 쓰기'];
const WIDTH_KO = { shoulder: '어깨', chest: '가슴', waist: '허리', hip: '골반', thigh: '허벅지' };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function register(app) {
  let cur = null; // 보고 있는 결과 { id(저장했으면), date, kg, result, shots: { front: { canvas, frame } } }
  let view = 'front';
  let lines = true;
  let keepPhotos = true;

  const lastKg = (s) => s.weights.at(-1)?.kg || s.profile.weightKg || 0;
  const kindOf = (v) => (v === 'left' || v === 'right' ? 'side' : v);
  const show = () => { if (location.hash === '#/body/scan') app.render({ keepScroll: false }); else location.hash = '#/body/scan'; };

  // ---------- 처음 화면 ----------
  function intro() {
    const s = load();
    const list = [...s.scans].reverse();
    return `<div class="col">
      <section class="card"><h2>내 체형 알아보기</h2>
        <p class="muted">정면·옆·뒤를 찍으면 어깨와 골반 높이, 거북목, 허리 곡선, 다리 모양과 몸 너비를 재서 알려 드려요. 1분이면 끝나요.</p>
        ${hasCamera() ? `<button class="btn red block" data-act="scan-live">${I.scan} 카메라로 시작하기</button>` : ''}
        <button class="btn ghost block" data-act="scan-file">찍어 둔 영상이나 사진 고르기</button>
        <p class="legend">영상과 사진은 이 폰 안에서만 계산하고 어디로도 보내지 않아요.</p></section>
      <section class="card"><h2>이렇게 찍으면 정확해요</h2><ol class="howto">
        <li><b>폰을 허리 높이에 세워 두세요.</b><span>책상이나 의자에 기대고, 똑바로 세워 주세요.</span></li>
        <li><b>2~3m 뒤에 서세요.</b><span>머리부터 발끝까지 다 나와야 해요.</span></li>
        <li><b>몸에 붙는 옷을 입으세요.</b><span>반바지나 레깅스처럼 다리 모양이 보이면 좋아요. 신발은 벗어 주세요.</span></li>
        <li><b>목소리를 따라 정면 → 옆 → 뒤.</b><span>가만히 서 있으면 저절로 찍혀요.</span></li></ol></section></div>
    <div class="col"><section class="card"><h2>지난 분석</h2>${list.length ? `<div class="list">${list.map((r) => {
    const n = r.items.filter((x) => x.level > 0);
    return `<button class="item" data-act="scan-open" data-id="${r.id}"><div><b>${fmtDate(r.date)}</b><small>${esc(r.type?.title || '')}${r.kg ? ` · ${fmt1(r.kg)}kg` : ''}</small><small>${n.length ? `신경 쓸 곳: ${n.map((x) => esc(x.name)).join(', ')}` : '신경 쓸 곳이 없었어요'}</small></div>${I.play}</button>`;
  }).join('')}</div>` : '<p class="muted">아직 없어요. 처음 한 번 찍어 두면 다음에 얼마나 달라졌는지 비교해 드려요.</p>'}</section></div>`;
  }

  // ---------- 결과 화면 ----------
  function resultHtml() {
    const { result: r, shots, id } = cur;
    const s = load();
    const prev = [...s.scans].reverse().find((x) => x.id !== id && x.date <= cur.date);
    const views = Object.keys(shots);
    const items = [...r.items].sort((a, b) => b.level - a.level);
    const bad = items.filter((x) => x.level > 0);
    const word = { same: '지난번과 비슷해요', better: '지난번보다 좋아졌어요', worse: '지난번보다 커졌어요' };
    const row = (x) => {
      const t = trend(prev, x.id, x.value);
      const u = x.unit === '°' ? '°' : x.unit;
      return `<button class="pitem lv${x.level}" data-act="scan-item" data-v="${kindOf(x.view)}"><i></i><div><b>${x.name}</b><small>${esc(x.text)}</small>${t ? `<small class="t-${t.state}">${word[t.state]} (${fmt1(Math.abs(t.old))}${u} → ${fmt1(Math.abs(x.value))}${u})</small>` : ''}</div><em>${LEVEL[x.level]}</em></button>`;
    };
    const w = r.widths && Object.entries(r.widths).filter(([, v]) => v);
    const focus = focusOf(r.items, r.ratio);
    return `<div class="col stick"><section class="card shot-card">
        ${views.length ? `<div class="chips">${views.map((v) => `<button class="chip ${v === view ? 'on' : ''}" data-act="scan-view" data-v="${v}">${VIEW_KO[v]}</button>`).join('')}<button class="chip right ${lines ? 'on' : ''}" data-act="scan-lines">선 보기</button></div>
        <canvas id="shot-canvas" class="shot" role="img" aria-label="${VIEW_KO[view]} 사진 위에 자세 선을 그린 그림"></canvas>` : '<p class="muted">사진은 저장하지 않은 기록이에요.</p>'}</section></div>
      <div class="col">
        <section class="card scan-top"><small class="muted">${id ? fmtDate(cur.date) : '방금 찍은 결과'}</small><h2>${esc(r.type.title || '체형 분석 결과')}</h2>
          <p>${bad.length ? `신경 쓸 곳이 <b>${bad.length}가지</b> 보여요.` : '크게 신경 쓸 곳이 없어요. 자세가 좋아요!'}</p>${r.type.lines.map((l) => `<p class="muted">${esc(l)}</p>`).join('')}</section>
        <section class="card"><h2>자세</h2><div class="pitems">${items.map(row).join('')}</div>
          ${views.length && !shots.side ? '<p class="hint">옆모습을 찍으면 거북목과 허리 곡선도 볼 수 있어요.</p>' : ''}</section>
        ${focus.length ? `<section class="card"><h2>이렇게 해 보세요</h2>${focus.slice(0, 4).map((f) => `<div class="advice"><b>${f.title}</b><p>${esc(f.tip)}</p><div class="chips">${f.exIds.map((e) => `<a class="chip" href="#/ex/${e}">${esc(EX_BY_ID[e].name)}</a>`).join('')}</div></div>`).join('')}<p class="legend">운동하는 날 마지막에 한두 세트만 더해도 충분해요.</p></section>` : ''}
        ${w?.length ? `<section class="card"><h2>몸 너비 <small class="muted">앞에서 본 폭</small></h2><div class="gstats widths">${w.map(([k, v]) => { const o = prev?.widths?.[k]; const d = o ? v - o : 0; return `<div class="gstat"><small>${WIDTH_KO[k]}</small><b>${Math.round(v)}<span>cm</span></b>${o && Math.abs(d) >= 1 ? `<small class="${d > 0 ? 't-better' : ''}">${d > 0 ? '+' : '−'}${fmt1(Math.abs(d))}</small>` : ''}</div>`; }).join('')}</div><p class="legend">키를 기준으로 계산한 값이라 1~2cm는 다를 수 있어요. 옷이 헐렁하면 더 넓게 나와요.</p></section>`
    : !s.profile.heightCm ? '<p class="hint">통계 화면에 키를 넣으면 몸 너비를 cm로 알려 드려요.</p>' : ''}
        ${id ? `<div class="row"><button class="btn ghost grow" data-act="scan-home">목록으로</button><button class="btn ghost" data-act="scan-del">이 기록 삭제</button></div>`
    : `<section class="card"><label class="tick"><input type="checkbox" data-bind="scan-keep" ${keepPhotos ? 'checked' : ''}> 사진도 같이 저장 (이 폰에만)</label><button class="btn red block" data-act="scan-save">저장하기</button><div class="row"><button class="btn ghost grow" data-act="scan-live">다시 찍기</button><button class="btn ghost grow" data-act="scan-home">저장 안 함</button></div></section>`}
        <p class="legend">사진 한 장으로 어림잡은 값이고 의료 진단이 아니에요. 통증이 있으면 병원에서 확인해 주세요.</p>
      </div>`;
  }

  function drawShot() {
    const c = document.getElementById('shot-canvas');
    const shot = cur?.shots[view];
    if (!c || !shot) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = c.clientWidth * dpr;
    c.height = c.width / 0.6;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shot.canvas, 0, 0, c.width, c.height);
    if (lines && shot.frame) posture(ctx, shot.frame, view === 'side' ? viewOf(shot.frame) : view, cur.result.items, (p) => [p.x * c.height, p.y * c.height], c.height / 700);
  }

  app.bodyTabs.scan = {
    label: '체형 분석',
    html: () => (cur ? resultHtml() : intro()),
    mount: () => { drawShot(); addEventListener('resize', drawShot); },
    leave: () => removeEventListener('resize', drawShot),
  };

  // ---------- 계산 ----------
  async function analyze(raw, pose) {
    const s = load();
    await pose.setMode('IMAGE', { masks: true });
    const fr = {};
    for (const [k, { canvas, frames }] of Object.entries(raw)) {
      const still = pose.image(canvas);
      const f = average([...frames, still]);
      if (f) fr[k] = { ...f, mask: still?.mask || null };
      await wait(0);
    }
    if (!Object.keys(fr).length) throw new Error('사진에서 사람을 찾지 못했어요. 온몸이 나오게 다시 찍어 주세요.');
    const kg = lastKg(s);
    const result = analyzeBody({ ...fr, heightCm: s.profile.heightCm || 0, kg });
    const shots = {};
    for (const k of ['front', 'side', 'back']) {
      if (!fr[k]) continue;
      const { canvas, frame, box } = cropTo(raw[k].canvas, fr[k]);
      shots[k] = { canvas, frame };
      const l = k === 'side' && result.items.find((x) => x.id === 'lumbar');
      if (l) l.at = { x: (l.at.x - box.x) / box.h, wall: (l.at.wall - box.x) / box.h, y: (l.at.y - box.y) / box.h };
    }
    cur = { date: today(), kg, result, shots };
    [view] = Object.keys(shots);
    // 가장 신경 쓸 곳이 보이는 사진부터
    const worst = [...result.items].sort((a, b) => b.level - a.level)[0];
    if (worst?.level && shots[kindOf(worst.view)]) view = kindOf(worst.view);
    lines = true;
  }
  async function finish(raw, pose) {
    const b = busy('체형을 분석하는 중');
    try {
      await wait(30);
      await analyze(raw, pose);
      b.close();
      show();
      scrollTo(0, 0);
    } catch (e) {
      b.close();
      toast(e.message);
    }
  }

  // ---------- 카메라 촬영 ----------
  async function live() {
    if (document.querySelector('.cam')) return;
    const guide = new ScanGuide();
    const raw = {};
    let stop = () => {};
    let pose = null;
    let busyShot = false;
    let said = '';
    let saidAt = 0;
    let frame = null;
    let recent = [];
    const talk = (r, now) => {
      // 같은 말은 6초에 한 번만, 바뀐 말은 바로
      const text = r.hold > 0 ? '' : r.msg;
      if (!text || (text === said && now - saidAt < 6)) return;
      if (text !== said && now - saidAt < 1.6) return;
      stage.say(text === guide.step?.msg ? `${r.msg}. ${r.sub}` : r.msg, { cut: text !== said });
      said = text; saidAt = now;
    };
    const take = async (frames) => {
      if (busyShot || !guide.step || !stage.open) return;
      const list = frames || recent;
      if (!list.length) { stage.say('아직 몸이 안 보여요'); return; }
      busyShot = true;
      raw[guide.step.view] = { canvas: grab(stage.video), frames: list };
      stage.flash();
      tone(1320, { dur: 0.12 });
      navigator.vibrate?.(60);
      guide.next();
      recent = [];
      if (guide.step) {
        stage.say(`찍었어요. ${guide.step.msg}. ${guide.step.sub}`, { cut: true });
        said = guide.step.msg; saidAt = performance.now() / 1000 + 2;
        await wait(900);
        busyShot = false;
      } else {
        stage.say('다 찍었어요', { cut: true });
        await wait(700);
        await end();
      }
    };
    const end = async () => { stop(); await stage.close(); if (Object.keys(raw).length) await finish(raw, pose); };
    const bar = () => stage.bottom(`<ol class="cam-steps">${STEPS.map((x, i) => `<li class="${i < guide.i ? 'ok' : i === guide.i ? 'on' : ''}">${x.name}</li>`).join('')}</ol>
      <div class="cam-keys"><button class="btn ghost" data-c="skip">건너뛰기</button><button class="cam-shot" data-c="now" aria-label="지금 찍기"></button><button class="btn ghost" data-c="end">${Object.keys(raw).length ? '결과 보기' : '그만하기'}</button></div>`);
    const stage = new Stage({
      title: '체형 분석',
      onClose: () => stop(),
      onAct: (c) => {
        if (c === 'now') take().then(bar);
        if (c === 'skip') { guide.next(); recent = []; said = ''; if (guide.step) bar(); else end(); }
        if (c === 'end') end();
      },
    });
    bar();
    stage.msg('준비하는 중');
    try {
      [, pose] = await Promise.all([stage.camera({ height: 1080 }), readyPose((t, sub) => stage.open && stage.msg(t, sub))]);
      await pose.setMode('VIDEO');
    } catch (e) {
      if (stage.open) stage.msg('시작하지 못했어요', e.message, 'bad');
      return;
    }
    if (!stage.open) return;
    let beeped = 0;
    let step = guide.i;
    stop = eachFrame(stage.video, (t) => {
      if (!stage.open || busyShot || !guide.step) return;
      frame = pose.video(stage.video, t);
      const r = guide.feed(frame, t);
      if (frame) recent = [...recent.slice(-7), frame];
      stage.clear();
      if (frame) skeleton(stage.ctx, frame, stage.to, { u: stage.u, colorOf: () => (r.ok ? COLOR.ok : COLOR.white), alpha: 0.85 });
      stage.msg(r.hold > 0 ? String(r.count) : r.msg, r.sub, r.hold > 0 ? 'count' : r.ok ? 'ok' : '');
      if (r.hold > 0 && r.count !== beeped) { tone(880, { dur: 0.09, vol: 0.25 }); beeped = r.count; }
      if (!r.hold) beeped = 0;
      talk(r, t);
      if (r.frames) take(r.frames);
      if (step !== guide.i) { step = guide.i; bar(); }
    });
  }

  // ---------- 찍어 둔 파일 ----------
  async function fromFiles() {
    const files = await pickFiles('video/*,image/*', true);
    if (!files.length) return;
    const signal = { aborted: false };
    const b = busy('여는 중', { onCancel: () => { signal.aborted = true; b.close(); } });
    try {
      const pose = await readyPose(b.set);
      const raw = {};
      for (const file of files) {
        if (signal.aborted) return;
        if (file.type.startsWith('video')) {
          const v = document.createElement('video');
          await openVideo(v, file);
          await pose.setMode('VIDEO');
          const frames = [];
          await sampleVideo(v, { fps: 8, signal, onFrame: (t) => { if (t < 90) frames.push(pose.video(v, t) || { t, none: true }); }, onProgress: (p) => b.set('영상을 보는 중', '정면·옆·뒤를 찾고 있어요', p) });
          frames.sort((x, y) => x.t - y.t);
          for (const [k, x] of Object.entries(pickStills(frames.map((f) => (f.none ? null : f))))) {
            if (signal.aborted) return;
            await seek(v, x.t);
            await wait(80);
            raw[k] = { canvas: grab(v), frames: x.frames };
          }
          URL.revokeObjectURL(v.src);
        } else {
          await pose.setMode('IMAGE');
          const canvas = grab(await createImageBitmap(file));
          const f = pose.image(canvas);
          const k = f && kindOf(viewOf(f));
          if (k && k !== 'turn') raw[k] = { canvas, frames: [f] };
        }
      }
      if (signal.aborted) return;
      b.close();
      if (!Object.keys(raw).length) { toast('똑바로 서 있는 온몸을 찾지 못했어요'); return; }
      await finish(raw, pose);
    } catch (e) {
      b.close();
      toast(e.message);
    }
  }

  // ---------- 저장·열기 ----------
  async function save() {
    const id = uid();
    update((s) => { s.scans.push(toRecord(cur.result, { id, date: cur.date, kg: cur.kg })); }, { silent: true });
    if (keepPhotos) {
      try {
        for (const [v, x] of Object.entries(cur.shots)) await putPhoto({ id: `${id}-${v}`, date: cur.date, view: v, blob: await toBlob(x.canvas), lm: x.frame.lm, aspect: 0.6, kg: cur.kg, scan: id });
      } catch { toast('사진은 저장하지 못했어요. 폰 저장 공간을 확인해 주세요'); }
    }
    cur.id = id;
    toast('저장했어요');
    show();
  }
  async function openScan(id) {
    const r = load().scans.find((x) => x.id === id);
    if (!r) return;
    const shots = {};
    for (const p of (await listPhotos().catch(() => [])).filter((x) => x.scan === id)) shots[p.view] = { canvas: await createImageBitmap(p.blob), frame: { aspect: p.aspect, lm: p.lm, mask: null } };
    cur = { id, date: r.date, kg: r.kg, result: r, shots };
    view = ['front', 'side', 'back'].find((v) => shots[v]) || 'front';
    lines = true;
    show();
    scrollTo(0, 0);
  }

  Object.assign(app.actions, {
    'scan-live': live,
    'scan-file': fromFiles,
    'scan-view': (el) => { view = el.dataset.v; app.render(); },
    'scan-lines': () => { lines = !lines; app.render(); },
    'scan-item': (el) => { if (!cur.shots[el.dataset.v]) return; view = el.dataset.v; lines = true; app.render(); if (innerWidth < 800) document.getElementById('shot-canvas')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    'scan-home': () => { cur = null; show(); scrollTo(0, 0); },
    'scan-open': (el) => openScan(el.dataset.id),
    'scan-save': save,
    'scan-del': async () => {
      if (!(await confirmBox('이 분석 기록과 함께 저장한 사진을 지울까요?'))) return;
      const { id } = cur;
      update((s) => { s.scans = s.scans.filter((x) => x.id !== id); }, { silent: true });
      for (const v of Object.keys(VIEW_KO)) await removePhoto(`${id}-${v}`).catch(() => {});
      cur = null;
      show();
    },
  });
  app.changes['scan-keep'] = (el) => { keepPhotos = el.checked; };
  app.resets.push(() => { cur = null; });
}
