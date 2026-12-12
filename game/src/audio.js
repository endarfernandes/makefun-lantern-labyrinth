// Synthesized WebAudio bleeps — no audio files, no network. The context is
// created on the first user interaction, as browsers require.

let context = null;
let muted = false;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, seconds, type, gainValue, delay = 0, slideTo = null) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

export const sounds = {
  step() { tone(220, 0.05, 'triangle', 0.015); },
  bump() { tone(96, 0.09, 'sine', 0.05, 0, 70); },
  deadEnd() { tone(320, 0.22, 'sawtooth', 0.035, 0, 150); },
  shard() { tone(880, 0.14, 'sine', 0.06); tone(1318, 0.2, 'sine', 0.05, 0.07); },
  flask() { tone(520, 0.16, 'triangle', 0.06, 0, 780); },
  key() { tone(1046, 0.12, 'square', 0.03); tone(1568, 0.22, 'square', 0.03, 0.09); },
  gateOpen() { tone(196, 0.4, 'triangle', 0.07, 0, 392); tone(587, 0.3, 'sine', 0.05, 0.18); },
  gateLocked() { tone(140, 0.12, 'square', 0.04); tone(140, 0.12, 'square', 0.04, 0.16); },
  pulse() { tone(660, 0.5, 'sine', 0.05, 0, 990); },
  chalk() { tone(1800, 0.05, 'triangle', 0.02, 0, 1200); },
  exit() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, i * 0.11)); },
  oilEmpty() { tone(392, 0.7, 'sawtooth', 0.045, 0, 98); },
  click() { tone(740, 0.06, 'triangle', 0.04); },
};
