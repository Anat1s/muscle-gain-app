// 내 영상과 3D 시연을 같은 빠르기로 맞추기: 내가 반쯤 앉았을 때 마네킹도 반쯤 앉게
// 양쪽 모두 한 번(a → m → b)의 신호가 얼마나 갔는지(0~1)를 재서 이어 줌

// 한쪽 방향 구간에서 (시각, 간 정도) 목록. 되돌아가는 떨림은 없앰
function track(sig, times, from, to, zero, one) {
  const out = [];
  let p = 0;
  const dir = to > from ? 1 : -1;
  for (let i = from; ; i += dir) {
    const v = (sig[i] - zero) / (one - zero || 1e-6);
    if (!Number.isNaN(v)) { p = Math.max(p, Math.min(1, v)); out.push({ t: times[i], p }); }
    if (i === to) break;
  }
  if (out.length) out[out.length - 1].p = 1;
  return out;
}
const parts = (res, r, times) => ({
  down: track(res.sig, times, r.a, r.m, res.sig[r.a], res.sig[r.m]), // 시작 → 힘쓰는 끝
  up: track(res.sig, times, r.b, r.m, res.sig[r.b], res.sig[r.m]), // 돌아온 때 → 힘쓰는 끝 (거꾸로)
});
const lerp = (l, x, key, val) => { // key 가 x 인 자리의 val. l 은 key 가 커지는 순서
  if (!l.length) return NaN;
  let k = l.findIndex((q) => q[key] >= x);
  if (k < 0) k = l.length - 1;
  if (!k) return l[0][val];
  const [a, b] = [l[k - 1], l[k]];
  const d = b[key] - a[key];
  return d ? a[val] + ((b[val] - a[val]) * (x - a[key])) / d : b[val];
};

// res: 내 분석, beats: 시연 분석(frames 에 시연 시각 at 이 있음) → 내 시각 t 를 시연 시각으로 바꾸는 함수 (못 맞추면 null)
export function makeSync(res, beats) {
  const demo = beats?.reps?.[0];
  if (!demo || !res.reps.length) return null;
  const at = beats.frames.map((f) => f.at);
  if (res.spec.hold) return () => at[demo.m];
  // 시연이 되풀이되며 at 이 처음으로 돌아가도 이어지게
  const line = beats.frames.map((f) => f.t);
  const back = (t) => { const i = Math.max(0, line.findIndex((x) => x >= t - 1e-9)); return at[i] - (line[i] - t); };
  const d = parts(beats, demo, line);
  const mine = res.reps.map((r) => parts(res, r, res.frames.map((f) => f.t)));
  return (t) => {
    let n = res.reps.findIndex((r) => t <= r.t1);
    if (n < 0) return back(demo.t1);
    const r = res.reps[n];
    if (t < r.t0) return back(n ? demo.t1 : demo.t0);
    if (t <= r.tm) return back(lerp(d.down, lerp(mine[n].down, t, 't', 'p'), 'p', 't'));
    const p = lerp([...mine[n].up].reverse(), t, 't', 'p');
    return back(lerp(d.up, p, 'p', 't'));
  };
}
