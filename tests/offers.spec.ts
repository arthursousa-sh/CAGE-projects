// M10 (spec §6) — dated offers: a short slate of real choices, a fight that is
// booked weeks ahead and never changes after it is signed, and a title shot for
// whoever earns #1 (M12).

import { describe, expect, it } from 'vitest';
import {
  acceptOffer, bookingBlock, isFightWeek, isShortNotice, offerInjury, opponentStreamIndex, slateFor, slateRankings,
  SLATE_SIZE, type Offer,
} from '../src/career/offers';
import { DESCRIPTORS, fidelityFor, tendenciesFor } from '../src/career/identity';
import { fightLimit } from '../src/career/length';
import { newActiveBout, runBooked } from '../src/career/bout';
import { nextStep, startBout } from '../src/career/next';
import { resolveWeek } from '../src/career/week';
import { careerRng } from '../src/career/seed';
import { balance } from '../src/content';
import { mulberry32 } from '../src/engine';
import type { Fighter } from '../src/engine/types';
import { HUB_ROUTE, OFFERS_ROUTE, parseScoutSlot, resolveRoute, TITLE_ROUTE } from '../src/routes';
import { CareerStateSchema } from '../src/state/schema';
import { initialCareerState, type CareerState } from '../src/state/store';
import { prospect } from './support/autoplay';

const SEEDS = ['ABC23456789', 'ZZZ99999', 'K7MNPQRST2', '2026-08-28'];
const careerAt = (seed: string, ranking: number | null, patch: Partial<CareerState> = {}): CareerState => ({
  ...prospect(seed), ranking, hype: 20, ...patch,
});
const champion = (seed: string, patch: Partial<CareerState> = {}): CareerState => {
  const career = careerAt(seed, 1, patch);
  return {
    ...career,
    belts: { [career.player!.weightClass]: { held: true, reigns: 1, defences: 0, champion: null } },
    ...patch,
  };
};

describe('the slate is a choice between different fights', () => {
  it.each(SEEDS)('seed %s: two or three people, none of them the same one', (seed) => {
    for (const ranking of [null, 15, 9, 4, 2]) {
      const offers = slateFor(careerAt(seed, ranking)).filter((offer) => offer.kind === 'regular');
      expect(offers.length).toBeGreaterThanOrEqual(2);
      expect(offers.length).toBeLessThanOrEqual(3);
      expect(new Set(offers.map((offer) => offer.opponent.id)).size).toBe(offers.length);
      expect(new Set(offers.map((offer) => offer.opponent.name)).size).toBe(offers.length);
    }
  });

  it.each([null, 1, 2, 3, 8, 14, 15])('ranked %s: a safe fight, and at least one that climbs', (ranking) => {
    for (const step of [2, 3, 5]) {
      const rungs = slateRankings(ranking, step);
      const ranked = rungs.filter((rung): rung is number => rung !== null);
      expect(new Set(ranked).size).toBe(ranked.length);
      for (const rung of ranked) {
        expect(rung).toBeGreaterThanOrEqual(1);
        expect(rung).toBeLessThanOrEqual(balance.unrankedEntryRanking);
        expect(rung).not.toBe(ranking);
      }
      if (ranking !== null && ranking > 1) expect(ranked.some((rung) => rung < ranking)).toBe(true);
    }
  });

  it('whoever is ranked higher pays more', () => {
    for (const seed of SEEDS) {
      const offers = slateFor(careerAt(seed, 9)).filter((offer) => !isShortNotice(offer));
      const ranked = offers.filter((offer) => offer.ranking !== null).sort((a, b) => a.ranking! - b.ranking!);
      for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].purse).toBeGreaterThan(ranked[i].purse);
    }
  });
});

describe('offers carry a date', () => {
  const sample: Offer[] = Array.from({ length: 300 }, (_, slate) => slateFor(careerAt('DATES00001', 8, { slate }))).flat();

  it('two to eight weeks out, and every length happens', () => {
    const weeks = new Set(sample.map((offer) => offer.weeksOut));
    for (const out of weeks) {
      expect(out).toBeGreaterThanOrEqual(2);
      expect(out).toBeLessThanOrEqual(8);
    }
    expect(weeks.size).toBeGreaterThanOrEqual(5);
  });

  it('short notice pays more purse and more hype for the same fight', () => {
    const career = careerAt('NOTICE0001', 8);
    const bySlot = new Map<string, Offer[]>();
    for (let slate = 0; slate < 60; slate++) {
      for (const offer of slateFor({ ...career, slate })) {
        const key = `${offer.ranking}`;
        bySlot.set(key, [...(bySlot.get(key) ?? []), offer]);
      }
    }
    let compared = 0;
    for (const offers of bySlot.values()) {
      const short = offers.find(isShortNotice);
      const long = offers.find((offer) => !isShortNotice(offer));
      if (!short || !long) continue;
      expect(short.purse).toBeGreaterThan(long.purse);
      expect(short.hypeReward).toBeGreaterThan(long.hypeReward);
      compared++;
    }
    expect(compared).toBeGreaterThan(0);
  });
});

