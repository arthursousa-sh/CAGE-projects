// broadcast.ts — what the commentary team is told before a bout: who the two
// fighters are, and the facts that hold all night. Derived from the career, so
// the fight screen and a test narrate the same bout the same way.

import { boutSeedFor } from '../career/bout';
import { resolveGym } from '../career/gym';
import type { Fighter } from '../engine/types';
import { actionName } from '../i18n/content';
import type { BeatFacts } from '../narration/beats';
import type { FighterView, NarrateOptions } from '../narration/select';
import type { CareerState } from '../state/store';

function viewOf(fighter: Fighter, gym: string | null): FighterView {
  const { wins, losses, draws } = fighter.record;
  return {
    name: fighter.name,
    nickname: fighter.nickname,
    gym,
    record: `${wins}-${losses}-${draws}`,
    signature: fighter.signature ? actionName(fighter.signature).toLowerCase() : null,
  };
}

/** Null without a booked fight: there is nobody to talk about. */
export function broadcastFor(career: CareerState): Omit<NarrateOptions, 'rng'> | null {
  const { player, booking, activeBout, coach } = career;
  if (player === null || booking === null || activeBout === null) return null;
  const facts: BeatFacts = { stakes: booking.offer.kind, walkout: player.walkout ?? 'calm' };
  if (coach) facts.temperament = coach.temperament;
  return {
    boutSeed: boutSeedFor(career.seed, activeBout.index),
    a: viewOf(player, resolveGym(career).name),
    b: viewOf(booking.offer.opponent, booking.offer.gym.name),
    facts,
  };
}
