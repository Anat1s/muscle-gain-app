// 쉬는 시간 계산. 화면이 꺼지거나 앱을 다시 열어도 맞도록 '끝나는 시각'으로 셈
export class RestClock {
  constructor(now = Date.now, saved = null) {
    this.now = now;
    this.stop();
    if (saved && Number(saved.end) > now()) Object.assign(this, { end: Number(saved.end), total: Number(saved.total) || 60, label: String(saved.label || '') });
  }

  start(sec, label = '') {
    Object.assign(this, { end: this.now() + sec * 1000, total: sec, label });
  }

  add(sec) {
    if (this.end == null) return;
    this.end = Math.max(this.now(), this.end + sec * 1000);
    this.total = Math.max(this.total, this.left());
  }

  stop() {
    Object.assign(this, { end: null, total: 0, label: '' });
  }

  // 남은 초. 쉬는 중이 아니면 null, 다 쉬었으면 0
  left() {
    return this.end == null ? null : Math.max(0, Math.ceil((this.end - this.now()) / 1000));
  }

  toJSON() {
    return { end: this.end, total: this.total, label: this.label };
  }
}

export const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
