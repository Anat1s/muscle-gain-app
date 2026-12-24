// 몸 사진. 이 폰의 IndexedDB 에만 두고 인터넷이나 백업 파일로 보내지 않음
// { id, date, view: front|side|back, blob, lm(관절 위치, 있으면), aspect, kg, scan(체형 분석 id) }  사진은 모두 가로:세로 = 3:5
import { fileBox } from './idb.js';

const run = fileBox('gainlab-photos', 'photos');
export const VIEW_KO = { front: '정면', side: '옆', back: '뒤' };

export const putPhoto = (p) => run('readwrite', (s) => s.put(p, p.id));
export const removePhoto = (id) => run('readwrite', (s) => s.delete(id));
export const clearPhotos = () => run('readwrite', (s) => s.clear());
export const listPhotos = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));

// 그 날짜에 가장 가까운 체중 기록 (일주일 안)
export function weightNear(state, date) {
  const day = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5;
  const near = state.weights.map((w) => ({ kg: w.kg, gap: Math.abs(day(w.date) - day(date)) })).filter((w) => w.gap <= 7).sort((a, b) => a.gap - b.gap)[0];
  return near ? near.kg : 0;
}
