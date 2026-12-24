// 소리와 말: 삑 소리, 한국어 음성 안내
let audio = null;
// 소리는 화면을 누른 순간에 준비해 둬야 나중에 울릴 수 있음
export function unlockSound() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
export function tone(freq, { at = 0, dur = 0.16, vol = 0.35 } = {}) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  const t = audio.currentTime + at;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const synth = window.speechSynthesis;
export const canSay = () => !!synth;
// cut: 하던 말을 끊고 바로. 아니면 말하는 중일 때는 건너뜀(안내가 밀려서 늦게 나오지 않게)
export function say(text, { cut = false } = {}) {
  if (!synth) return;
  if (cut) synth.cancel(); else if (synth.speaking || synth.pending) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = 1.08;
  synth.speak(u);
}
export const hush = () => synth?.cancel();