describe('a signed fight is the fight', () => {
  const career = careerAt('ABC23456789', 8);

  it('books the offer with its weeks and no preparation', () => {
    const offer = slateFor(career)[1];
    const booked = acceptOffer(career, offer);
    expect(booked.booking).toEqual({ offer, weeksLeft: offer.weeksOut, prep: 0 });
    expect(booked.weightCutProgress).toBe(0);
    // A second signature changes nothing.
    expect(acceptOffer(booked, slateFor(career)[0])).toBe(booked);
  });

  it('counts down to fight week, and only then can he walk out', () => {
    let booked = acceptOffer(career, slateFor(career)[1]);
    expect(startBout(booked)).toBe(booked);
    while (!isFightWeek(booked)) booked = resolveWeek(booked, ['film']).career;
    const ready = { ...booked, eventWeek: booked.week };
    expect(nextStep(ready)).toBe('fight');
    const out = startBout(ready);
    expect(out.activeBout).toEqual(newActiveBout(0, ready.booking!.offer.slot, ready.booking!.offer.tier));
    expect(startBout(out)).toBe(out);
  });

  it('the opponent, the tier and the preparation are the ones booked, whatever happens to hype and ranking', () => {
    const offer = slateFor(career)[1];
    const booked = acceptOffer(career, offer);
    const ready = startBout({ ...booked, booking: { ...booked.booking!, weeksLeft: 0, prep: 60 } });
    const moved = { ...ready, hype: 99, ranking: 2, slate: 40 };
    expect(runBooked(moved)!.result).toEqual(runBooked(ready)!.result);
    expect(runBooked(ready)!.result.summary.fighterBId).toBe(offer.opponent.id);
    // Preparation is part of the bout, so it has to be part of the save.
    const saved = CareerStateSchema.parse(JSON.parse(JSON.stringify(ready)));
    expect(runBooked(saved as CareerState)!.result).toEqual(runBooked(ready)!.result);
  });

  it('there is no bout to run without a booking', () => {
    expect(runBooked(career)).toBeNull();
  });
});

describe('reaching #1 earns a title shot (M12)', () => {
  it.each(SEEDS)('seed %s: only #1 is offered the belt, over five rounds', (seed) => {
    expect(slateFor(careerAt(seed, 2)).some((offer) => offer.kind === 'title')).toBe(false);
    const shot = slateFor(careerAt(seed, 1)).find((offer) => offer.kind === 'title')!;
    expect(shot.tier).toBe('title');
    expect(shot.weeksOut).toBe(balance.offers.titleWeeks);
    const others = slateFor(careerAt(seed, 1)).filter((offer) => offer.kind === 'regular');
    for (const other of others) expect(shot.purse).toBeGreaterThan(other.purse);
  });

  it('a champion is offered defences against the top contenders, and nothing else', () => {
    const offers = slateFor(champion('ABC23456789'));
    expect(offers.map((offer) => offer.kind)).toEqual(['defence', 'defence', 'defence']);
    expect(offers.map((offer) => offer.ranking).sort()).toEqual([1, 2, 3]);
    for (const offer of offers) expect(offer.tier).toBe('title');
  });

  it('every defence makes the next challenger better', () => {
    const level = (defences: number) => {
      const career = champion('ABC23456789');
      const belts = { [career.player!.weightClass]: { held: true, reigns: 1, defences, champion: null } };
      const { attributes } = slateFor({ ...career, belts })[0].opponent;
      return Object.values(attributes).reduce((sum, value) => sum + value, 0);
    };
    expect(level(4)).toBeGreaterThan(level(0));
  });
});

describe('the slate regenerates from the seed', () => {
  it.each(SEEDS)('seed %s: the same career state gives the same slate twice', (seed) => {
    expect(slateFor(careerAt(seed, 7))).toEqual(slateFor(careerAt(seed, 7)));
  });

  it('a new slate brings new unranked opponents; the ranked ones stay who they are', () => {
    const names = (slate: number, ranking: number | null) =>
      slateFor(careerAt('ABC23456789', ranking, { slate })).map((offer) => offer.opponent.name);
    expect(names(1, null).slice(0, 2)).not.toEqual(names(0, null).slice(0, 2));
    expect(names(1, 8)).toEqual(names(0, 8));
  });

  it('(slate, slot) maps to a collision-free stream index across a whole career', () => {
    const seen = new Set<number>();
    for (let slate = 0; slate < 200; slate++) {
      for (let slot = 0; slot < SLATE_SIZE; slot++) seen.add(opponentStreamIndex(slate, slot));
    }
    expect(seen.size).toBe(200 * SLATE_SIZE);
  });
});

