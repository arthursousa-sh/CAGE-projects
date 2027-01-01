// rivals.ts — M12. `deriveRival` (ledger.ts) still names the one that got away
// from the record alone; this is the living half, the man the matchmaker can
// put back in front of you.

import type { Fighter, FightSummary } from '../engine/types';
import type { Gym } from './gym';
import type { Offer, OfferKind } from './offers';

export interface HeadToHead {
  meetings: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface Grudge extends HeadToHead {
  fighter: Fighter;
  gym: Gym;
  ranking: number | null;
}

/** There is no fourth fight, except for a belt. */
export const MAX_MEETINGS = 3;

/** How the player stands with one man, over the whole career and not since the
 *  last time somebody else beat him. The player is always corner A. */
export function headToHead(
  history: readonly Pick<FightSummary, 'fighterBId' | 'winnerId'>[],
  opponentId: string,
): HeadToHead {
  const met = { meetings: 0, wins: 0, losses: 0, draws: 0 };
  for (const { fighterBId, winnerId } of history) {
    if (fighterBId !== opponentId) continue;
    met.meetings++;
    if (winnerId === null) met.draws++;
    else if (winnerId === opponentId) met.losses++;
    else met.wins++;
  }
  return met;
}

export function meetingKind({ meetings }: HeadToHead): Extract<OfferKind, 'regular' | 'rematch' | 'trilogy'> {
  return meetings === 0 ? 'regular' : meetings === 1 ? 'rematch' : 'trilogy';
}

/** His record with the nights he spent across from the player on it. */
export function withMeetings(fighter: Fighter, met: Omit<HeadToHead, 'meetings'>): Fighter {
  const { record } = fighter;
  return {
    ...fighter,
    record: { ...record, wins: record.wins + met.losses, losses: record.losses + met.wins, draws: record.draws + met.draws },
  };
}

export function tonight(outcome: 'win' | 'loss' | 'draw'): Omit<HeadToHead, 'meetings'> {
  return { wins: +(outcome === 'win'), losses: +(outcome === 'loss'), draws: +(outcome === 'draw') };
}

/**
 * Who has unfinished business after this bout. `met` includes it.
 *
 * Losing or drawing opens a grudge with that opponent, replacing any older one.
 * Winning the rematch evens it and leaves the third fight open; the third fight
 * closes it whoever wins. Beating anyone else never touches a standing grudge.
 */
export function nextGrudge(
  standing: Grudge | null,
  offer: Pick<Offer, 'opponent' | 'gym' | 'ranking'>,
  outcome: 'win' | 'loss' | 'draw',
  met: HeadToHead,
): Grudge | null {
  const his = standing?.fighter.id === offer.opponent.id;
  if (met.meetings >= MAX_MEETINGS || met.wins > met.losses) return his ? null : standing;
  if (outcome === 'win' && !his) return standing;
  return { ...met, fighter: withMeetings(offer.opponent, tonight(outcome)), gym: offer.gym, ranking: offer.ranking };
}
