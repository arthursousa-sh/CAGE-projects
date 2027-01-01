// sponsors.ts — M13: deals with a condition and a payout. The `sponsors` life
// bar still scales every purse (career/life.ts); a deal is a separate promise,
// signed from a short list and settled bout by bout.

import { sponsors, type SponsorDef } from '../content';
import type { FightMethod, FightTier } from '../engine/types';
import type { CareerState } from '../state/store';
import { careerRng } from './seed';

export interface Deal {
  id: string;
  fightsLeft: number;
}

export const MAX_DEALS = 2;
const CANDIDATES = 3;

export function sponsorById(id: string): SponsorDef | null {
  return sponsors.find((sponsor) => sponsor.id === id) ?? null;
}

/** Who is interested right now. The list turns over after every fight. */
export function sponsorOffers(career: CareerState): SponsorDef[] {
  if (career.player === null || career.retired || career.deals.length >= MAX_DEALS) return [];
  const rng = careerRng(career.seed, 'sponsor', career.fightHistory.length);
  const open = sponsors.filter(
    (sponsor) => career.hype >= sponsor.minHype && !career.deals.some((deal) => deal.id === sponsor.id),
  );
  // Best-known names first, with a seeded shuffle so the same two do not
  // top every list at the same hype.
  return open
    .map((sponsor) => ({ sponsor, order: sponsor.minHype + rng.next() * 25 }))
    .sort((a, b) => b.order - a.order)
    .slice(0, CANDIDATES)
    .map(({ sponsor }) => sponsor);
}

export function signDeal(career: CareerState, id: string): CareerState {
  const sponsor = sponsorOffers(career).find((candidate) => candidate.id === id);
  if (!sponsor || career.player === null) return career;
  const gear = career.player.gear ?? { shorts: 0, gloves: 0 };
  return {
    ...career,
    purse: career.purse + sponsor.signing,
    deals: [...career.deals, { id, fightsLeft: sponsor.fights }],
    // Wearing their colours is part of the contract, and visible on fight night.
    player: sponsor.colours === undefined
      ? career.player
      : { ...career.player, gear: { ...gear, shorts: sponsor.colours } },
  };
}

export interface DealPayout {
  id: string;
  amount: number;
  /** The contract ended with this fight. */
  ended: boolean;
}

export interface SettledDeals {
  deals: Deal[];
  payouts: DealPayout[];
}

export interface DealContext {
  outcome: 'win' | 'loss' | 'draw';
  method: FightMethod;
  tier: FightTier;
  /** Consecutive wins including this bout. */
  streak: number;
}

function met(condition: SponsorDef['condition'], ctx: DealContext): boolean {
  const won = ctx.outcome === 'win';
  switch (condition) {
    case 'show': return true;
    case 'win': return won;
    case 'finish': return won && (ctx.method === 'KO' || ctx.method === 'TKO' || ctx.method === 'SUB');
    case 'streak': return won && ctx.streak >= 2;
    case 'main': return ctx.tier !== 'prelim';
  }
}

export function settleDeals(deals: readonly Deal[], ctx: DealContext): SettledDeals {
  const kept: Deal[] = [];
  const payouts: DealPayout[] = [];
  for (const deal of deals) {
    const sponsor = sponsorById(deal.id);
    if (!sponsor) continue;
    const fightsLeft = deal.fightsLeft - 1;
    payouts.push({ id: deal.id, amount: met(sponsor.condition, ctx) ? sponsor.bonus : 0, ended: fightsLeft <= 0 });
    if (fightsLeft > 0) kept.push({ id: deal.id, fightsLeft });
  }
  return { deals: kept, payouts };
}
