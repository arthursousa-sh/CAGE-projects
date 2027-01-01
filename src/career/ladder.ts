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
import { headToHead, withMeetings } from './rivals';
import { careerRng } from './seed';

export const LADDER_DEPTH = balance.unrankedEntryRanking;
/** The belt holder's slot, one above #1. */
export const CHAMPION_SLOT = 0;

export interface Contender {
  fighter: Fighter;
  gym: Gym;
}

type LadderView = Pick<CareerState, 'seed' | 'beaten' | 'length' | 'belts' | 'fightHistory'>;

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
const streamIndex = (slot: number, generation: number) => slot * 64 + generation;

const gymOf = (career: LadderView, division: string, index: number) =>
  generateGym(careerRng(`${career.seed}:gym:${division}`, 'opponent', index), balance, 'oppgym');

export function contenderAt(career: LadderView, division: string, slot: number): Contender {
  // A man who took the belt off the player is kept as he was that night, and
  // his old rung goes to somebody else.
  const usurper = beltOf(career, division)?.champion ?? null;
  if (slot === CHAMPION_SLOT && usurper) {
    const [from = 0, generation = 0] = usurper.id.split('-').slice(2).map(Number);
    return { fighter: usurper, gym: gymOf(career, division, streamIndex(from, generation)) };
  }
  let generation = 0;
  while ([...career.beaten, usurper?.id].includes(contenderId(division, slot, generation))) generation++;
  const index = streamIndex(slot, generation);
  const fighter = generateOpponent(
    archetypes, namePools, careerRng(`${career.seed}:ladder:${division}`, 'opponent', index),
    { weightClass: division, idPrefix: 'opp', ranking: Math.max(1, slot) },
    (faceRng) => serializeFaceCode(faceFromSeed(faceRng)),
  );
  const id = contenderId(division, slot, generation);
  return {
    fighter: withMeetings(withStrength({ ...fighter, id }, rungStrength(slot, career.length)), headToHead(career.fightHistory, id)),
    gym: gymOf(career, division, index),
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
