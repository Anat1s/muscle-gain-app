// 큰 파일(영상·사진)을 두는 IndexedDB. 이 폰 안에만 저장되고 백업 파일에는 들어가지 않음
export function fileBox(db, store) {
  const open = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(db, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return async function run(mode, fn) {
    const conn = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = conn.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally {
      conn.close();
    }
  };
}
