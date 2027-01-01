import { describe, expect, it } from 'vitest';
import { actions, gamePlans, archetypes } from '../src/content';
import { signaturesFor, STYLES } from '../src/career/persona';
import type { PromptSituation } from '../src/engine/types';

const SITUATIONS: PromptSituation[] = [
  'feetOffence', 'feetDefence', 'takedownTheirs', 'takedownYours', 'groundTop',
  'groundBottom', 'subTheirs', 'subYours', 'hurtYou', 'hurtThem',
];

describe('action catalogue', () => {
  it('gives every situation 2-3 actions anybody can answer with', () => {
    for (const s of SITUATIONS) {
      const n = actions.filter((a) => a.situation === s && a.signature === undefined).length;
      expect(n, s).toBeGreaterThanOrEqual(2);
      expect(n, s).toBeLessThanOrEqual(3);
    }
  });
  it('has unique action ids', () => {
    const ids = actions.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('uses gesture none only on abandon actions', () => {
    for (const a of actions) {
      if (a.gesture === 'none') expect(a.immediate, a.id).toBe('abandon');
    }
  });
  it('has positive ticks everywhere', () => {
    for (const a of actions) {
      expect(a.onSuccess.ticks, a.id).toBeGreaterThan(0);
      expect(a.onFail.ticks, a.id).toBeGreaterThan(0);
    }
  });
  it('restricts strikeOnSuccess and standOnSuccess to their immediates', () => {
    for (const a of actions) {
      // M11: a signature strike needs no immediate; it lands by itself.
      if (a.strikeOnSuccess && a.signature === undefined) expect(a.immediate, a.id).toBe('defendTakedown');
      if (a.standOnSuccess) expect(a.immediate, a.id).toBe('defendSub');
    }
  });
  it('gives no hurt action an immediate', () => {
    // fight.ts discards runPrompt's result for hurt prompts (rule 4: a hurt
    // call can never end the fight), so an immediate there would be silently
    // dropped.
    const hurt = actions.filter((a) => a.situation === 'hurtYou' || a.situation === 'hurtThem');
    expect(hurt.length).toBeGreaterThan(0);
    for (const a of hurt) expect(a.immediate, a.id).toBeUndefined();
  });
});

describe('signature moves (M11)', () => {
  const signatures = actions.filter((a) => a.signature !== undefined);

  it('gives every style three to choose from, for different moments of a fight', () => {
    for (const style of STYLES) {
      const own = signaturesFor(style);
      expect(own, style).toHaveLength(3);
      expect(new Set(own.map((a) => a.situation)).size, style).toBeGreaterThanOrEqual(2);
    }
    expect(signatures).toHaveLength(12);
  });

  it('is never a plan’s automatic answer: it is thrown on purpose or not at all', () => {
    for (const plan of gamePlans) {
      for (const id of Object.values(plan.defaults)) expect(signatures.some((a) => a.id === id), id).toBe(false);
    }
  });

  it('is always worth a gesture, and always costs something when it misses', () => {
    for (const a of signatures) {
      expect(a.gesture, a.id).not.toBe('none');
      const { ticks: _ticks, ...fail } = a.onFail;
      expect(Object.keys(fail).length, a.id).toBeGreaterThan(0);
    }
  });
});

describe('game plans', () => {
  it('names, for every situation, an action of that situation', () => {
    for (const p of gamePlans) {
      for (const s of SITUATIONS) {
        const a = actions.find((x) => x.id === p.defaults[s]);
        expect(a, `${p.id}/${s}`).toBeDefined();
        expect(a!.situation, `${p.id}/${s}`).toBe(s);
      }
    }
  });
  it('places each archetype in exactly one plan', () => {
    for (const arch of archetypes) {
      const n = gamePlans.filter((p) => p.fitsArchetypes.includes(arch.id)).length;
      expect(n, arch.id).toBe(1);
    }
  });
  it('has four plans anybody can follow and two that take preparation (M10)', () => {
    expect(gamePlans.filter((p) => p.prep === undefined).map((p) => p.id).sort()).toEqual(['counter', 'distance', 'groundEarly', 'pressure']);
    expect(gamePlans.filter((p) => p.prep !== undefined).map((p) => p.id).sort()).toEqual(['hunt', 'wall']);
    for (const p of gamePlans) expect(p.tactics.length).toBeGreaterThan(0);
  });
});
