// length.ts — M12: how long a career is, chosen once on #/new. Everything that
// used to read one fixed fight cap reads it through here.

import { balance } from '../content';
import type { Fighter } from '../engine/types';
import type { CareerState } from '../state/store';

export const CAREER_LENGTHS = ['short', 'standard', 'long'] as const;
export type CareerLength = (typeof CAREER_LENGTHS)[number];

/** `fights` is the career's size; `step` is how many rungs one win over a
 *  better-ranked man climbs; `strength` scales how much better the top is. */
export function lengthOf(length: CareerLength): { fights: number; step: number; strength: number; gain: number } {
  return balance.careerLengths[length];
}

export function fightsOnRecord(player: Pick<Fighter, 'record'> | null): number {
  if (player === null) return 0;
  const { wins, losses, draws } = player.record;
  return wins + losses + draws;
}

export function fightLimit(career: Pick<CareerState, 'length'>): number {
  return lengthOf(career.length).fights;
}
