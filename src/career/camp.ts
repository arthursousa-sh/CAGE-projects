// camp.ts — M10: a week is five session slots, filled with cards that each say
// exactly what they move. Pure: the camp screen, the lab and the tests all call
// the same functions, and `sessionEffect` is both what the card prints and what
// the week applies, so a chip cannot promise something the week does not do.

import { balance } from '../content';
import type { Attributes, Fighter } from '../engine/types';
import type { CareerState } from '../state/store';
import { cutThreshold } from './divisions';
import { resolveGym, specialtyMultiplierFor, trainingPartnerCeiling } from './gym';
import { lengthOf } from './length';
import { campFocusMultiplier, trainingPartnerQuality } from './life';

export const TRAINING_SESSIONS = ['striking', 'wrestling', 'jiujitsu', 'strength', 'roadwork', 'film'] as const;
export const SESSIONS = [...TRAINING_SESSIONS, 'sparring', 'recovery', 'weight', 'life'] as const;
export type SessionId = (typeof SESSIONS)[number];

export interface SessionEffect {
  attributes: Partial<Attributes>;
  health: number;
  cut: number;
  bars: number;
  prep: number;
}

const NOTHING: Readonly<SessionEffect> = Object.freeze({ attributes: {}, health: 0, cut: 0, bars: 0, prep: 0 });

/** How well a session lands: the gym's room, who is in it, and hired partners. */
export function trainingQuality(career: Pick<CareerState, 'gymId' | 'currentGym' | 'lifeBars' | 'staff'>): number {
  const { qualityFloor } = balance.camp;
  const room = trainingPartnerCeiling(resolveGym(career)) * trainingPartnerQuality(career.lifeBars);
  return qualityFloor + (1 - qualityFloor) * room + career.staff.partners * balance.staff.partnersGain;
}

/** Full gains up to the soft cap, shrinking to nothing at 100. */
export function diminish(value: number): number {
  const { softCap } = balance.camp;
  return value <= softCap ? 1 : Math.max(0, (100 - value) / (100 - softCap));
}

/** What one session of `id` does this week. `multiplier` is the sparring bonus. */
export function sessionEffect(career: CareerState, id: SessionId, multiplier = 1): SessionEffect {
  const player = career.player;
  if (player === null) return NOTHING;
  const camp = balance.camp;
  switch (id) {
    case 'recovery':
      return {
        ...NOTHING,
        health: camp.recovery * campFocusMultiplier(career.lifeBars) + career.staff.physio * balance.staff.physioRecovery,
      };
    case 'weight':
      return { ...NOTHING, cut: camp.weight + career.staff.nutrition * balance.staff.nutritionWeight };
    case 'life':
      return { ...NOTHING, bars: camp.life };
    case 'sparring':
      return { ...NOTHING, prep: career.booking ? camp.prepSparring : 0 };
    default: {
      const gym = resolveGym(career);
      const quality = trainingQuality(career);
      const attributes: Partial<Attributes> = {};
      for (const [key, base] of Object.entries(camp.gains[id]) as [keyof Attributes, number][]) {
        attributes[key] = base * quality * specialtyMultiplierFor(gym.specialty, key, balance)
          * lengthOf(career.length).gain * diminish(player.attributes[key]) * multiplier;
      }
      const prep = id === 'film' && career.booking
        ? camp.prepFilm + player.attributes.fightIQ * camp.prepFilmPerIQ
        : 0;
      return { ...NOTHING, attributes, prep };
    }
  }
}

/** Sparring is one drill a week, and none while the body is still paying for
 *  the last one. */
export function sessionLimit(career: Pick<CareerState, 'sparringRest' | 'player'>, id: SessionId): number {
  if (id !== 'sparring') return balance.camp.slots;
  const hurt = (career.player?.condition.injuries.length ?? 0) > 0;
  return career.sparringRest > 0 || hurt ? 0 : 1;
}

/** Fits a requested week into the rules: never more than the slots, never more
 *  of a card than its limit. */
export function legalWeek(career: CareerState, sessions: readonly SessionId[]): SessionId[] {
  const used = new Map<SessionId, number>();
  const out: SessionId[] = [];
  for (const id of sessions) {
    if (out.length >= balance.camp.slots) break;
    const count = used.get(id) ?? 0;
    if (count >= sessionLimit(career, id)) continue;
    used.set(id, count + 1);
    out.push(id);
  }
  return out;
}

/** What hard sparring multiplies the week's training by. `performance` is the
 *  average of the drill's gestures, in [-1, 1]; auto-resolved is 0. */
export function sparringMultiplier(performance: number): number {
  return balance.camp.sparringBase + balance.camp.sparringSwing * Math.max(-1, Math.min(1, performance));
}

export function sparringInjuryChance(player: Pick<Fighter, 'condition'>): number {
  return balance.camp.sparringInjury + (100 - player.condition.health) * balance.camp.sparringInjuryWear;
}

/**
 * What the coach would do with this week: make the weight, study the man, keep
 * the body and the house standing, and spend the rest on what this fighter is.
 * One tap for a player who does not want to plan yet, and the same camp the
 * balance was tuned on.
 */
export function coachPlan(career: CareerState): SessionId[] {
  const player = career.player;
  if (player === null) return [];
  const plan: SessionId[] = [];
  if (career.booking !== null) {
    const sessions = Math.ceil((cutThreshold(career) - career.weightCutProgress) / sessionEffect(career, 'weight').cut);
    // The scale is fight week's problem until it is the last week to fix it.
    if (sessions > 0 && (sessions >= career.booking.weeksLeft || career.weightCutProgress === 0)) plan.push('weight');
    if (sessions > 1 && career.booking.weeksLeft <= 1) plan.push(...Array.from({ length: sessions - 1 }, () => 'weight' as const));
    if (career.booking.prep < 70) plan.push('film');
  }
  if (player.condition.health < 75) plan.push('recovery');
  if (player.condition.health < 50) plan.push('recovery');
  if (Math.min(career.lifeBars.partner, career.lifeBars.trainingPartners) < 60) plan.push('life');
  const own: SessionId = player.archetype === 'striker' ? 'striking'
    : player.archetype === 'wrestler' ? 'wrestling'
      : player.archetype === 'grappler' ? 'jiujitsu' : 'strength';
  // A defence comes first when a hole was named in the amateur years.
  const hole: SessionId = player.weakness === 'striking-defense' ? 'striking'
    : player.weakness === 'takedown-defense' ? 'wrestling'
      : player.weakness === 'submission-defense' ? 'jiujitsu' : 'roadwork';
  plan.push(...([own, 'roadwork', own, hole === own ? 'strength' : hole, 'strength'] as SessionId[]));
  return legalWeek(career, plan);
}
