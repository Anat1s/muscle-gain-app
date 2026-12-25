// 카메라 앞에서 운동하는 동안: 자리를 잡게 안내하고, 횟수를 세고, 고칠 점을 한마디씩 (화면과 무관한 계산)
import { J } from './joints.js';
import { analyzeForm, specOf } from './form.js';
import { frameAt } from './form-view.js';
import { CHECKS, wordsOf } from './form-rules.js';

const ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
const TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
export const koNum = (n) => (n > 0 && n < 100 ? TENS[Math.floor(n / 10)] + ONES[n % 10] : String(n));

// 앞에서도 옆에서도 볼 것이 있는 운동인지: { side: [이름...], front: [이름...] }
export function viewsOf(exId) {
  const spec = specOf(exId);
  const out = {};
  if (!spec || spec.none) return out;
  const names = (v) => [...new Set(spec.checks.filter((id) => !CHECKS[id].view || CHECKS[id].view === v).map((id) => CHECKS[id].name))];
  out[spec.view] = names(spec.view);
  const other = spec.view === 'side' ? 'front' : 'side';
  if (spec.checks.some((id) => CHECKS[id].view === other)) out[other] = names(other);
  return out;
}

const LEGS = new Set(['thigh', 'shin', 'foot']);
const needLegs = (spec) => spec.checks.some((id) => CHECKS[id].part.some((p) => LEGS.has(p)) || ['sag', 'pike', 'extOver', 'extLow'].includes(id));

