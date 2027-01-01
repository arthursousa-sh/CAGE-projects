// play.ts — when the game may make a sound. Browsers only let audio start inside
// a tap or a key press, so the first one opens it; the player's setting decides
// how loud, and "off" means the context is never created at all.

import { useCageStore } from '../../state/store';
import type { SoundSetting } from '../../state/settings';
import { makeNoise, makeSound, startCrowd, type Rig, type SoundName } from './synth';

export const VOLUME: Record<SoundSetting, number> = { off: 0, low: 0.3, normal: 0.65, high: 1 };

let rig: Rig | null = null;
let stopCrowd: (() => void) | null = null;
let wantsCrowd = false;

const volume = (): number => VOLUME[useCageStore.getState().settings.sound];

function open(): void {
  if (rig !== null) {
    // 'suspended', or 'interrupted' on an iPhone that took a call.
    if (rig.ctx.state !== 'running') void rig.ctx.resume();
    return;
  }
  if (volume() === 0 || typeof AudioContext === 'undefined') return;
  const ctx = new AudioContext();
  const out = ctx.createGain();
  // A soft ceiling, so a knockout on top of a roar does not clip a phone speaker.
  const limiter = ctx.createDynamicsCompressor();
  out.gain.value = volume();
  out.connect(limiter).connect(ctx.destination);
  rig = { ctx, out, noise: makeNoise(ctx) };
  if (wantsCrowd) stopCrowd = startCrowd(rig);
}

/** What a browser takes as leave to make noise. A finger going down is not it:
 *  on a phone only lifting it is, or the click that follows. */
const CONSENT = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/** Called once, at boot. Sound must never be the reason the game breaks. */
export function startSound(): void {
  const wake = () => { try { open(); } catch { /* no audio on this device */ } };
  for (const event of CONSENT) window.addEventListener(event, wake, { passive: true });
  // A phone that locks, or a tab that goes away, stops the room too.
  document.addEventListener('visibilitychange', () => {
    if (rig === null) return;
    if (document.hidden) void rig.ctx.suspend();
    else void rig.ctx.resume();
  });
  useCageStore.subscribe((state, previous) => {
    if (state.settings.sound === previous.settings.sound) return;
    if (rig) rig.out.gain.setTargetAtTime(volume(), rig.ctx.currentTime, 0.03);
    else wake();
  });
}

export function play(name: SoundName): void {
  if (rig === null || rig.ctx.state !== 'running' || volume() === 0) return;
  try { makeSound(rig, name); } catch { /* a dropped effect is not an error */ }
}

/** The crowd murmurs for as long as a fight is on screen. */
export function crowd(on: boolean): void {
  wantsCrowd = on;
  if (!on) {
    stopCrowd?.();
    stopCrowd = null;
  } else if (rig !== null && stopCrowd === null) {
    try { stopCrowd = startCrowd(rig); } catch { /* see above */ }
  }
}
