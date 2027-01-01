// rivals.ts — M12. `deriveRival` (ledger.ts) still names the one that got away
// from the record alone; this is the living half, the man the matchmaker can
// put back in front of you.

import type { Fighter } from '../engine/types';
import type { CareerState } from '../state/store';
import type { Gym } from './gym';
import type { Offer } from './offers';

export interface Grudge {
  fighter: Fighter;
  gym: Gym;
  ranking: number | null;
  meetings: number;
  wins: number;
  losses: number;
  draws: number;
}

export const MAX_MEETINGS = 3;

/**
 * Who has unfinished business after this bout.
 *
 * Losing or drawing opens a grudge with that opponent, replacing any older one.
 * Winning the rematch evens it and leaves the third fight open; the third fight
 * closes it whoever wins. Beating a stranger never touches a standing grudge.
 */
export function nextGrudge(
  career: Pick<CareerState, 'grudge'>,
  offer: Pick<Offer, 'opponent' | 'gym' | 'ranking'>,
  outcome: 'win' | 'loss' | 'draw',
): Grudge | null {
  const standing = career.grudge?.fighter.id === offer.opponent.id ? career.grudge : null;
  if (standing === null && outcome === 'win') return career.grudge;
  const meetings = (standing?.meetings ?? 0) + 1;
  const wins = (standing?.wins ?? 0) + (outcome === 'win' ? 1 : 0);
  const losses = (standing?.losses ?? 0) + (outcome === 'loss' ? 1 : 0);
  const draws = (standing?.draws ?? 0) + (outcome === 'draw' ? 1 : 0);
  if (meetings >= MAX_MEETINGS) return null;
  if (wins > losses) return null;
  const record = { ...offer.opponent.record };
  if (outcome === 'loss') record.wins++;
  else if (outcome === 'win') record.losses++;
  else record.draws++;
  return {
    fighter: { ...offer.opponent, record }, gym: offer.gym, ranking: offer.ranking, meetings, wins, losses, draws,
  };
}
