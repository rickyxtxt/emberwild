// Tiny WebAudio sounds, every one an oscillator or a filtered noise puff written here — no audio
// files, nothing fetched. Sound starts on the first user gesture (browsers refuse it before
// then) and every failure is swallowed: the game plays the same in silence.

let context = null;
let master = null;

export function unlockAudio() {
  if (context !== null) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  try {
    context = new (window.AudioContext || window.webkitAudioContext)();
    master = context.createGain();
    master.gain.value = 0.16;
    master.connect(context.destination);
  } catch {
    context = null;
  }
}

function tone(freqFrom, freqTo, seconds, type, volume) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  } catch {
    // A sound that fails must never break a frame.
  }
}

function thock(seconds, volume) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start(now);
  } catch {
    // Silence is fine.
  }
}

export const sfx = {
  swing() { tone(620, 180, 0.09, 'triangle', 0.25); },
  chop() { thock(0.07, 0.5); },
  crack() { thock(0.16, 0.7); tone(160, 60, 0.14, 'square', 0.12); },
  pickup() { tone(520, 880, 0.09, 'sine', 0.3); },
  eat() { tone(300, 210, 0.12, 'sine', 0.3); },
  cook() { tone(240, 420, 0.2, 'sine', 0.22); thock(0.1, 0.15); },
  build() { thock(0.12, 0.6); tone(120, 80, 0.12, 'triangle', 0.25); },
  hurt() { tone(220, 90, 0.16, 'sawtooth', 0.22); },
  growl() { tone(85, 55, 0.35, 'sawtooth', 0.18); },
  beastDown() { tone(300, 45, 0.4, 'sawtooth', 0.25); },
  dawn() { tone(392, 392, 0.16, 'sine', 0.2); setTimeout(() => tone(523, 523, 0.22, 'sine', 0.2), 130); },
  dusk() { tone(330, 262, 0.3, 'sine', 0.18); },
  denied() { tone(160, 140, 0.08, 'square', 0.12); },
};
