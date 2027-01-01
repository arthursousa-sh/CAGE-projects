// ladder.ts — §16.3 row 11, rebuilt at M12. The ladder is a fixed cast: rung 7
// is the same man on the ladder screen, on the slate and in the cage. Beating
// him retires that identity from the rung and a new one takes it, so a career
// never meets the same ranked man twice by accident. Meeting one twice on
// purpose is a grudge (career/rivals.ts).

import { archetypes, balance, namePools } from '../content';
import type { Fighter } from '../engine';
import type { CareerState } from '../state/store';
import { faceFromSeed, serializeFaceCode } from '../ui/portrait/faceCode';
import { beltOf, isChampion } from './divisions';
import { generateGym, type Gym } from './gym';
import { lengthOf } from './length';
import { generateOpponent } from './matchmaking';
import { careerRng } from './seed';

export const LADDER_DEPTH = balance.unrankedEntryRanking;
/** The belt holder's slot, one above #1. */
export const CHAMPION_SLOT = 0;

export interface Contender {
  fighter: Fighter;
  gym: Gym;
}

type LadderView = Pick<CareerState, 'seed' | 'beaten' | 'length' | 'belts'>;

/** How much better (or worse) than his archetype a man on this rung is. */
export function rungStrength(slot: number | null, length: CareerState['length']): number {
  const { unranked, entry, contender, champion } = balance.strength;
  if (slot === null) return unranked;
  const scale = lengthOf(length).strength;
  if (slot === CHAMPION_SLOT) return Math.round(champion * scale);
  const climb = (LADDER_DEPTH - slot) / (LADDER_DEPTH - 1);
  return Math.round(entry + (contender * scale - entry) * climb);
}

export function withStrength(fighter: Fighter, delta: number): Fighter {
  const attributes = { ...fighter.attributes };
  for (const key of Object.keys(attributes) as (keyof typeof attributes)[]) {
    // Chin moves half as far: a better ladder should not mean fewer finishes.
    attributes[key] = Math.max(5, Math.min(97, attributes[key] + (key === 'chin' ? Math.round(delta / 2) : delta)));
  }
  return { ...fighter, attributes };
}

const contenderId = (division: string, slot: number, generation: number) => `lad-${division}-${slot}-${generation}`;

export function contenderAt(career: LadderView, division: string, slot: number): Contender {
  if (slot === CHAMPION_SLOT) {
    const usurper = beltOf(career, division)?.champion;
    if (usurper) return { fighter: usurper, gym: generateGym(careerRng(`${career.seed}:gym`, 'opponent', 0), balance, 'oppgym') };
  }
  let generation = 0;
  while (career.beaten.includes(contenderId(division, slot, generation))) generation++;
  const index = slot * 64 + generation;
  const fighter = generateOpponent(
    archetypes, namePools, careerRng(`${career.seed}:ladder:${division}`, 'opponent', index),
    { weightClass: division, idPrefix: 'opp', ranking: Math.max(1, slot) },
    (faceRng) => serializeFaceCode(faceFromSeed(faceRng)),
  );
  return {
    fighter: withStrength({ ...fighter, id: contenderId(division, slot, generation) }, rungStrength(slot, career.length)),
    gym: generateGym(careerRng(`${career.seed}:gym:${division}`, 'opponent', index), balance, 'oppgym'),
  };
}

/** The ladder slot of the man a player at `playerRanking` sees at `ranking`.
 *  The player's own rung pushes everyone below it down one. */
export function slotAtRanking(ranking: number, playerRanking: number | null): number {
  return playerRanking === null || ranking < playerRanking ? ranking : ranking - 1;
}

export interface Rung {
  ranking: number;
  fighter: Fighter;
  isPlayer: boolean;
}

export function rungsFor(career: CareerState): Rung[] {
  const player = career.player;
  if (player === null) return [];
  const own = isChampion(career) ? null : career.ranking;
  return Array.from({ length: LADDER_DEPTH }, (_, i) => {
    const ranking = i + 1;
    const isPlayer = own === ranking;
    return {
      ranking,
      isPlayer,
      fighter: isPlayer ? player : contenderAt(career, player.weightClass, slotAtRanking(ranking, own)).fighter,
    };
  });
}

/** Who holds the belt in the player's division: the player, or someone else. */
export function championOf(career: CareerState): Fighter | null {
  if (career.player === null) return null;
  return isChampion(career) ? career.player : contenderAt(career, career.player.weightClass, CHAMPION_SLOT).fighter;
}

/** Wins over better-ranked men until #1, at this career's pace. */
export function winsToTitle(ranking: number | null, length: CareerState['length']): number | null {
  if (ranking === null) return null;
  return Math.ceil(Math.max(0, ranking - 1) / lengthOf(length).step);
}
