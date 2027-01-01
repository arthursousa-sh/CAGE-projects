// prep.ts — M10 (spec §6): what studying a booked opponent buys on fight night.
// Two things, both small and both visible: plans that only a prepared fighter
// can follow, and a wider window on the decisions where this opponent's habits
// show up. A tendency the scout got wrong widens nothing (§16.5's honesty rule).

import { balance, gamePlans } from '../content';
import type { Fighter, GamePlan, PromptSituation } from '../engine/types';
import type { DescriptorId, Tendency } from './identity';

const TELLS: Readonly<Record<DescriptorId, readonly PromptSituation[]>> = Object.freeze({
  'pressure-striker': ['feetDefence'],
  technician: ['feetDefence', 'feetOffence'],
  'chain-wrestler': ['takedownTheirs'],
  'top-control-grinder': ['groundBottom', 'subTheirs'],
  'front-runner': ['feetDefence'],
  'late-rounds-grinder': ['feetOffence'],
  granite: ['groundTop'],
  'suspect-chin': ['feetOffence', 'hurtThem'],
  'reads-the-fight': ['takedownYours'],
});

/** Whether this decision is one the camp studied. */
export function isStudied(prep: number, tendencies: readonly Tendency[], situation: PromptSituation): boolean {
  return prep > 0 && tendencies.some((tendency) => tendency.true && TELLS[tendency.id].includes(situation));
}

/** How much wider than usual a gesture's window is: 1 is no help at all. */
export function gestureEase(input: {
  prep: number;
  tendencies: readonly Tendency[];
  situation: PromptSituation;
  signature: boolean;
  player: Pick<Fighter, 'traits'>;
}): number {
  const studied = isStudied(input.prep, input.tendencies, input.situation)
    ? (Math.min(100, input.prep) / 100) * balance.prepWindow
    : 0;
  // M12: a trait makes the signature move more of a signature.
  const drilled = input.signature ? input.player.traits.length * balance.traitSignatureWindow : 0;
  return 1 + studied + drilled;
}

/** Plans this much preparation allows. */
export function plansAt(prep: number): GamePlan[] {
  return gamePlans.filter((plan) => (plan.prep ?? 0) <= prep);
}

/** The next plan more preparation would open, or null when all are. */
export function nextPlan(prep: number): GamePlan | null {
  return gamePlans
    .filter((plan) => (plan.prep ?? 0) > prep)
    .sort((a, b) => (a.prep ?? 0) - (b.prep ?? 0))[0] ?? null;
}
