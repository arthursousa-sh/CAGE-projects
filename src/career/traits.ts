// traits.ts — M12, DESIGN.md §4.2: reaching 85 in an attribute unlocks its
// trait for good; two can be equipped at a time. What a trait does in a fight
// is engine/traits.ts.

import { balance, traits } from '../content';
import type { Attributes } from '../engine/types';
import type { CareerState } from '../state/store';

/** Traits these attributes have earned that the career does not list yet. */
export function newlyUnlocked(attributes: Attributes, unlocked: readonly string[]): string[] {
  return traits
    .filter((trait) => attributes[trait.attribute] >= balance.traitUnlockThreshold && !unlocked.includes(trait.id))
    .map((trait) => trait.id);
}

export function toggleTrait(career: CareerState, id: string): CareerState {
  const player = career.player;
  if (player === null || !career.traitsUnlocked.includes(id) || career.activeBout !== null) return career;
  if (player.traits.includes(id)) {
    return { ...career, player: { ...player, traits: player.traits.filter((held) => held !== id) } };
  }
  if (player.traits.length >= balance.maxEquippedTraits) return career;
  return { ...career, player: { ...player, traits: [...player.traits, id] } };
}
