// 効果音（WebAudio で簡単な音を鳴らす）。設定でオフにできる。
import { getSetting } from './storage.js';

let ctx = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.12, delay = 0 } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  tap: () => tone(660, 0.07, { type: 'triangle', vol: 0.08 }),
  select: () => tone(880, 0.06, { type: 'triangle', vol: 0.07 }),
  swap: () => { tone(520, 0.07, { type: 'triangle' }); tone(780, 0.08, { type: 'triangle', delay: 0.05 }); },
  rotate: () => tone(740, 0.06, { type: 'square', vol: 0.04 }),
  fail: () => { tone(300, 0.15, { type: 'sawtooth', vol: 0.05 }); tone(220, 0.2, { type: 'sawtooth', vol: 0.05, delay: 0.12 }); },
  clear: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', delay: i * 0.1 })),
};

export function play(name) {
  if (!getSetting('sound')) return;
  try {
    SOUNDS[name]?.();
  } catch {
    // 音が鳴らせなくてもゲームは続ける
  }
}
