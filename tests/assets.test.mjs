// 앱 파일 목록이 맞는지: 오프라인 저장 목록의 파일이 모두 있고, 운동마다 3D 시연과 목록 그림이 있음
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXERCISES } from '../js/data/exercises.js';
import { DEMOS } from '../js/demo/demos.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const ASSETS = new Function(`${sw.slice(sw.indexOf('const EX_PICS'), sw.indexOf("self.addEventListener('install'"))}; return ASSETS;`)();

test('오프라인 저장 목록의 파일이 모두 있음', () => {
  const missing = ASSETS.filter((u) => u !== './' && !fs.existsSync(path.join(ROOT, u)));
  assert.deepEqual(missing, []);
  assert.equal(new Set(ASSETS).size, ASSETS.length);
});
test('앱이 불러오는 코드와 스타일이 저장 목록에 모두 있음', () => {
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${dir}/${f.name}`) : [`./${dir}/${f.name}`]));
  const files = [...walk('js'), ...walk('css')].filter((f) => /\.(js|css)$/.test(f));
  assert.deepEqual(files.filter((f) => !ASSETS.includes(f)), []);
});
test('운동마다 3D 시연과 목록 그림이 있음', () => {
  for (const e of EXERCISES) {
    assert.ok(DEMOS[e.demo], `${e.id} 시연`);
    const f = path.join(ROOT, 'img/ex', `${e.id}.webp`);
    assert.ok(fs.existsSync(f), `${e.id} 그림`);
    assert.ok(fs.statSync(f).size > 1500 && fs.statSync(f).size < 20000, `${e.id} 그림 크기`);
    assert.ok(ASSETS.includes(`./img/ex/${e.id}.webp`), `${e.id} 저장 목록`);
  }
});
