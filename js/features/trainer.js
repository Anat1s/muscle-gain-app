// AI 트레이너(#/trainer) 와 홈의 '오늘의 트레이너'
// 빠른 질문은 폰 안에서 바로 계산하고(무료), 직접 쓴 질문만 Claude 에게 보냄. 제안은 [적용]을 눌러야만 반영
import { load, update, uid, today, dateKey } from '../store.js';
import { EX_BY_ID } from '../data/exercises.js';
import { routineMinutes } from '../data/routines.js';
import { targets, dayTotals } from '../analysis.js';
import { esc, fmt1, fmtDate, I, header, progress, toast, confirmBox, copyText } from '../ui.js';
import { getKey, askJSON } from '../claude.js';
import {
  todayTip, weekReview, painText, quickAnswer, QUICK_ASK, SYSTEM, SCHEMA, chatHistory, questionText, askText,
  parseAnswer, checkAnswer, applyProposal, undoProposal, trimChat,
} from '../trainer-core.js';

const KIND = {
  meal: ['식단', '추가', '식단에 추가했어요'],
  kcal: ['목표 칼로리', '바꾸기', '하루 목표를 바꿨어요'],
  weight: ['다음 무게', '정하기', '다음 운동 때 이 무게로 채워 둘게요'],
  swap: ['운동 바꾸기', '바꾸기', '루틴을 바꿨어요'],
  routine: ['루틴', '저장', '루틴에 저장했어요'],
};
const EXAMPLES = ['3주째 체중이 그대로야. 뭘 바꿔야 해?', '아침에 입맛이 없는데 뭘 먹으면 좋아?', '벤치프레스 대신 할 만한 운동 있어?'];
const name = (id) => EX_BY_ID[id]?.name || id;
const reps = (r) => String(r).replace('-', '~');
const food = (i) => `${i.name.replace(/ \((.+)\)$/, ' $1')}${i.qty !== 1 ? `\u00a0×${fmt1(i.qty)}` : ''}`; // '쌀밥 (1공기 (210g))' → '쌀밥 1공기 (210g)'

// 답에 든 굵은 글씨와 목록만 살리고 나머지는 글 그대로
export function rich(text) {
  const inline = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '$1');
  const out = [];
  let list = null;
  const flush = () => { if (list) out.push(`<${list.tag}>${list.items.map((x) => `<li>${x}</li>`).join('')}</${list.tag}>`); list = null; };
  for (const raw of String(text).split('\n')) {
    const l = raw.trim();
    const m = /^(?:([-*•])|\d{1,2}[.)])\s+(.+)/.exec(l);
    if (m) {
      const tag = m[1] ? 'ul' : 'ol';
      if (list?.tag !== tag) { flush(); list = { tag, items: [] }; }
      list.items.push(inline(m[2]));
    } else if (l) { flush(); out.push(`<p>${inline(l.replace(/^#+\s*/, ''))}</p>`); }
  }
  flush();
  return out.join('');
}

