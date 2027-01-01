// traits.ts — M12 (DESIGN.md §4.2): a trait is a documented modifier applied
// inside the engine. content/traits.json holds the numbers; this file only adds
// them up, so nothing about a trait is hidden in fight.ts.

import { balance, traits } from '../content';
import type { Fighter } from './types';

export interface TraitEffects {
  /** Multiplies strike power, and so the finish roll. */
  power: number;
  /** Multiplies the chin a finish roll is measured against. */
  chin: number;
  /** Multiplies stamina drain. */
  drain: number;
  /** Multiplies the chance a landed strike opens a cut. */
  cutChance: number;
  /** Points on the striking roll, all fight. */
  striking: number;
  /** Points on the striking roll, round 1 only. */
  opening: number;
  /** Points on a takedown attempt. */
  takedown: number;
  /** Points on a submission attempt. */
  sub: number;
  /** Points off the opponent's striking roll. */
  guard: number;
}

const NEUTRAL: Readonly<TraitEffects> = Object.freeze({
  power: 1, chin: 1, drain: 1, cutChance: 1, sub: 1, striking: 0, opening: 0, takedown: 0, guard: 0,
});

const MULTIPLIED: readonly (keyof TraitEffects)[] = ['power', 'chin', 'drain', 'cutChance', 'sub'];

/** The equipped traits as one set of modifiers. Equipping more than the cap is
 *  a caller's bug; the extra ones are ignored rather than trusted. */
export function traitEffects(fighter: Pick<Fighter, 'traits'>): TraitEffects {
  const out: TraitEffects = { ...NEUTRAL };
  for (const id of fighter.traits.slice(0, balance.maxEquippedTraits)) {
    const trait = traits.find((entry) => entry.id === id);
    if (!trait) continue;
    for (const [key, value] of Object.entries(trait.effects) as [keyof TraitEffects, number][]) {
      if (MULTIPLIED.includes(key)) out[key] *= value;
      else out[key] += value;
    }
  }
  return out;
}
