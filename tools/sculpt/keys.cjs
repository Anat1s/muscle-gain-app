// 앱의 시연 동작에서 기준 자세(팔 방향)를 골라 뼈 행렬을 keys.json 으로 저장
// 주의: 지금 keys.json 은 헤일로 동작을 바꾸기 전(팔이 얼굴 앞을 지나던 때)에 뽑은 것. 다시 뽑으면 plate-halo 시각을 새로 골라야 함
// 실행: 저장소에서 python3 -m http.server 8123 을 켠 뒤  node tools/sculpt/keys.cjs
const { chromium } = require('playwright');
const KEYS = [['up', 'db-shoulder-press', 5.8], ['upOut', 'db-shoulder-press', 4.55], ['side', 'db-shoulder-press', 7.08], ['front', 'plate-steering', 5.2],
  ['frontOut', 'plate-halo', 0.2], ['across', 'plate-halo', 4.6], ['upBack', 'plate-halo', 7.08]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const poses = await Promise.all(KEYS.map(async ([name, id, t]) => {
    const p = await b.newPage({ viewport: { width: 200, height: 300 } });
    await p.goto(`http://localhost:8123/tools/demo-preview.html?t=${t}&id=${id}`); await p.waitForFunction(() => window.ready);
    return { name, ...await p.evaluate(() => {
      const m = player.mq; const a = m.arm.L;
      const u = a.el.clone().sub(a.sh).normalize().applyQuaternion(m.chestQ.clone().invert());
      const skin = (n) => m.M[n].clone().multiply(m.bind[n].clone().invert());
      const inv = skin('chest').invert(); const names = Object.keys(m.M).filter((n) => n.endsWith('L'));
      return { dir: u.toArray(), names, M: names.map((n) => inv.clone().multiply(skin(n)).toArray().map((x) => +x.toFixed(6))) };
    }) };
  }));
  require('fs').writeFileSync(__dirname + '/keys.json', JSON.stringify({ hold: 0.004, zero: [[0.643, -0.766, 0], [0.15, -0.97, 0.05]], poses }));
  console.log(poses.map((p) => p.name + ' ' + p.dir.map((x) => x.toFixed(2))).join('\n')); await b.close();
})();
