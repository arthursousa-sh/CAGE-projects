// impact.spec.ts — M14: what a beat shakes and what it sounds like.

import { describe, expect, it } from 'vitest';
import { archetypes } from '../src/content';
import { mulberry32, simulateFight } from '../src/engine';
import type { Fighter, FightEvent } from '../src/engine/types';
import { HEAVY_BEAT, impactOf } from '../src/fight/impact';
import { extractBeats } from '../src/narration/beats';
import { callFor, soundsFor } from '../src/ui/sound/calls';
import { makeNoise, makeSound, SOUND_NAMES, startCrowd, type Rig } from '../src/ui/sound/synth';

const strike = (by: string, damage: number, landed = true): FightEvent => ({ t: 'strike', by, kind: 'jab', landed, damage, round: 1 });
const all = (events: FightEvent[]) => impactOf(events, 0, events.length, 'a');

describe('impactOf', () => {
  it('feels nothing when nothing landed', () => {
    expect(all([])).toBeNull();
    expect(all([strike('a', 3, false), { t: 'position', state: 'clinch', round: 1 }])).toBeNull();
  });

  it('hits whoever took more in the beat, and knows a heavy exchange from a light one', () => {
    expect(all([strike('a', 2), strike('b', 1)])).toEqual({ kind: 'hit', side: 'b' });
    expect(all([strike('b', 4), strike('a', 1)])).toEqual({ kind: 'hit', side: 'a' });
    expect(all([strike('b', HEAVY_BEAT / 2), strike('b', HEAVY_BEAT / 2)])).toEqual({ kind: 'heavy', side: 'a' });
  });

  it('keeps the loudest thing that happened, whatever order it came in', () => {
    const down: FightEvent = { t: 'knockdown', who: 'b', round: 1 };
    const over: FightEvent = { t: 'finish', who: 'a', method: 'KO', round: 1 };
    const shot: FightEvent = { t: 'takedown', by: 'a', success: true, round: 1 };
    expect(all([strike('b', 40), down, shot])).toEqual({ kind: 'knockdown', side: 'b' });
    expect(all([over, down])).toEqual({ kind: 'finish', side: 'b' });
    expect(all([shot, strike('b', 40)])).toEqual({ kind: 'takedown', side: 'b' });
  });

  it('puts a failed shot on the man who shot it', () => {
    expect(all([{ t: 'takedown', by: 'a', success: false, round: 1 }])).toEqual({ kind: 'stuffed', side: 'a' });
  });

  it('reads only the beat it was asked about', () => {
    const events = [strike('a', 2), { t: 'knockdown', who: 'a', round: 1 } as FightEvent, strike('b', 2)];
    expect(impactOf(events, 0, 1, 'a')).toEqual({ kind: 'hit', side: 'b' });
    expect(impactOf(events, 2, 3, 'a')).toEqual({ kind: 'hit', side: 'a' });
  });

  it('gives a real fight texture: most beats land, and only a few of them shout', () => {
    const fighter = (id: string, i: number): Fighter => ({
      id, name: id, nickname: null, nationality: 'lab', face: '000000000000', weightClass: 'lightweight', stance: 'orthodox',
      attributes: { ...archetypes[i % archetypes.length].attributes }, archetype: archetypes[i % archetypes.length].id, weakness: null,
      record: { wins: 0, losses: 0, draws: 0, noContests: 0 }, traits: [], condition: { health: 100, injuries: [] },
    });
    let beats = 0;
    let felt = 0;
    let shouted = 0;
    for (let i = 0; i < 60; i++) {
      const result = simulateFight(fighter('a', i), fighter('b', i >> 2), {}, mulberry32(i + 1), { tier: 'main' });
      let from = 0;
      for (const beat of extractBeats(result, 'main')) {
        const impact = impactOf(result.events, from, beat.throughEvent + 1, 'a');
        from = beat.throughEvent + 1;
        beats++;
        if (impact) felt++;
        if (callFor(impact)) shouted++;
        for (const name of soundsFor(impact)) expect(SOUND_NAMES).toContain(name);
      }
    }
    expect(felt / beats).toBeGreaterThan(0.4);
    expect(shouted / beats).toBeGreaterThan(0.02);
    expect(shouted / beats).toBeLessThan(0.3);
  });
});

/** Just enough of Web Audio to count what was started and whether it ends. */
function fakeRig() {
  const live = { started: 0, stopped: 0 };
  const param = () => {
    const self: Record<string, unknown> = { value: 0 };
    for (const name of ['setValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
      self[name] = (value: number) => {
        // An exponential ramp to zero throws in a real browser.
        if (name === 'exponentialRampToValueAtTime') expect(value).toBeGreaterThan(0);
        return self;
      };
    }
    return self;
  };
  const node = (): Record<string, unknown> => ({
    frequency: param(), gain: param(), Q: param(), type: '', buffer: null, loop: false,
    connect: (next: unknown) => next, start: () => { live.started++; }, stop: () => { live.stopped++; },
  });
  const ctx = {
    currentTime: 0, sampleRate: 800, state: 'running',
    createOscillator: node, createGain: node, createBiquadFilter: node, createBufferSource: node,
    createBuffer: (_channels: number, length: number) => ({ data: new Float32Array(length), getChannelData(this: { data: Float32Array }) { return this.data; } }),
  } as unknown as AudioContext;
  const rig = { ctx, out: node(), noise: makeNoise(ctx) } as unknown as Rig;
  return { rig, live };
}

describe('the sounds', () => {
  it.each(SOUND_NAMES)('%s plays something, and everything it starts it also stops', (name) => {
    const { rig, live } = fakeRig();
    makeSound(rig, name);
    expect(live.started).toBeGreaterThan(0);
    expect(live.stopped).toBe(live.started);
  });

  it('the crowd runs until it is told to leave', () => {
    const { rig, live } = fakeRig();
    const stop = startCrowd(rig);
    expect(live.started).toBeGreaterThan(0);
    expect(live.stopped).toBe(0);
    stop();
    expect(live.stopped).toBe(live.started);
  });

  it('the noise is the same noise every time: a sound is not a dice roll', () => {
    const samples = () => Array.from((fakeRig().rig.noise as unknown as { data: Float32Array }).data.slice(0, 50));
    expect(samples()).toEqual(samples());
    expect(new Set(samples()).size).toBeGreaterThan(40);
  });
});
