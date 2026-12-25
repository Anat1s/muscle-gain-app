// 데이터 저장 (폰 브라우저의 localStorage)
// 스키마를 바꿀 때는 version을 올리고 migrate()에서 이전 데이터를 변환할 것
import { DEFAULT_ROUTINES } from './data/routines.js';

const KEY = 'gainlab.v1';
const VERSION = 4; // 2: 부위별 루틴과 분류(cat) 추가, 3: 주 1~2회 루틴, 체형·자세 분석 기록, 트레이너 대화, 4: 맨몸 루틴

function fresh() {
  return {
    version: VERSION,
    profile: {
      sex: 'male', age: null, heightCm: null, weightKg: null,
      activity: 1.55, surplus: 350, proteinPerKg: 2.0, goalWeightKg: null,
    },
    routines: structuredClone(DEFAULT_ROUTINES),
    workouts: [], // {id, date, name, routineId, startedAt, endedAt, entries:[{exId, sets:[{w, r, done}]}]}
    meals: [], // {id, date, name, qty, kcal, p, c, f}
    foods: [], // 내 음식 {id, name, unit, kcal, p, c, f}
    weights: [], // {date, kg}
    videos: {}, // exId -> 유튜브·인스타 링크
    clips: {}, // exId -> {name, size, at} 폰에서 고른 영상 파일 (파일 자체는 videos.js)
    kcalOverride: null, // 분석 추천으로 조정한 목표 칼로리 (null이면 자동 계산)
    scans: [], // 체형 분석 결과 숫자 (사진은 photos.js에 따로 저장)
    forms: [], // 운동 자세 분석 결과 {id, date, exId, reps, score, issues}
    chat: [], // 트레이너와 나눈 대화
    prefs: { restAuto: true, restSound: true, restVibrate: true, restNotify: false },
  };
}

function migrate(data) {
  const base = fresh();
  const d = { ...base, ...data, profile: { ...base.profile, ...(data.profile || {}) }, prefs: { ...base.prefs, ...(data.prefs || {}) } };
  if ((data.version || 1) < 2) {
    // 쓰던 루틴은 그대로 두고, 분류만 붙인 뒤 새 부위별 루틴을 더함
    const mine = (data.routines || []).map((r) => ({ ...r, cat: r.cat || DEFAULT_ROUTINES.find((x) => x.id === r.id)?.cat || 'full' }));
    const have = new Set([...mine.map((r) => r.id), 'r-a', 'r-b', 'r-c']); // 지운 예전 기본 루틴은 되살리지 않음
    d.routines = [...mine, ...structuredClone(DEFAULT_ROUTINES).filter((r) => !have.has(r.id)).map((r) => ({ ...r, days: [] }))];
  }
  if ((data.version || 1) < 3) {
    // 새 루틴만 더하고, 정해 둔 요일은 건드리지 않음
    const have = new Set(d.routines.map((r) => r.id));
    const add = DEFAULT_ROUTINES.filter((r) => /^r-w\d/.test(r.id) && !have.has(r.id));
    d.routines = [...d.routines, ...structuredClone(add).map((r) => ({ ...r, days: [] }))];
  }
  if ((data.version || 1) < 4) {
    // 맨몸 루틴만 더함. 쓰던 루틴과 요일은 그대로, 지운 루틴은 되살리지 않음
    const have = new Set(d.routines.map((r) => r.id));
    d.routines = [...d.routines, ...structuredClone(DEFAULT_ROUTINES).filter((r) => r.cat === 'bodyweight' && !have.has(r.id))];
  }
  d.version = VERSION;
  return d;
}

let memory = null;
let storageOk = true;

export function load() {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    memory = raw ? migrate(JSON.parse(raw)) : fresh();
    if (raw && JSON.parse(raw).version !== VERSION) localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    storageOk = false;
    memory = fresh();
  }
  return memory;
}

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
    storageOk = true;
  } catch {
    storageOk = false;
  }
}

// 상태 변경은 항상 이 함수를 통해서 (저장 + 화면 갱신 알림)
export function update(fn, { silent = false } = {}) {
  fn(load());
  save();
  if (!silent) listeners.forEach((l) => l());
}

export function isStorageOk() {
  return storageOk;
}

export function exportJSON() {
  return JSON.stringify(load(), null, 1);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || !Array.isArray(data.workouts)) throw new Error('백업 파일 형식이 아니에요');
  memory = migrate(data);
  save();
  listeners.forEach((l) => l());
}

export function resetAll() {
  memory = fresh();
  save();
  listeners.forEach((l) => l());
}

// 브라우저가 저장공간을 정리할 때 지우지 않도록 요청 (설치된 앱에서 잘 허용됨)
export async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* 무시 */ }
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function today() {
  return dateKey(new Date());
}
export function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = parseDate(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
