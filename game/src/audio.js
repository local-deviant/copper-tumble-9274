// TUMBLEWORKS — audio.js
// Semua bunyi disintesis dengan WebAudio (noise + osilator), tanpa file suara.
// AudioContext dibuat saat interaksi pertama (aturan autoplay browser).

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.35;
  return muted;
}

function noiseBuffer(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playNoise({ duration, freq, type, gain, slideTo }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(duration);
  const filter = ctx.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.setValueAtTime(freq || 800, t);
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain || 0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t); src.stop(t + duration);
}

function playTone({ freq, freqEnd, duration, type, gain }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain || 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + duration);
}

export const sfx = {
  // Debuk tumbukan; power 0..1.
  thud(power) {
    playNoise({ duration: 0.12, freq: 300 + power * 300, gain: 0.15 + power * 0.5 });
  },
  // Balok patah: retakan tajam.
  snap() {
    playNoise({ duration: 0.09, freq: 2400, type: 'bandpass', gain: 0.4 });
    playTone({ freq: 180, freqEnd: 60, duration: 0.12, type: 'triangle', gain: 0.25 });
  },
  // Ledakan: dentum rendah + desis.
  boom() {
    playNoise({ duration: 0.7, freq: 900, slideTo: 90, gain: 0.9 });
    playTone({ freq: 90, freqEnd: 28, duration: 0.6, type: 'sine', gain: 0.7 });
  },
  // Klik UI.
  click() { playTone({ freq: 660, duration: 0.06, type: 'square', gain: 0.12 }); },
  // Balon meletus.
  pop() {
    playNoise({ duration: 0.08, freq: 3000, type: 'highpass', gain: 0.4 });
    playTone({ freq: 500, freqEnd: 1200, duration: 0.08, type: 'sine', gain: 0.2 });
  },
  // Pegas.
  boing() { playTone({ freq: 220, freqEnd: 520, duration: 0.18, type: 'sine', gain: 0.25 }); },
  // Menang: arpeggio ceria.
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => playTone({ freq: f, duration: 0.22, type: 'triangle', gain: 0.3 }), i * 110);
    });
  },
  // Gagal: nada turun.
  lose() {
    [392, 330, 262].forEach((f, i) => {
      setTimeout(() => playTone({ freq: f, duration: 0.25, type: 'triangle', gain: 0.25 }), i * 140);
    });
  },
};