// 자리를 잘 잡았는지: ok | none | out(화면 밖) | far | turnSide(옆으로) | turnFront(앞으로)
export function placeOf(f, spec, want = spec.view) {
  if (!f) return 'none';
  if (spec.none) return ['shoulder', 'elbow'].every((n) => ['L', 'R'].some((s) => { const p = f.lm[J[n + s]]; return p.v > 0.5 && p.x > 0 && p.x < f.aspect && p.y > 0 && p.y < 1; })) ? 'ok' : 'out';
  const at = (n, s) => f.lm[J[n + s]];
  const both = (n) => ['L', 'R'].map((s) => at(n, s));
  const seen = (n) => both(n).some((p) => p.v > 0.5 && p.x > 0 && p.x < f.aspect && p.y > 0 && p.y < 1);
  if (!seen('shoulder') || !seen('hip')) return 'out';
  const need = ['elbow', 'wrist', ...(needLegs(spec) ? ['knee', 'ankle'] : [])];
  if (need.some((n) => !seen(n))) return 'out';
  const m = (n) => { const [a, b] = both(n); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const [s, h] = [m('shoulder'), m('hip')];
  const T = Math.hypot(s.x - h.x, s.y - h.y);
  const span = Math.abs(at('shoulder', 'L').x - at('shoulder', 'R').x);
  if (Math.max(T, span * 1.25) < 0.1) return 'far';
  // 누워서 하는 운동은 몸을 돌릴 수 없으니 묻지 않음
  if (h.y - s.y > T * 0.7) {
    if (want === 'side' && span > T * 0.6) return 'turnSide';
    if (want === 'front' && span < T * 0.42) return 'turnFront';
  }
  return 'ok';
}
export const PLACE = {
  none: ['몸이 안 보여요', '온몸이 화면에 나오게 서 주세요'],
  out: ['조금 뒤로 가 주세요', '몸이 화면 밖으로 나갔어요'],
  far: ['조금 가까이 와 주세요', '몸이 너무 작게 보여요'],
  turnSide: ['옆으로 돌아서 주세요', '카메라에 옆모습이 보여야 해요'],
  turnFront: ['카메라를 보고 서 주세요', '앞모습이 보여야 해요'],
  ok: ['좋아요, 준비하세요', ''],
};

const WINDOW = 22; // 최근 몇 초만 다시 계산
const EVERY = 0.35;
const END_WAIT = 10; // 마지막 횟수 뒤 이만큼 쉬면 끝난 것으로 봄
const LONGEST = 240;

// 끝난 뒤 폰을 끄러 걸어오는 동안은 빼고 분석
export const doneFrames = (coach, tail = 1.2) => (coach.lastRep === null ? coach.frames : coach.frames.filter((f) => f.t <= coach.lastRep + tail));

export class LiveCoach {
  constructor(exId, want) {
    Object.assign(this, { exId, spec: specOf(exId), want, state: 'place', frames: [], recent: [], count: 0, level: 0, cue: '', okSince: null, firstSeen: null, lastCheck: 0, lastRep: null, left: null, cued: {}, talk: 0, found: [], X: null });
  }

  // 한 장 넣기. say 는 이번에 말할 것(없으면 ''), start 는 지금부터 기록하라는 뜻
  push(f, t) {
    return this.state === 'place' ? this.place(f, t) : this.go(f, t);
  }

  place(f, t) {
    const at = placeOf(f, this.spec, this.want);
    if (f) this.firstSeen ??= t;
    this.okSince = at === 'ok' ? this.okSince ?? t : null;
    // 기구에 다리가 가려지는 것처럼 끝까지 다 안 보일 수도 있으니, 12초가 지나면 그냥 시작
    if ((this.okSince !== null && t - this.okSince > 1) || (f && t - this.firstSeen > 12)) return this.begin(t);
    const [msg, sub] = PLACE[at];
    return { state: 'place', at, msg, sub, say: at === 'ok' ? '' : msg };
  }

  begin(t) {
    this.state = 'go';
    this.t0 = t;
    return { state: 'go', start: true, say: '시작하세요', count: 0, level: 0, cue: '', left: null };
  }

  go(f, t) {
    if (f) {
      const g = { ...f, t };
      this.frames.push(g);
      if (!this.recent.length || t - this.recent.at(-1).t > 0.07) this.recent.push(g);
    }
    const out = { state: 'go', say: '', count: this.count, level: this.level, cue: this.cue, left: this.left };
    if (t - this.t0 > LONGEST) return this.end(out);
    if (this.spec.none) return out; // 자동으로 볼 수 없는 운동은 찍기만 하고, 끝내기를 눌러서 마침
    if (t - this.lastCheck < EVERY) return out;
    this.lastCheck = t;
    while (this.recent.length && t - this.recent[0].t > WINDOW) this.recent.shift();
    const res = analyzeForm(this.exId, this.recent, { live: true });
    this.X = res.X || null;
    if (this.spec.hold) this.holding(res, t, out); else this.counting(res, t, out);
    Object.assign(out, { count: this.count, level: this.level, cue: this.cue });
    if (this.lastRep !== null) {
      const quiet = t - this.lastRep;
      const wait = this.spec.hold ? 4 : END_WAIT;
      if (quiet > wait) return this.end(out);
      this.left = quiet > wait - 3.2 ? Math.max(1, Math.ceil(wait - quiet)) : null;
      out.left = this.left;
    }
    return out;
  }

  counting(res, t, out) {
    // 끝난 뒤 0.2초쯤 더 봐야 끝부분까지 바르게 잼
    const fresh = res.reps.filter((r) => r.t1 < t - 0.2 && (this.lastRep === null || r.tm > this.lastRep));
    if (!fresh.length) return;
    this.count += fresh.length;
    this.lastRep = fresh.at(-1).t1;
    const found = [...fresh.at(-1).found].sort((a, b) => b.level - a.level);
    this.level = found[0]?.level || 0;
    this.found = found;
    // 같은 말은 두 번에 한 번만. 고친 뒤 처음에는 칭찬
    const id = found.find((x) => !(this.cued[x.id] > this.count - 2))?.id;
    this.cue = found.length ? wordsOf(this.exId, found[0].id).cue : '';
    if (id) this.cued[id] = this.count;
    const fixed = !found.length && this.talk && this.count - this.talk <= 2;
    out.say = `${koNum(this.count)}${id ? `. ${wordsOf(this.exId, id).cue}` : fixed ? '. 좋아요' : ''}`;
    if (fixed) this.talk = 0;
    if (id) this.talk = this.count;
    out.rep = fresh.at(-1);
  }

  holding(res, t, out) {
    const last = res.reps.at(-1);
    const on = last && t - last.t1 < 0.6;
    if (!on) return;
    if (this.lastRep === null) this.holdFrom = last.t0;
    this.lastRep = t;
    const sec = Math.floor(t - (res.reps[0].t0 < this.holdFrom ? res.reps[0].t0 : this.holdFrom));
    const found = [...last.found].sort((a, b) => b.level - a.level);
    const now = found.find((x) => x.dir * res.X.M[x.k].at(-1) > x.dir * x.warn);
    this.level = now?.level || 0;
    this.found = now ? [now] : [];
    this.cue = now ? wordsOf(this.exId, now.id).cue : '';
    if (now && t - this.talk > 5) { this.talk = t; out.say = this.cue; } else if (sec >= 10 && Math.floor(sec / 10) > Math.floor(this.count / 10)) out.say = `${Math.floor(sec / 10) * 10}초`;
    this.count = Math.max(this.count, sec);
  }

  end(out) {
    this.state = 'done';
    return { ...out, state: 'done', say: '수고했어요. 기록을 마칠게요' };
  }
}

// 시각을 맞춰 볼 장면: 몸이 빨리 움직이는 때일수록 어긋남이 잘 보임
export function probeTimes(res, n = 6) {
  const { frames, reps } = res;
  if (!frames.length) return [];
  if (!reps.length || res.spec?.hold) return Array.from({ length: n }, (_, i) => frames[Math.floor(((i + 0.5) / n) * frames.length)].t);
  const mids = reps.flatMap((r) => [(r.t0 + r.tm) / 2, (r.tm + r.t1) / 2]);
  return mids.length <= n ? mids : Array.from({ length: n }, (_, i) => mids[Math.floor(((i + 0.5) / n) * mids.length)]);
}

// 녹화한 영상의 시각과 실시간 기록의 시각 차이 찾기: 영상에서 다시 잰 몇 장(probes)이 기록과 가장 잘 겹치는 만큼
export function syncOffset(frames, probes, { max = 0.8, step = 0.02 } = {}) {
  const KEYS = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].flatMap((n) => [J[`${n}L`], J[`${n}R`]]);
  let best = { o: 0, e: Infinity };
  for (let o = -max; o <= max + 1e-9; o += step) {
    let [sum, n] = [0, 0];
    for (const p of probes) {
      const f = frameAt(frames, p.t + o);
      if (!f) continue;
      sum += KEYS.reduce((s, k) => s + Math.hypot(f.lm[k].x - p.lm[k].x, f.lm[k].y - p.lm[k].y) * Math.min(f.lm[k].v, p.lm[k].v), 0);
      n++;
    }
    if (n < Math.max(1, probes.length * 0.6)) continue;
    const e = sum / n + Math.abs(o) * 0.002; // 움직임이 없으면 0 에 가까운 쪽
    if (e < best.e) best = { o, e };
  }
  return Math.round(best.o * 1000) / 1000;
}
