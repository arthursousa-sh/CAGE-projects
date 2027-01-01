// divisions.ts — M13: four men's divisions. Each has its own seeded ladder and
// belt (career/ladder.ts). The player belongs to one by build and can fight a
// step or more away from it, at a price this file states once.

import { balance } from '../content';
import type { Fighter } from '../engine/types';
import type { CareerState } from '../state/store';

export const DIVISIONS = [
  { id: 'featherweight', kg: 66 },
  { id: 'lightweight', kg: 70 },
  { id: 'welterweight', kg: 77 },
  { id: 'middleweight', kg: 84 },
] as const;

export type DivisionId = (typeof DIVISIONS)[number]['id'];

export function divisionIndex(id: string): number {
  const at = DIVISIONS.findIndex((division) => division.id === id);
  return at === -1 ? 1 : at;
}

/** FaceCode's `build` slot runs 0 (lean) to 4 (heavy). */
export function divisionForBuild(build: number): DivisionId {
  return DIVISIONS[Math.max(0, Math.min(DIVISIONS.length - 1, Math.round((build / 4) * (DIVISIONS.length - 1))))].id;
}

/** Positive above the player's natural division, negative below it. */
export function divisionSteps(career: Pick<CareerState, 'homeDivision' | 'player'>): number {
  if (career.player === null) return 0;
  return divisionIndex(career.player.weightClass) - divisionIndex(career.homeDivision);
}

/** What it takes to make weight cleanly: dearer below home, easier above it. */
export function cutThreshold(career: Pick<CareerState, 'homeDivision' | 'player'>): number {
  return Math.max(0, balance.cutQualityThreshold - divisionSteps(career) * balance.division.cutPerStep);
}

/** Above home the other man is simply bigger. Below it, the scale is the cost. */
export function outsized(opponent: Fighter, steps: number): Fighter {
  if (steps <= 0) return opponent;
  const attributes = { ...opponent.attributes };
  attributes.power = Math.min(97, attributes.power + steps * balance.division.powerPerStep);
  attributes.wrestling = Math.min(97, attributes.wrestling + steps * balance.division.wrestlingPerStep);
  return { ...opponent, attributes };
}

export interface DivisionMove {
  to: DivisionId;
  direction: 'up' | 'down';
  /** Where the player would start on the new ladder. */
  ranking: number | null;
}

export function beltOf(career: Pick<CareerState, 'belts'>, division: string) {
  return career.belts[division] ?? null;
}

export function isChampion(career: Pick<CareerState, 'belts' | 'player'>): boolean {
  return career.player !== null && beltOf(career, career.player.weightClass)?.held === true;
}

/** The moves open between fights. A champion arrives with a name; anyone else
 *  starts the new ladder from the bottom. */
export function divisionMoves(career: CareerState): DivisionMove[] {
  if (career.player === null || career.booking !== null || career.retired) return [];
  const at = divisionIndex(career.player.weightClass);
  return ([['down', at - 1], ['up', at + 1]] as const).flatMap(([direction, index]) => {
    const division = DIVISIONS[index];
    if (!division) return [];
    const held = beltOf(career, division.id)?.held === true;
    const ranking = held ? 1 : isChampion(career) ? balance.division.championSeed : null;
    return [{ to: division.id, direction, ranking }];
  });
}

export function moveDivision(career: CareerState, to: DivisionId): CareerState {
  const move = divisionMoves(career).find((option) => option.to === to);
  if (!move || career.player === null) return career;
  return {
    ...career,
    player: { ...career.player, weightClass: to },
    ranking: move.ranking,
    slate: career.slate + 1,
    weightCutProgress: 0,
    grudge: null,
  };
}
