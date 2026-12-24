// 폰에서 고른 운동 영상 파일. 크기가 커서 localStorage 대신 IndexedDB에 둠
import { fileBox } from './idb.js';

const run = fileBox('gainlab-videos', 'clips');

export const saveClip = (exId, file) => run('readwrite', (s) => s.put(file, exId));
export const loadClip = (exId) => run('readonly', (s) => s.get(exId));
export const removeClip = (exId) => run('readwrite', (s) => s.delete(exId));
export const clearClips = () => run('readwrite', (s) => s.clear());