describe('scouting fidelity reaches the card — §16.5, §6.6', () => {
  it.each([[80, 3, 0], [55, 2, 0], [30, 2, 1]])('fightIQ %i yields %i tendencies with %i false', (iq, count, falseCount) => {
    expect(fidelityFor(iq)).toMatchObject({ count, falseTendencies: falseCount });
    for (const offer of slateFor(careerAt('ABC23456789', 8))) {
      const read = tendenciesFor(offer.opponent, iq, mulberry32(7));
      expect(read.length).toBeLessThanOrEqual(count);
      expect(read.filter((t) => !t.true).length).toBeLessThanOrEqual(falseCount);
      for (const t of read) {
        expect(t.true).toBe(DESCRIPTORS.find((d) => d.id === t.id)!.test(offer.opponent.attributes));
      }
    }
  });

  it('re-reading the same card gives the same read', () => {
    const offer = slateFor(careerAt('ABC23456789', 8))[1];
    const read = () => tendenciesFor(offer.opponent, 30, careerRng('ABC23456789:scout', 'opponent', 1)).map((t) => t.id);
    expect(read()).toEqual(read());
  });

  it('an opponent who satisfies no predicate yields no true tendency', () => {
    const bland = {
      attributes: { power: 55, technique: 55, speed: 55, wrestling: 55, groundControl: 55, chin: 55, cardio: 55, fightIQ: 55 },
    } as Fighter;
    expect(tendenciesFor(bland, 80, mulberry32(3)).filter((t) => t.true)).toHaveLength(0);
  });
});

describe('when nobody can be booked, the reason is a fact', () => {
  const career = careerAt('heal-seed', 7);
  const hurt = (weeks: number): CareerState => ({
    ...career,
    player: {
      ...career.player!,
      condition: { health: 55, injuries: [{ id: 'inj', bodyPart: 'hand', severity: 45, weeksRemaining: weeks }] },
    },
  });

  it('a healthy fighter with fights left is not blocked', () => {
    expect(bookingBlock(career)).toBeNull();
  });

  it('an injury only blocks the fights it would still be open for', () => {
    const offer = slateFor(career).find((candidate) => candidate.weeksOut < 8)!;
    expect(offerInjury(hurt(offer.weeksOut), offer)).toBeNull();
    expect(offerInjury(hurt(offer.weeksOut + 1), offer)).not.toBeNull();
    expect(acceptOffer(hurt(offer.weeksOut + 1), offer).booking).toBeNull();
    expect(acceptOffer(hurt(offer.weeksOut), offer).booking).not.toBeNull();
  });

  it('healing is what reopens the slate, and it terminates', () => {
    let out = hurt(12);
    expect(bookingBlock(out)).toMatchObject({ reason: 'injury' });
    expect(nextStep({ ...out, eventWeek: 99 })).toBe('heal');
    let weeks = 0;
    while (bookingBlock(out) !== null && weeks < 40) {
      out = resolveWeek(out, ['recovery']).career;
      weeks++;
    }
    expect(weeks).toBe(12 - Math.max(...balance.offers.weeks));
  });

  it('the last fight of the chosen length is the last one', () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      const fights = fightLimit({ length });
      const spent: CareerState = {
        ...career, length,
        player: { ...career.player!, record: { wins: fights, losses: 0, draws: 0, noContests: 0 } },
      };
      expect(bookingBlock(spent)).toEqual({ reason: 'fight-cap', fights });
      expect(acceptOffer(spent, slateFor(career)[0])).toBe(spent);
    }
  });
});

describe('a bad :i resolves to #/offers — §16.3 row 10', () => {
  const active: CareerState = { ...initialCareerState, seed: 'ABC23456789', player: { weightClass: 'lightweight' } as Fighter };

  it.each(['0', '1', '4'])('slot %s is a real slot', (i) => {
    expect(parseScoutSlot(`/scout/${i}`)).toBe(Number(i));
    expect(resolveRoute(active, `/scout/${i}`)).toBe(`/scout/${i}`);
  });

  it.each(['6', '99', '-1', '1.5', 'x', '', '2x', 'NaN', 'Infinity'])('bad index %s falls back to the slate', (i) => {
    expect(parseScoutSlot(`/scout/${i}`)).toBeNull();
    expect(resolveRoute(active, `/scout/${i}`)).toBe(OFFERS_ROUTE);
  });

  it('is illegal without a career, after it, and during a bout', () => {
    expect(resolveRoute(initialCareerState, '/scout/2')).toBe(TITLE_ROUTE);
    expect(resolveRoute(initialCareerState, OFFERS_ROUTE)).toBe(TITLE_ROUTE);
    expect(resolveRoute({ ...active, retired: true }, OFFERS_ROUTE)).toBe(HUB_ROUTE);
    expect(resolveRoute({ ...active, activeBout: newActiveBout(0, 3, 'main') }, '/scout/1')).toBe(HUB_ROUTE);
  });
});
