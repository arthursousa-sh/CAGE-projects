// synth.ts — M14: every sound in the game, made on the spot from oscillators and
// one buffer of noise. No recordings, so nothing to license and nothing to
// download; the whole set is smaller than one short sample would be.
//
// Nothing here decides WHEN to make a sound: see play.ts.

import { mulberry32 } from '../../engine';

export const SOUND_NAMES = [
  'tap', 'card', 'stamp', 'cash', 'bell', 'bells', 'hit', 'heavy', 'fall', 'whoosh', 'heart', 'good', 'bad', 'cheer', 'roar',
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

interface Rig {
  ctx: AudioContext;
  out: GainNode;
  noise: AudioBuffer;
}

/** Two seconds of the same noise every time: a sound effect, not a dice roll. */
export function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rng = mulberry32(20270101);
  for (let i = 0; i < data.length; i++) data[i] = rng.next() * 2 - 1;
  return buffer;
}

interface Tone { from: number; to?: number; at?: number; length: number; gain: number; type?: OscillatorType }

function tone({ ctx, out }: Rig, { from, to = from, at = 0, length, gain, type = 'sine' }: Tone): void {
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.008, length / 4));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

interface Hiss { filter: BiquadFilterType; from: number; to?: number; q?: number; at?: number; length: number; gain: number; swell?: number }

function hiss({ ctx, out, noise }: Rig, { filter, from, to = from, q = 0.8, at = 0, length, gain, swell = 0.004 }: Hiss): void {
  const start = ctx.currentTime + at;
  const source = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noise;
  source.loop = true;
  band.type = filter;
  band.Q.value = q;
  band.frequency.setValueAtTime(from, start);
  band.frequency.exponentialRampToValueAtTime(to, start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + swell);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(band).connect(amp).connect(out);
  source.start(start, at % 1);
  source.stop(start + length + 0.02);
}

function bell(rig: Rig, at: number): void {
  // A struck plate: partials that do not line up.
  for (const [ratio, gain, length] of [[1, 0.22, 1.5], [2.01, 0.14, 1.1], [2.83, 0.1, 0.8], [5.4, 0.05, 0.35]]) {
    tone(rig, { from: 620 * ratio, at, length, gain });
  }
  hiss(rig, { filter: 'highpass', from: 3000, at, length: 0.03, gain: 0.12 });
}

const RECIPES: Record<SoundName, (rig: Rig) => void> = {
  tap: (rig) => tone(rig, { from: 760, to: 420, length: 0.05, gain: 0.09, type: 'triangle' }),
  card: (rig) => {
    hiss(rig, { filter: 'bandpass', from: 2600, to: 1400, length: 0.06, gain: 0.16 });
    tone(rig, { from: 300, to: 180, length: 0.05, gain: 0.08 });
  },
  stamp: (rig) => {
    tone(rig, { from: 130, to: 52, length: 0.16, gain: 0.5 });
    hiss(rig, { filter: 'lowpass', from: 1500, to: 300, length: 0.09, gain: 0.35 });
  },
  cash: (rig) => {
    tone(rig, { from: 988, length: 0.09, gain: 0.1, type: 'triangle' });
    tone(rig, { from: 1319, at: 0.07, length: 0.2, gain: 0.12, type: 'triangle' });
  },
  bell: (rig) => bell(rig, 0),
  bells: (rig) => { bell(rig, 0); bell(rig, 0.24); bell(rig, 0.48); },
  hit: (rig) => {
    hiss(rig, { filter: 'lowpass', from: 2200, to: 500, length: 0.07, gain: 0.34 });
    tone(rig, { from: 170, to: 70, length: 0.1, gain: 0.34 });
  },
  heavy: (rig) => {
    hiss(rig, { filter: 'lowpass', from: 3200, to: 320, length: 0.16, gain: 0.6 });
    tone(rig, { from: 150, to: 42, length: 0.26, gain: 0.66 });
  },
  fall: (rig) => {
    tone(rig, { from: 90, to: 34, length: 0.34, gain: 0.66 });
    hiss(rig, { filter: 'lowpass', from: 700, to: 120, length: 0.28, gain: 0.44 });
  },
  whoosh: (rig) => hiss(rig, { filter: 'bandpass', from: 500, to: 2400, q: 1.6, length: 0.17, gain: 0.24, swell: 0.07 }),
  heart: (rig) => {
    tone(rig, { from: 64, to: 44, length: 0.14, gain: 0.5 });
    tone(rig, { from: 58, to: 40, at: 0.24, length: 0.16, gain: 0.38 });
  },
  good: (rig) => {
    tone(rig, { from: 523, length: 0.1, gain: 0.1, type: 'triangle' });
    tone(rig, { from: 784, at: 0.08, length: 0.22, gain: 0.12, type: 'triangle' });
  },
  bad: (rig) => {
    tone(rig, { from: 311, length: 0.12, gain: 0.1, type: 'triangle' });
    tone(rig, { from: 207, at: 0.1, length: 0.26, gain: 0.12, type: 'triangle' });
  },
  cheer: (rig) => {
    hiss(rig, { filter: 'bandpass', from: 700, to: 1100, q: 0.6, length: 1.5, gain: 0.26, swell: 0.28 });
    hiss(rig, { filter: 'bandpass', from: 1900, to: 1300, q: 0.9, at: 0.1, length: 1.1, gain: 0.1, swell: 0.3 });
  },
  roar: (rig) => {
    hiss(rig, { filter: 'bandpass', from: 520, to: 1000, q: 0.5, length: 3.4, gain: 0.5, swell: 0.5 });
    hiss(rig, { filter: 'bandpass', from: 1500, to: 2100, q: 0.8, at: 0.2, length: 2.8, gain: 0.2, swell: 0.7 });
    hiss(rig, { filter: 'lowpass', from: 260, to: 180, length: 3, gain: 0.3, swell: 0.4 });
  },
};

export function makeSound(rig: Rig, name: SoundName): void {
  RECIPES[name](rig);
}

/** The room itself: a low murmur that runs under a fight until it is stopped. */
export function startCrowd({ ctx, out, noise }: Rig): () => void {
  const source = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const sway = ctx.createOscillator();
  const depth = ctx.createGain();
  source.buffer = noise;
  source.loop = true;
  band.type = 'bandpass';
  band.frequency.value = 520;
  band.Q.value = 0.5;
  amp.gain.setValueAtTime(0.0001, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 1.2);
  sway.frequency.value = 0.17;
  depth.gain.value = 0.016;
  sway.connect(depth).connect(amp.gain);
  source.connect(band).connect(amp).connect(out);
  source.start();
  sway.start();
  return () => {
    const now = ctx.currentTime;
    amp.gain.cancelScheduledValues(now);
    amp.gain.setTargetAtTime(0.0001, now, 0.25);
    source.stop(now + 1.2);
    sway.stop(now + 1.2);
  };
}

export type { Rig };
