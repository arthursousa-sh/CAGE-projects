// Loop 9.13 — plan options from the scouting report (DESIGN.md §16.5).
//
// The player's own default plan is always recommended. The first shown
// tendency that points at a different plan recommends that plan too, with the
// tendency as its reason. Tendencies come from `tendenciesFor`, so at low
// fight IQ the reason can be a false one — the honesty rule, shown with the
// same confidence as a true one.

import type { Fighter, GamePlan, GamePlanId, RNG } from '../engine';
import { defaultPlanFor } from '../engine';
import { plansAt } from './prep';
import { tendenciesFor, type DescriptorId } from './identity';

export interface PlanOption {
  plan: GamePlan;
  recommended: boolean;
  reason: DescriptorId | null;
}

/** The plans that answer a tendency, best first. The first one this camp has
 *  prepared for is the one the scout recommends. */
const PLANS_FOR_TENDENCY: Record<DescriptorId, readonly GamePlanId[]> = {
  'suspect-chin': ['hunt', 'pressure'],
  'chain-wrestler': ['wall', 'distance'],
  'top-control-grinder': ['wall', 'distance'],
  'front-runner': ['counter'],
  'pressure-striker': ['counter'],
  technician: ['groundEarly'],
  'late-rounds-grinder': ['hunt', 'pressure'],
  granite: ['groundEarly'],
  'reads-the-fight': ['distance'],
};

/** What the scout page says to try against a habit, best first. */
export const plansFor = (id: DescriptorId): readonly GamePlanId[] => PLANS_FOR_TENDENCY[id];

/**
 * Every plan this much preparation allows, with at most two marked: the one
 * that fits the fighter, and the one that answers what the scout saw.
 */
export function planOptions(player: Fighter, opponent: Fighter, rng: RNG, prep = 0): PlanOption[] {
  const plans = plansAt(prep);
  const own = defaultPlanFor(player.archetype);
  const answer = (id: DescriptorId) => PLANS_FOR_TENDENCY[id].find((plan) => plans.some((open) => open.id === plan));
  const hint = tendenciesFor(opponent, player.attributes.fightIQ, rng)
    .find((tendency) => answer(tendency.id) !== undefined && answer(tendency.id) !== own);
  const hinted = hint ? answer(hint.id) : null;

  return plans
    .map((plan): PlanOption => {
      if (plan.id === own) return { plan, recommended: true, reason: null };
      if (plan.id === hinted && hint) return { plan, recommended: true, reason: hint.id };
      return { plan, recommended: false, reason: null };
    })
    // The sheet is taller than a phone: what the corner would pick comes first.
    .sort((a, b) => Number(b.recommended) - Number(a.recommended));
}