export function register(app) {
  let draft = '';
  let asking = null; // 답을 기다리는 중 { ctl }
  let error = '';
  let sent = false; // Claude 앱으로 보냈는지
  let paste = null; // 붙여넣기 칸을 보여 줄 때의 내용
  let follow = true; // 화면을 그린 뒤 마지막 질문으로 내려갈지

  const here = () => app.route.name === 'trainer';
  const show = () => { if (here()) app.render({ keepScroll: true }); };
  const find = (s, id) => s.chat.find((m) => m.id === id);
  const pending = (s) => s.chat.find((m) => m.pending);
  const say = (s, m) => { s.chat.push({ id: uid(), at: Date.now(), ...m }); trimChat(s); };

  // ---------- 그리기 ----------
  function detail(p) {
    if (p.kind === 'meal') return [`${Math.round(p.kcal)}kcal · 단백질 ${Math.round(p.p)}g`, p.items.map(food).join(' · ')];
    if (p.kind === 'kcal') return [`${Math.round(p.from)} → ${p.kcal}kcal`];
    if (p.kind === 'weight') return [`${name(p.exId)} ${p.from ? `${fmt1(p.from)} → ` : ''}${fmt1(p.kg)}kg`];
    if (p.kind === 'swap') return [`${name(p.from)} → ${name(p.to)}`, `'${p.routine}' 루틴에서`];
    return [`운동 ${p.items.length}개 · 약 ${routineMinutes(p)}분`, p.items.map((i) => `${name(i.exId)} ${i.sets}×${reps(i.reps)}`).join(' · ')];
  }
  function card(m, p, i) {
    const [kind, act, done] = KIND[p.kind];
    const [main, sub] = detail(p);
    const at = `data-id="${m.id}" data-i="${i}"`;
    return `<div class="tr-card ${p.done ? 'done' : ''}">
        <div><small>${kind}</small><b>${esc(p.title)}</b><span>${esc(main)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}${p.why ? `<p>${esc(p.why)}</p>` : ''}${p.note ? `<p class="t-warn">${esc(p.note)}</p>` : ''}</div>
        ${p.done ? `<div class="tr-did"><b>✓ ${done}</b><span>${p.kind === 'routine' ? `<button class="link" data-act="start-routine" data-id="${p.undo?.id}">지금 시작</button>` : p.kind === 'meal' ? '<a class="link" href="#/diet">식단 보기</a>' : ''}<button class="link dim" data-act="trainer-undo" ${at}>되돌리기</button></span></div>`
    : `<button class="btn red small" data-act="trainer-apply" ${at}>${act}</button>`}</div>`;
  }
  function message(m, last) {
    if (m.role === 'user') return `<div class="tr-me" data-id="${m.id}">${esc(m.text)}</div>`;
    const other = m.proposals?.length && !m.proposals.some((p) => p.done);
    const more = last && !asking ? [
      other ? `<button class="chip" data-act="trainer-other" data-id="${m.id}">다른 걸로</button>` : '',
      m.quick ? `<button class="chip" data-act="trainer-deep" data-q="${esc(QUICK_ASK.find((q) => q.id === m.quick)?.text || '')}">Claude에게 더 물어보기</button>` : '',
    ].join('') : '';
    return `<div class="tr-it ${m.role}"><div class="tr-text">${rich(m.text)}</div>
        ${m.rows?.length ? rows(m.rows) : ''}
        ${m.proposals?.length ? `<div class="tr-cards">${m.proposals.map((p, i) => card(m, p, i)).join('')}</div>` : ''}
        <div class="tr-foot"><small>${m.role === 'claude' ? 'Claude의 답' : '내 기록으로 바로 계산'}</small>${more}</div></div>`;
  }
  const rows = (list) => `<ul class="tr-rows">${list.map((r) => `<li class="${r.level}"><b>${esc(r.label)}</b><span>${esc(r.text)}</span></li>`).join('')}</ul>`;
  // 대답을 기다리는 질문 아래에 나오는 칸
  function waiting(q) {
    if (asking) return '<div class="tr-it wait"><p><span class="spin"></span> Claude가 기록을 보고 있어요…</p><button class="chip" data-act="trainer-stop">취소</button></div>';
    if (getKey()) return `<div class="tr-it wait"><p class="${error ? 't-warn' : ''}">${esc(error || '아직 답을 받지 못한 질문이에요.')}</p><button class="btn red small" data-act="trainer-retry">다시 묻기</button> <button class="btn ghost small" data-act="trainer-drop">그만두기</button></div>`;
    return `<div class="tr-it wait"><b>Claude 앱에 물어볼게요</b>
        <ol class="howto"><li><b>아래 버튼을 누르고 Claude를 고르세요.</b><span>질문과 내 기록 요약이 같이 들어가요.</span></li><li><b>답이 오면 복사하세요.</b><span>답 아래의 복사 버튼을 누르면 돼요.</span></li><li><b>여기로 돌아와 붙여넣으세요.</b><span>추천 메뉴나 무게를 바로 적용할 수 있어요.</span></li></ol>
        <button class="btn ${sent ? 'ghost' : 'red'} block" data-act="trainer-share">${sent ? '다시 보내기' : 'Claude 앱으로 보내기'}</button>
        ${paste !== null ? `<textarea data-bind="trainer-paste" rows="4" placeholder="받은 답을 길게 눌러 붙여넣으세요" aria-label="받은 답">${esc(paste)}</textarea>` : ''}
        <button class="btn ${sent ? 'red' : ''} block" data-act="trainer-paste">${paste !== null ? '이 답 읽기' : '답 붙여넣기'}</button>
        ${error ? `<p class="hint lv-warn">${esc(error)}</p>` : ''}
        <p class="muted small">설정에서 <a class="link" href="#/settings">API 키를 연결</a>하면 여기서 바로 답이 와요. 답 한 번에 대략 50~100원이에요. <button class="link dim" data-act="trainer-drop" data-q="${esc(q.text)}">질문 취소</button></p></div>`;
  }
  const intro = () => `<section class="card tr-intro"><span class="tr-face">${I.chat}</span><h2>무엇이든 물어보세요</h2>
      <p class="muted">먹은 것, 체중, 운동 기록을 보고 답해요. 추천은 '추가'나 '바꾸기'를 눌러야만 앱에 들어가요.</p>
      <div class="tr-ex">${EXAMPLES.map((q) => `<button class="chip" data-act="trainer-fill" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <p class="muted small">아래 빠른 질문은 폰 안에서 바로 계산해요(무료). 직접 쓴 질문은 Claude가 답하고, 그때만 기록 요약이 전송돼요.</p></section>`;
  const inputBar = () => `<form class="tr-bar" data-form="trainer">
      <div class="chips scroll">${QUICK_ASK.map((q) => `<button type="button" class="chip" data-act="trainer-quick" data-id="${q.id}">${q.text}</button>`).join('')}</div>
      <div class="tr-in"><textarea name="q" rows="1" maxlength="1000" placeholder="트레이너에게 물어보기" aria-label="질문" enterkeyhint="send" data-bind="trainer-q">${esc(draft)}</textarea>
        <button class="btn red" aria-label="보내기" ${asking ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M12 20V5M5.500 11 12 4.500 18.500 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></form>`;
  // 넓은 화면의 오른쪽: 트레이너가 보고 있는 내 기록
  function side(s) {
    const tg = targets(s);
    const tot = dayTotals(s, today());
    const r = weekReview(s);
    return `<div class="col stick tr-side">
        <section class="card"><h2>오늘</h2>${progress('칼로리', tot.kcal, tg?.kcal, 'kcal')}${progress('단백질', tot.p, tg?.protein, 'g')}</section>
        <section class="card"><h2>최근 7일</h2>${rows(r.rows)}<p class="hint">${esc(r.next)}</p></section></div>`;
  }
  function log(s) {
    const q = pending(s);
    let day = '';
    return s.chat.map((m, i) => {
      const d = dateKey(new Date(m.at));
      const sep = d === day || (!day && d === today()) ? '' : `<p class="tr-day">${d === today() ? '오늘' : fmtDate(d)}</p>`;
      day = d;
      return sep + message(m, i === s.chat.length - 1);
    }).join('') + (q ? waiting(q) : '');
  }
  app.views.trainer = () => {
    const s = load();
    return `${header('AI 트레이너', { back: '#/home', right: s.chat.length ? `<button class="icon-btn" data-act="trainer-clear" aria-label="대화 지우기">${I.trash}</button>` : '' })}
      <main class="page wide2 tr">
        <div class="col tr-chat">${s.chat.length ? `<div class="tr-log" aria-live="polite">${log(s)}</div>` : intro()}
          <p class="legend tr-legend">트레이너는 진단을 할 수 없어요. 아픈 곳이 있으면 운동을 멈추고 병원에서 확인해 주세요.</p>
          ${inputBar()}</div>
        ${side(s)}
      </main>`;
  };
  const grow = (el) => { el.style.height = 'auto'; el.style.height = `${Math.min(140, el.scrollHeight + 2)}px`; };
  app.mounts.trainer = () => {
    const box = document.querySelector('.tr-in textarea');
    if (draft) grow(box);
    // 컴퓨터에서는 엔터로 보내기 (한글 조합 중에는 아님)
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); box.form.requestSubmit(); } });
    if (!follow) return;
    follow = false;
    requestAnimationFrame(() => {
      const all = document.querySelectorAll('.tr-me');
      const el = all[all.length - 1];
      if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - document.querySelector('.top').offsetHeight - 10));
    });
  };
  app.leaves.trainer = (_, next) => { if (next?.name !== 'trainer') { follow = true; error = ''; } };

  // ---------- 묻고 답하기 ----------
  function go() {
    follow = true;
    if (here()) app.render({ keepScroll: true }); else location.hash = '#/trainer';
  }
  function quick(id) {
    const q = QUICK_ASK.find((x) => x.id === id);
    if (!q) return;
    update((s) => { say(s, { role: 'user', text: q.text }); say(s, { role: 'app', quick: id, shift: 0, ...quickAnswer(id, s) }); }, { silent: true });
    go();
  }
  function answer(data) {
    const r = checkAnswer(load(), data);
    update((s) => { const q = pending(s); if (q) delete q.pending; say(s, { role: 'claude', ...r }); }, { silent: true });
    error = '';
    sent = false;
    paste = null;
    if (here()) go(); else toast('트레이너의 답이 왔어요');
  }
  async function askNow() {
    const s = load();
    const i = s.chat.findIndex((m) => m.pending);
    if (i < 0 || asking) return;
    const me = (asking = { ctl: new AbortController() });
    error = '';
    go();
    try {
      const data = await askJSON({
        system: SYSTEM, schema: SCHEMA, signal: me.ctl.signal, fail: '이번에는 답을 받지 못했어요. 다시 시도해 주세요',
        messages: [...chatHistory(s.chat.slice(0, i)), { role: 'user', content: questionText(s, s.chat[i].text) }],
      });
      if (asking !== me) return;
      asking = null;
      answer(data);
    } catch (e) {
      if (asking !== me) return;
      asking = null;
      error = e.canceled ? '' : e.message;
      show();
    }
  }
  // 처음 한 번은 무엇이 전송되는지 알려 줌
  async function allowed() {
    if (load().prefs.trainerOk) return true;
    const ok = await confirmBox('질문을 보낼 때 내 기록 요약과 지난 대화도 Claude로 전송돼요. 성별·나이·키·체중·목표, 최근 식단·운동·체중, 루틴, 자세 체크 결과예요. 사진과 영상은 보내지 않아요. 보낼까요?');
    if (ok) update((s) => { s.prefs.trainerOk = true; }, { silent: true });
    return ok;
  }
  async function send(text) {
    const q = String(text).trim();
    if (!q || asking) return;
    if (!(await allowed())) return;
    draft = '';
    error = '';
    sent = false;
    paste = null;
    const pain = painText(q);
    update((s) => {
      const old = pending(s);
      if (old) delete old.pending; // 답을 받지 않은 옛 질문은 그대로 두고 새 질문으로
      say(s, { role: 'user', text: q, pending: true });
      if (pain) say(s, { role: 'app', text: pain });
    }, { silent: true });
    if (getKey()) askNow(); else go();
  }

  app.forms.trainer = (f) => send(f.q.value);
  Object.assign(app.inputs, {
    'trainer-q': (el) => { draft = el.value; grow(el); },
    'trainer-paste': (el) => { paste = el.value; },
  });
  Object.assign(app.actions, {
    'trainer-quick': (el) => { if (!asking) quick(el.dataset.id); },
    'trainer-deep': (el) => send(el.dataset.q),
    'trainer-fill': (el) => {
      draft = el.dataset.q;
      if (!here()) { location.hash = '#/trainer'; setTimeout(() => document.querySelector('.tr-in textarea')?.focus(), 60); return; }
      app.render({ keepScroll: true });
      document.querySelector('.tr-in textarea').focus();
    },
    'trainer-other': (el) => {
      const m = find(load(), el.dataset.id);
      if (!m) return;
      if (!m.quick) { send('다른 걸로 추천해 줘'); return; }
      update((s) => { const x = find(s, m.id); x.shift = (x.shift || 0) + 1; Object.assign(x, quickAnswer(x.quick, s, { shift: x.shift })); }, { silent: true });
      show();
    },
    'trainer-apply': (el) => {
      try {
        update((s) => { const p = find(s, el.dataset.id).proposals[el.dataset.i]; if (p.done) return; p.undo = applyProposal(s, p); p.done = true; }, { silent: true });
      } catch (e) { toast(e.message); return; }
      show();
    },
    'trainer-undo': (el) => {
      update((s) => { const p = find(s, el.dataset.id).proposals[el.dataset.i]; if (!p.done) return; undoProposal(s, p.undo); delete p.undo; p.done = false; }, { silent: true });
      show();
      toast('되돌렸어요');
    },
    'trainer-share': async () => {
      const s = load();
      const i = s.chat.findIndex((m) => m.pending);
      if (i < 0) return;
      const text = askText(s, s.chat[i].text, s.chat.slice(0, i));
      const copied = await copyText(text);
      error = '';
      if (!navigator.share) {
        if (copied) { sent = true; toast('질문을 복사했어요. Claude를 열어 붙여넣으세요'); } else error = '이 브라우저에서는 보낼 수 없어요. 설정에서 API 키를 연결해 주세요';
        return show();
      }
      try {
        await navigator.share({ text });
        sent = true;
        if (copied) toast('질문이 비어 있으면 붙여넣기 하세요');
      } catch (e) {
        if (e.name === 'AbortError') return;
        sent = copied;
        error = copied ? '바로 보내지 못해서 질문을 복사해 뒀어요. Claude를 열어 붙여넣으세요' : '보내지 못했어요. 다시 눌러 주세요';
      }
      show();
    },
    'trainer-paste': async () => {
      let t = paste?.trim() || '';
      if (!t) { try { t = (await navigator.clipboard.readText()).trim(); } catch { /* 권한 없음 */ } }
      if (!t) { if (paste === null) { paste = ''; show(); document.querySelector('[data-bind="trainer-paste"]')?.focus(); } else toast('답을 칸에 붙여넣어 주세요'); return; }
      try {
        const r = parseAnswer(t);
        answer(r);
        if (r.cut) toast('추천 카드 부분은 잘려서 글만 가져왔어요');
      } catch (e) { error = e.message; show(); }
    },
    'trainer-stop': () => { asking?.ctl.abort(); asking = null; show(); },
    'trainer-retry': askNow,
    'trainer-drop': () => {
      const q = pending(load());
      if (!q) return;
      draft = q.text;
      error = '';
      update((s) => { s.chat = s.chat.filter((m, i) => m.id !== q.id && !(i > 0 && s.chat[i - 1].id === q.id && m.role === 'app' && !m.quick)); }, { silent: true });
      show();
    },
    'trainer-clear': async () => {
      if (!(await confirmBox('대화를 모두 지울까요? 이미 적용한 식단이나 루틴은 그대로 남아요.'))) return;
      asking?.ctl.abort();
      asking = null;
      error = '';
      update((s) => { s.chat = []; }, { silent: true });
      show();
    },
  });

  // ---------- 홈의 한마디 ----------
  app.trainerCard = (s) => {
    const t = todayTip(s);
    if (!t) return '';
    return `<section class="card tr-tip"><a class="tr-face" href="#/trainer" aria-label="AI 트레이너">${I.chat}</a>
        <div><small>오늘의 트레이너</small><p>${esc(t.text)}</p>${t.move ? `<p class="muted">${esc(t.move)}</p>` : ''}
        <div class="row">${t.idea ? '<button class="btn small" data-act="trainer-quick" data-id="menu">메뉴 보기</button>' : ''}<a class="btn small ghost" href="#/trainer">물어보기</a></div></div></section>`;
  };
}
