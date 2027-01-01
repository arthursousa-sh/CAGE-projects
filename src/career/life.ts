// life.ts — DESIGN.md §8.3: the three bars that decay weekly, and the one thing
// each of them scales. M10 replaced the life slider with a card; the decay and
// the multipliers are the same rules as before.

export interface LifeBars {
  trainingPartners: number;
  partner: number;
  sponsors: number;
}

export const initialLifeBars: LifeBars = { trainingPartners: 100, partner: 100, sponsors: 100 };

export interface LifeBalance {
  weeklyDecay: { partner: number; hype: number; sponsor: number; trainingPartners: number };
}

export function clamp100(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/** One week of decay, plus whatever the life cards put back into every bar. */
export function resolveLifeWeek(
  bars: LifeBars,
  hype: number,
  gain: number,
  balance: LifeBalance,
): { bars: LifeBars; hype: number } {
  const restored = Math.max(0, gain);
  return {
    bars: {
      trainingPartners: clamp100(bars.trainingPartners - balance.weeklyDecay.trainingPartners + restored),
      partner: clamp100(bars.partner - balance.weeklyDecay.partner + restored),
      sponsors: clamp100(bars.sponsors - balance.weeklyDecay.sponsor + restored),
    },
    hype: clamp100(hype - balance.weeklyDecay.hype),
  };
}

/** 0..1: how much of the gym's room shows up for the player. */
export function trainingPartnerQuality(bars: LifeBars): number {
  return bars.trainingPartners / 100;
}

/** 0..1: how well the player rests. */
export function campFocusMultiplier(bars: LifeBars): number {
  return 0.4 + 0.6 * (bars.partner / 100);
}

/** 0.5..1: how much of a purse the sponsors hold up. */
export function sponsorPurseMultiplier(bars: LifeBars): number {
  return 0.5 + 0.5 * (bars.sponsors / 100);
}
