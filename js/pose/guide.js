// 체형 촬영 안내: 장면을 하나씩 넣으면 지금 무엇을 말하고 언제 찍을지 알려 줌 (화면과 무관한 계산)
import { framing, moved, standing, viewOf } from './posture.js';

export const STEPS = [
  { view: 'front', name: '정면', msg: '정면을 보고 서세요', sub: '팔은 몸에서 살짝 떼고, 발은 골반 너비로' },
  { view: 'side', name: '옆모습', msg: '옆으로 돌아서세요', sub: '두 손은 배 앞에 모으고, 앞을 보세요' },
  { view: 'back', name: '뒷모습', msg: '뒤로 돌아서세요', sub: '팔은 다시 살짝 떼 주세요' },
];
export const FIX = {
  none: ['화면 안에 서 주세요', '온몸이 보여야 해요'],
  close: ['두세 걸음 뒤로 가 주세요', '머리부터 발끝까지 보여야 해요'],
  feet: ['발이 잘려요. 한 걸음 뒤로 가 주세요', '폰을 아래로 조금 기울여도 돼요'],
  head: ['머리가 잘려요. 한 걸음 뒤로 가 주세요', '폰을 위로 조금 기울여도 돼요'],
  edge: ['화면 가운데로 와 주세요', ''],
  far: ['조금 더 가까이 와 주세요', ''],
};
const HOLD = 2.4; // 이만큼 가만히 서 있으면 찍음
const fits = (v, want) => (want === 'side' ? v === 'left' || v === 'right' : v === want);

export class ScanGuide {
  constructor(steps = STEPS) { Object.assign(this, { steps, i: 0, hist: [], since: null }); }

  get step() { return this.steps[this.i] || null; }

  // → { msg, sub, ok, count(3·2·1), hold(0~1), frames(찍을 때만) }
  feed(f, t) {
    const { step } = this;
    if (!step) return { msg: '다 찍었어요', sub: '', ok: true, hold: 1 };
    const wait = (msg, sub, ok = false) => { this.since = null; return { msg, sub, ok, hold: 0 }; };
    this.hist = f ? [...this.hist.filter((h, i, a) => t - h.at <= 0.8 || i >= a.length - 3), { at: t, f }] : []; // 느린 폰에서도 최소 4장은 비교
    const fr = framing(f);
    if (fr !== 'ok') return wait(...FIX[fr]);
    if (!standing(f)) return wait('다리를 펴고 똑바로 서 주세요', '');
    if (!fits(viewOf(f), step.view)) return wait(step.msg, step.sub);
    if (this.hist.length < 3 || moved(this.hist.map((h) => h.f)) > 0.03) return wait('좋아요, 그대로 멈춰 주세요', step.sub, true);
    this.since ??= t;
    const hold = Math.min(1, (t - this.since) / HOLD);
    const out = { msg: '그대로 멈춰 주세요', sub: step.name, ok: true, hold, count: Math.max(1, 3 - Math.floor(hold * 3)) };
    if (hold >= 1) out.frames = this.hist.map((h) => h.f);
    return out;
  }

  next() { this.i += 1; this.hist = []; this.since = null; }
}
