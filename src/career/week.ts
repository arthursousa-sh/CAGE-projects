// week.ts — M10: one camp week, start to finish. `resolveWeek` is the only
// place a week passes, so the countdown, the bars, the scale, the injuries and
// the slate cannot disagree about how many weeks have gone by.

import { balance } from '../content';
import type { Attributes, Injury } from '../engine/types';
import type { CareerState } from '../state/store';
import {
  legalWeek, sessionEffect, sparringInjuryChance, sparringMultiplier, type SessionId,
} from './camp';
import { payGymDues, resolveGym } from './gym';
import { clamp100, resolveLifeWeek } from './life';
import { careerRng } from './seed';
import { newlyUnlocked } from './traits';

/** What the week did, for the screen to show. Session state, never saved. */
export interface WeekReport {
  week: number;
  sessions: SessionId[];
  attributes: Partial<Attributes>;
  health: number;
  cut: number;
  prep: number;
  hype: number;
  dues: number;
  injury: Injury | null;
  sparring: number | null;
  traits: string[];
  /** Null when no fight is booked. */
  weeksLeft: number | null;
}

const SPARRING_PARTS = ['hand', 'ribs', 'nose', 'knee'];

export function resolveWeek(
  career: CareerState,
  requested: readonly SessionId[],
  /** The drill's average gesture, or 0 when auto-resolved. Ignored without a
   *  sparring card. */
  performance = 0,
): { career: CareerState; report: WeekReport } {
  const player = career.player;
  if (player === null) throw new Error('resolveWeek: no career');
  const sessions = legalWeek(career, requested);
  const sparred = sessions.includes('sparring');
  const multiplier = sparred ? sparringMultiplier(performance) : 1;

  const attributes = { ...player.attributes };
  const gains: Partial<Attributes> = {};
  // A body mends a little by itself; the recovery card is what mends it a lot.
  let health = balance.camp.restPerWeek;
  let cut = 0;
  let bars = 0;
  let prep = 0;
  for (const id of sessions) {
    // Each session is read against the fighter as the week stands, so the fifth
    // round of pads is worth a little less than the first once past the cap.
    const effect = sessionEffect({ ...career, player: { ...player, attributes } }, id, multiplier);
    for (const [key, gain] of Object.entries(effect.attributes) as [keyof Attributes, number][]) {
      attributes[key] = Math.min(100, attributes[key] + gain);
      gains[key] = (gains[key] ?? 0) + gain;
    }
    health += effect.health;
    cut += effect.cut;
    bars += effect.bars;
    prep += effect.prep;
  }

  const healed = player.condition.injuries
    .map((injury) => ({
      ...injury,
      weeksRemaining: injury.weeksRemaining - 1 - career.staff.physio * balance.staff.physioHealing,
    }))
    .filter((injury) => injury.weeksRemaining > 0);

  // One unconditional draw per week, so taking or skipping the drill never
  // moves anything else in the career.
  const rng = careerRng(career.seed, 'sparring', career.week);
  const roll = rng.next();
  let injury: Injury | null = null;
  if (sparred && roll < sparringInjuryChance(player)) {
    injury = {
      id: `sparring-${career.week}`,
      bodyPart: SPARRING_PARTS[Math.floor(rng.next() * SPARRING_PARTS.length)],
      severity: 20 + Math.round(rng.next() * 20),
      weeksRemaining: 1 + Math.floor(rng.next() * 2),
    };
    health -= balance.camp.sparringHealthCost;
  }

  const nextHealth = clamp100(player.condition.health + health);
  const life = resolveLifeWeek(career.lifeBars, career.hype, bars, balance);
  const gym = resolveGym(career);
  const purse = payGymDues(career.purse, gym);
  const booking = career.booking
    ? {
        ...career.booking,
        weeksLeft: Math.max(0, career.booking.weeksLeft - 1),
        prep: Math.min(100, career.booking.prep + prep),
      }
    : null;
  // Nobody signed: the week is time the matchmaker spent looking elsewhere.
  const hype = booking ? life.hype : clamp100(life.hype - balance.offers.declineHype);
  const traits = newlyUnlocked(attributes, career.traitsUnlocked);

  return {
    career: {
      ...career,
      player: {
        ...player,
        attributes,
        condition: { health: nextHealth, injuries: injury ? [...healed, injury] : healed },
      },
      week: career.week + 1,
      purse,
      hype,
      lifeBars: life.bars,
      weightCutProgress: Math.min(100, career.weightCutProgress + cut),
      booking,
      slate: booking ? career.slate : career.slate + 1,
      sparringRest: injury ? balance.camp.sparringRestWeeks : Math.max(0, career.sparringRest - 1),
      traitsUnlocked: [...career.traitsUnlocked, ...traits],
      lastWeekPlan: [...sessions],
    },
    report: {
      week: career.week + 1,
      sessions,
      attributes: gains,
      health: nextHealth - player.condition.health,
      cut: Math.min(100, career.weightCutProgress + cut) - career.weightCutProgress,
      prep: booking && career.booking ? booking.prep - career.booking.prep : 0,
      hype: hype - career.hype,
      dues: career.purse - purse,
      injury,
      sparring: sparred ? performance : null,
      traits,
      weeksLeft: booking ? booking.weeksLeft : null,
    },
  };
}
