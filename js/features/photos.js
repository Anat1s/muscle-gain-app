// 몸 변화 사진(#/body/photos): 찍기, 날짜별 보관, 두 날짜 비교. 사진은 이 폰의 IndexedDB 에만 있음
import { load, today, uid, dateKey } from '../store.js';
import { esc, fmt1, fmtDate, shortDate, I, toast, busy, askBox, confirmBox } from '../ui.js';
import { tone } from '../sound.js';
import { putPhoto, listPhotos, removePhoto, clearPhotos, weightNear, VIEW_KO } from '../photos.js';
import { grab, toBlob, pickFiles, hasCamera } from '../pose/camera.js';
import { readyPose, cropTo, cropCenter } from '../pose/shot.js';
import { viewOf, average } from '../pose/posture.js';
import { poseLoaded } from '../pose/engine.js';
import { Stage } from '../pose/stage.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const ORDER = Object.keys(VIEW_KO);
const kgText = (kg) => (kg ? `${fmt1(kg)}kg` : '');

export function register(app) {
  let list = [];
  const urls = new Map(); // id → 화면에 보여 줄 주소
  let view = null;
  let pair = [null, null]; // 비교할 두 사진 id
  let side = false; // 나란히 보기
  const url = (p) => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
  const drop = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
  const byId = (id) => list.find((p) => p.id === id);
  const inView = (v) => list.filter((p) => p.view === v);

  // 날짜가 두 개 이상인 방향 중에서 고르고, 처음과 가장 최근을 비교
  function settle() {
    const days = (v) => new Set(inView(v).map((p) => p.date)).size;
    if (!view || !inView(view).length) view = ['front', 'side', 'back'].sort((a, b) => days(b) - days(a))[0];
    const l = inView(view);
    if (!pair.every((id) => l.some((p) => p.id === id)) || pair[0] === pair[1]) pair = [l[0]?.id, l.at(-1)?.id];
  }

  const cap = (p) => `${shortDate(p.date)}${p.kg ? ` · ${kgText(p.kg)}` : ''}`;
  function compare() {
    const l = inView(view);
    const [a, b] = pair.map(byId);
    const tabs = `<div class="chips">${Object.entries(VIEW_KO).map(([k, n]) => `<button class="chip ${k === view ? 'on' : ''}" data-act="ph-view" data-v="${k}">${n} ${inView(k).length || ''}</button>`).join('')}${a !== b ? `<button class="chip right ${side ? 'on' : ''}" data-act="ph-side">나란히</button>` : ''}</div>`;
    if (!a) return `<section class="card shot-card">${tabs}<p class="muted center pad">${VIEW_KO[view]} 사진이 아직 없어요.</p></section>`;
    if (a === b) return `<section class="card shot-card">${tabs}<div class="cmp"><img src="${url(a)}" alt="${fmtDate(a.date)} ${VIEW_KO[view]} 사진"><span class="cmp-cap l">${cap(a)}</span></div><p class="muted center">2주쯤 뒤에 같은 곳에서 한 장 더 찍으면 비교할 수 있어요.</p></section>`;
    const pick = (i) => `<select data-bind="ph-pick" data-i="${i}" aria-label="${i ? '나중' : '처음'} 사진">${l.map((p) => `<option value="${p.id}" ${p.id === pair[i] ? 'selected' : ''}>${esc(cap(p))}</option>`).join('')}</select>`;
    const diff = a.kg && b.kg ? b.kg - a.kg : 0;
    const days = Math.round((Date.parse(b.date) - Date.parse(a.date)) / 864e5);
    return `<section class="card shot-card">${tabs}
      <div class="cmp ${side ? 'two' : ''}" style="--x:50%"><img src="${url(a)}" alt="${fmtDate(a.date)} 사진"><img class="b" src="${url(b)}" alt="${fmtDate(b.date)} 사진">
        <span class="cmp-cap l">${cap(a)}</span><span class="cmp-cap r">${cap(b)}</span>${side ? '' : '<i class="cmp-bar"></i><input type="range" min="0" max="100" step="0.5" value="50" data-bind="ph-wipe" aria-label="두 사진 넘겨 보기">'}</div>
      <p class="center big-diff">${days}일 동안 ${diff ? `<b class="${diff > 0 ? 't-better' : ''}">${diff > 0 ? '+' : '−'}${fmt1(Math.abs(diff))}kg</b>` : '몸이 이렇게 달라졌어요'}</p>
      <div class="row">${pick(0)}${pick(1)}</div>
      <button class="btn ghost block" data-act="ph-share">비교 사진 만들기</button></section>`;
  }
  function side2() {
    const days = [...new Set(list.map((p) => p.date))].reverse();
    return `<section class="card">${hasCamera() ? `<button class="btn red block" data-act="ph-shoot">${I.cam} 사진 찍기</button>` : ''}<button class="btn ghost block" data-act="ph-add">앨범에서 고르기</button>
        <p class="legend">사진은 이 폰에만 있어요. 앱을 지우거나 브라우저 기록을 지우면 사진도 없어지니, 오래 두고 싶은 사진은 눌러서 폰에 따로 저장해 두세요.</p></section>
      ${days.map((d) => `<section class="card"><h2>${fmtDate(d)}</h2><div class="thumbs">${list.filter((p) => p.date === d).sort((a, b) => ORDER.indexOf(a.view) - ORDER.indexOf(b.view)).map((p) => `<button data-act="ph-open" data-id="${p.id}"><img src="${url(p)}" alt="${VIEW_KO[p.view]} 사진" loading="lazy"><small>${VIEW_KO[p.view]}</small></button>`).join('')}</div></section>`).join('')}`;
  }
  const empty = () => `<div class="col"><section class="card"><h2>몸 변화 사진</h2><p class="muted">2주에 한 번, 같은 곳에서 찍어 두면 체중계 숫자보다 변화가 잘 보여요. 머리와 발끝 높이를 앱이 똑같이 맞춰 줘서 두 날짜를 겹쳐 볼 수 있어요.</p>
      ${hasCamera() ? `<button class="btn red block" data-act="ph-shoot">${I.cam} 첫 사진 찍기</button>` : ''}<button class="btn ghost block" data-act="ph-add">앨범에서 고르기</button><p class="legend">사진은 이 폰 안에만 저장되고 어디로도 보내지 않아요.</p></section></div>
    <div class="col"><section class="card"><h2>잘 찍는 방법</h2><ol class="howto"><li><b>아침에, 밥 먹기 전에</b><span>몸이 가장 가벼울 때라 비교하기 좋아요.</span></li><li><b>같은 곳, 같은 옷</b><span>빛과 옷이 같아야 몸만 비교돼요.</span></li><li><b>폰은 허리 높이, 2m 뒤에서</b><span>머리부터 발끝까지 나오게 찍어 주세요.</span></li></ol></section></div>`;
  const draw = () => {
    const box = document.getElementById('ph');
    if (!box) return;
    if (!list.length) { box.innerHTML = empty(); return; }
    settle();
    box.innerHTML = `<div class="col stick">${compare()}</div><div class="col">${side2()}</div>`;
  };
  async function reload() {
    try { list = await listPhotos(); } catch { list = []; toast('사진 보관함을 열지 못했어요'); }
    draw();
  }

  app.bodyTabs.photos = {
    label: '몸 사진',
    html: () => '<div id="ph" class="full wide2-in"><p class="muted center pad">사진을 불러오는 중</p></div>',
    mount: reload,
    keep: () => !!document.getElementById('ph'),
    leave: () => { drop(); list = []; },
  };

  // ---------- 더하기 ----------
  // 그림 한 장 → 몸에 맞춰 자른 사진. 사람을 못 찾으면 가운데만 자름
  async function shape(src, frames = null) {
    let f = frames && average(frames);
    if (!f && poseLoaded()) { const pose = await readyPose(); await pose.setMode('IMAGE'); f = pose.image(src); }
    if (!f) return { canvas: cropCenter(src) };
    const { canvas, frame } = cropTo(src, f);
    return { canvas, lm: frame.lm, view: { front: 'front', back: 'back', left: 'side', right: 'side' }[viewOf(f)] };
  }
  const store = async (x, { view: v, date, kg }) => putPhoto({ id: uid(), date, view: v, blob: await toBlob(x.canvas), lm: x.lm || null, aspect: 0.6, kg });

  async function fromAlbum() {
    const files = await pickFiles('image/*', true);
    if (!files.length) return;
    const b = busy('사진을 여는 중');
    try { await readyPose(b.set); } catch { /* 인터넷이 없으면 몸에 맞춰 자르기만 못 함 */ }
    b.close();
    let n = 0;
    for (const file of files) {
      try {
        const x = await shape(grab(await createImageBitmap(file)));
        const src = x.canvas.toDataURL('image/webp', 0.7);
        const date = dateKey(new Date(Math.min(file.lastModified || Date.now(), Date.now())));
        const r = await askBox(`<img class="ask-img" src="${src}" alt="고른 사진"><div class="row"><label class="field grow"><span>찍은 날</span><input type="date" name="date" value="${date}" max="${today()}"></label>
          <label class="field"><span>방향</span><select name="view">${Object.entries(VIEW_KO).map(([k, t]) => `<option value="${k}" ${k === (x.view || 'front') ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
          <div class="row end"><button class="btn ghost" data-v="">빼기</button><button class="btn red" data-v="ok">저장</button></div>`);
        if (!r) continue;
        await store(x, { view: r.view, date: r.date || date, kg: weightNear(load(), r.date || date) });
        n++;
      } catch { toast('열 수 없는 사진이 있어요'); }
    }
    if (n) { toast(`${n}장 저장했어요`); pair = [null, null]; drop(); reload(); }
  }

  async function shoot() {
    if (document.querySelector('.cam')) return;
    let v = 'front';
    let sec = 3;
    let going = false;
    let saved = 0;
    const last = () => inView(v).at(-1);
    const bar = () => stage.bottom(`${last() ? `<figure class="cam-last"><img src="${url(last())}" alt=""><figcaption>지난번</figcaption></figure>` : ''}
      <div class="cam-opts"><div class="seg">${Object.entries(VIEW_KO).map(([k, t]) => `<button class="${k === v ? 'on' : ''}" data-c="v-${k}">${t}</button>`).join('')}</div>
      <div class="seg">${[0, 3, 10].map((n) => `<button class="${n === sec ? 'on' : ''}" data-c="t-${n}">${n ? `${n}초` : '바로'}</button>`).join('')}</div></div>
      <div class="cam-keys"><span></span><button class="cam-shot" data-c="shot" aria-label="찍기"></button><button class="btn ghost" data-c="end">${saved ? '다 찍음' : '닫기'}</button></div>`);
    const hello = () => stage.msg(`${VIEW_KO[v]} 사진`, '머리부터 발끝까지 나오게 서 주세요');
    const stage = new Stage({
      title: '몸 사진 찍기',
      onClose: () => { if (saved) { pair = [null, null]; drop(); reload(); } },
      onAct: (c) => {
        if (c === 'end') stage.close();
        else if (c === 'shot') take();
        else if (c[0] === 'v') { v = c.slice(2); hello(); } else sec = Number(c.slice(2));
        if (stage.open && !going) bar();
      },
    });
    bar();
    stage.msg('준비하는 중');
    async function take() {
      if (going) return;
      going = true;
      for (let n = sec; n > 0 && stage.open; n--) { stage.msg(String(n), VIEW_KO[v], 'count'); tone(880, { dur: 0.09, vol: 0.25 }); await wait(1000); }
      if (!stage.open) return;
      const shot = grab(stage.video);
      stage.flash();
      tone(1320, { dur: 0.12 });
      try {
        await store(await shape(shot), { view: v, date: today(), kg: weightNear(load(), today()) });
        saved++;
        const next = { front: 'side', side: 'back' }[v];
        stage.msg('저장했어요', next ? `이제 ${VIEW_KO[next]}모습을 찍어 볼까요?` : '다 찍었으면 오른쪽 아래를 눌러 주세요', 'ok');
        stage.say(next ? `저장했어요. 이제 ${VIEW_KO[next]}모습이에요.` : '저장했어요');
        if (next) v = next;
        else going = false;
      } catch { stage.msg('저장하지 못했어요', '폰 저장 공간을 확인해 주세요', 'bad'); }
      going = false;
      if (stage.open) bar();
    }
    try {
      await stage.camera({ height: 1080 });
      hello();
      // 몸에 맞춰 자르는 데 쓰는 파일은 뒤에서 받아 둠 (없어도 찍을 수 있음)
      readyPose().catch(() => {});
    } catch (e) { stage.msg('카메라를 열지 못했어요', e.message, 'bad'); }
  }

  // ---------- 보기·비교 사진 ----------
  async function give(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('폰에 저장했어요');
  }
  async function open(id) {
    const p = byId(id);
    if (!p) return;
    const r = await askBox(`<img class="ask-img" src="${url(p)}" alt="${VIEW_KO[p.view]} 사진"><p class="center"><b>${fmtDate(p.date)}</b> ${VIEW_KO[p.view]}${p.kg ? ` · ${kgText(p.kg)}` : ''}</p>
      <div class="row"><button class="btn ghost grow" data-v="del">삭제</button><button class="btn ghost grow" data-v="save">폰에 저장</button><button class="btn red grow" data-v="">닫기</button></div>`);
    if (r?.v === 'save') give(p.blob, `몸사진-${p.date}-${VIEW_KO[p.view]}.webp`);
    if (r?.v === 'del' && (await confirmBox('이 사진을 지울까요? 되돌릴 수 없어요.'))) { await removePhoto(id); drop(); reload(); }
  }
  async function share() {
    const two = pair.map(byId);
    const [W, H, bar] = [720, 1200, 110];
    const c = document.createElement('canvas');
    c.width = W * 2 + 12;
    c.height = H + bar;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f1013';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, p] of two.entries()) {
      const x = i * (W + 12);
      ctx.drawImage(await createImageBitmap(p.blob), x, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = '700 40px Pretendard, system-ui, sans-serif';
      ctx.fillText(`${fmtDate(p.date)}${p.kg ? `  ${kgText(p.kg)}` : ''}`, x + W / 2, H + bar / 2);
    }
    const blob = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.9); });
    give(blob, `몸변화-${two[0].date}-${two[1].date}.jpg`);
  }

  Object.assign(app.actions, {
    'ph-shoot': shoot,
    'ph-add': fromAlbum,
    'ph-open': (el) => open(el.dataset.id),
    'ph-view': (el) => { view = el.dataset.v; pair = [null, null]; draw(); },
    'ph-side': () => { side = !side; draw(); },
    'ph-share': share,
  });
  app.inputs['ph-wipe'] = (el) => el.parentNode.style.setProperty('--x', `${el.value}%`);
  app.changes['ph-pick'] = (el) => { pair[Number(el.dataset.i)] = el.value; const [a, b] = pair.map(byId); if (a.date > b.date) pair.reverse(); draw(); };
  app.resets.push(() => { list = []; drop(); return clearPhotos(); });
}
