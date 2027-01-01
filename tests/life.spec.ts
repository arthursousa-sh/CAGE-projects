import { describe, expect, it } from 'vitest';
import {
  campFocusMultiplier,
  initialLifeBars,
  resolveLifeWeek,
  sponsorPurseMultiplier,
  trainingPartnerQuality,
  type LifeBalance,
  type LifeBars,
} from '../src/career/life';
import { resolveWeek } from '../src/career/week';
import { offerQuality, type MatchmakingBalance } from '../src/career/matchmaking';
import { prospect } from './support/autoplay';

const lifeBalance: LifeBalance = {
  weeklyDecay: { partner: 4, hype: 3, sponsor: 3, trainingPartners: 5 },
};


const matchBalance: MatchmakingBalance = {
  baseOfferPurse: 5000,
  offerPursePerRankingPoint: 400,
  offerPursePerHype: 50,
  baseHypeReward: 5,
};


describe('resolveLifeWeek', () => {
  it('decays every bar and hype by the configured weekly amount when unfed', () => {
    const { bars, hype } = resolveLifeWeek(initialLifeBars, 100, 0, lifeBalance);
    expect(bars.trainingPartners).toBe(100 - lifeBalance.weeklyDecay.trainingPartners);
    expect(bars.partner).toBe(100 - lifeBalance.weeklyDecay.partner);
    expect(bars.sponsors).toBe(100 - lifeBalance.weeklyDecay.sponsor);
    expect(hype).toBe(100 - lifeBalance.weeklyDecay.hype);
  });

  it('clamps decay at 0, never negative', () => {
    const depleted: LifeBars = { trainingPartners: 1, partner: 1, sponsors: 1 };
    const { bars, hype } = resolveLifeWeek(depleted, 1, 0, lifeBalance);
    expect(bars.trainingPartners).toBe(0);
    expect(bars.partner).toBe(0);
    expect(bars.sponsors).toBe(0);
    expect(hype).toBe(0);
  });

  it('life sessions feed the three bars evenly and offsets decay, but never feeds hype', () => {
    const { bars, hype } = resolveLifeWeek(initialLifeBars, 50, 10, lifeBalance);
    // gain per bar = 10 * 2.5 / 3 ≈ 8.33, comfortably more than any single
    // bar's weekly decay, so a well-fed week nets a gain (clamped at 100).
    expect(bars.trainingPartners).toBe(100);
    expect(bars.partner).toBe(100);
    expect(bars.sponsors).toBe(100);
    // hype has no feed channel — it only decays here, fighting is what grows it.
    expect(hype).toBe(50 - lifeBalance.weeklyDecay.hype);
  });

  it('clamps a gain at 100, never over', () => {
    const { bars } = resolveLifeWeek(initialLifeBars, 100, 100, lifeBalance);
    expect(bars.trainingPartners).toBeLessThanOrEqual(100);
    expect(bars.partner).toBeLessThanOrEqual(100);
    expect(bars.sponsors).toBeLessThanOrEqual(100);
  });
});

describe('derived multipliers', () => {
  it('trainingPartnerQuality and campFocusMultiplier are 1 at full bars and lowest at empty', () => {
    expect(trainingPartnerQuality(initialLifeBars)).toBe(1);
    expect(campFocusMultiplier(initialLifeBars)).toBe(1);
    const empty: LifeBars = { trainingPartners: 0, partner: 0, sponsors: 0 };
    expect(trainingPartnerQuality(empty)).toBe(0);
    // M10: a cold house slows a body down; it does not stop it healing.
    expect(campFocusMultiplier(empty)).toBeCloseTo(0.4);
  });

  it('sponsorPurseMultiplier is floored at 0.5, never fully zeroes a purse', () => {
    const empty: LifeBars = { trainingPartners: 0, partner: 0, sponsors: 0 };
    expect(sponsorPurseMultiplier(initialLifeBars)).toBe(1);
    expect(sponsorPurseMultiplier(empty)).toBe(0.5);
  });
});

describe('neglect vs. fed — the measurable tension (Loop 4.1 exit gate)', () => {
  const WEEKS = 8;
  function barsAfter(gainPerWeek: number): LifeBars {
    let bars = initialLifeBars;
    for (let i = 0; i < WEEKS; i++) ({ bars } = resolveLifeWeek(bars, 50, gainPerWeek, lifeBalance));
    return bars;
  }
  const neglected = barsAfter(0);
  const fed = barsAfter(10);
  const career = prospect('NEGLECT001');
  const weekWith = (lifeBars: LifeBars) => resolveWeek(
    { ...career, lifeBars, player: { ...career.player!, condition: { health: 40, injuries: [] } } },
    ['strength', 'recovery'],
  );

  it('the same training teaches less in an empty room', () => {
    expect(weekWith(neglected).report.attributes.power!).toBeLessThan(weekWith(fed).report.attributes.power!);
  });

  it('the same rest mends less in a cold house', () => {
    expect(weekWith(neglected).report.health).toBeLessThan(weekWith(fed).report.health);
  });

  it('the same offer pays less after weeks of sponsor neglect', () => {
    const purse = (bars: LifeBars) => offerQuality(10, 50, matchBalance, sponsorPurseMultiplier(bars)).purse;
    expect(purse(neglected)).toBeLessThan(purse(fed));
  });

  it('a life card gives back more than a week takes', () => {
    const worn = { trainingPartners: 50, partner: 50, sponsors: 50 };
    const { career: after } = resolveWeek({ ...career, lifeBars: worn }, ['life']);
    for (const bar of ['trainingPartners', 'partner', 'sponsors'] as const) expect(after.lifeBars[bar]).toBeGreaterThan(50);
  });
});
