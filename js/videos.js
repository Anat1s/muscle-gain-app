// 폰에서 고른 운동 영상 파일. 크기가 커서 localStorage 대신 IndexedDB에 두고, 백업 파일에는 넣지 않음
const DB = 'gainlab-videos';
const STORE = 'clips';

const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveClip = (exId, file) => run('readwrite', (s) => s.put(file, exId));
export const loadClip = (exId) => run('readonly', (s) => s.get(exId));
export const removeClip = (exId) => run('readwrite', (s) => s.delete(exId));
export const clearClips = () => run('readwrite', (s) => s.clear());
