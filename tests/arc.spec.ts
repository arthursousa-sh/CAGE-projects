// M12 and M13 — the career arc (spec §6): a length chosen by playing time, belts
// that are won, defended and lost, rivals, traits, divisions, sponsors, staff.

import { describe, expect, it } from 'vitest';
import { resolveWeek } from '../src/career/week';
import { cutThreshold, divisionForBuild, divisionMoves, DIVISIONS, isChampion, moveDivision, outsized } from '../src/career/divisions';
import { rungsFor } from '../src/career/ladder';
import { CAREER_LENGTHS, lengthOf } from '../src/career/length';
import { acceptOffer, slateFor, type Offer } from '../src/career/offers';
import { nextRanking, winStreak } from '../src/career/progression';
import { headToHead, MAX_MEETINGS, nextGrudge } from '../src/career/rivals';
import { MAX_DEALS, settleDeals, signDeal, sponsorById, sponsorOffers } from '../src/career/sponsors';
import { cornerCoach, hireStaff, staffCost, STAFF_ROLES } from '../src/career/staff';
import { newlyUnlocked, toggleTrait } from '../src/career/traits';
import { balance, sponsors, traits } from '../src/content';
import { mulberry32, simulateFight } from '../src/engine';
import type { Fighter, FightSummary } from '../src/engine/types';
import { traitEffects } from '../src/engine/traits';
import { adviceAccuracy } from '../src/narration/corner';
import type { CareerState } from '../src/state/store';
import { onFightWeek, playCareer, prospect, SENSIBLE } from './support/autoplay';

const base = prospect('ARCSEED0001');
const division = base.player!.weightClass;
const held = (patch: object = {}) => ({ [division]: { held: true, reigns: 1, defences: 0, champion: null, ...patch } });

describe('three lengths, one shape', () => {
  const run = (length: CareerState['length'], n = 40) =>
    Array.from({ length: n }, (_, i) => playCareer(prospect(`LEN${i}`, { length })));

  it.each(CAREER_LENGTHS)('%s: every career ends, and a title shot is within reach', (length) => {
    const careers = run(length);
    for (const { career, fights } of careers) {
      expect(career.retired).toBe(true);
      expect(fights.length).toBeLessThanOrEqual(lengthOf(length).fights);
    }
    const shots = careers.filter(({ fights }) => fights.some(({ offer }) => offer.kind === 'title')).length;
    expect(shots / careers.length, `${shots} of ${careers.length}`).toBeGreaterThan(0.35);
  });

  it('a sensible first career wins more than it loses, and never just wins', () => {
    const fights = run('standard').flatMap((career) => career.fights);
    const wins = fights.filter(({ report }) => report.outcome === 'win').length / fights.length;
    expect(wins).toBeGreaterThan(0.52);
    expect(wins).toBeLessThan(0.75);
  });

  it('good hands are worth something over a career, without replacing the camp', () => {
    const rate = (performance: number | null, train = SENSIBLE.train) => {
      const fights = Array.from({ length: 40 }, (_, i) => playCareer(prospect(`HANDS${i}`), {
        policy: { perform: () => performance, train },
      }).fights).flat();
      return fights.filter(({ report }) => report.outcome === 'win').length / fights.length;
    };
    expect(rate(1)).toBeGreaterThan(rate(-1) + 0.05);
    expect(rate(0)).toBeGreaterThan(rate(0, () => []) + 0.1);
  });

  it('no single card wins careers: a mixed camp beats training one thing', () => {
    const rate = (sessions: ('strength' | 'striking' | 'roadwork' | 'film')[]) => {
      const fights = Array.from({ length: 30 }, (_, i) => playCareer(prospect(`MIX${i}`, { persona: { style: 'striker', signature: 'sigCross' } }), {
        policy: { train: (career) => [...(career.booking && career.weightCutProgress < 50 ? ['weight' as const] : []), ...sessions] },
      }).fights).flat();
      return fights.filter(({ report }) => report.outcome === 'win').length / fights.length;
    };
    const mixed = rate(['strength', 'striking', 'roadwork', 'striking']);
    for (const only of ['strength', 'striking', 'roadwork', 'film'] as const) {
      expect(mixed, only).toBeGreaterThan(rate([only, only, only, only]));
    }
  });
});

describe('the belt is won, defended and lost', () => {
  it('a title fight is the only way to it, and losing one costs the place in line', () => {
    const at = (outcome: 'win' | 'loss' | 'draw') => nextRanking({ ranking: 1, length: 'standard' }, { kind: 'title', ranking: null }, outcome, balance);
    expect(at('win')).toBe(1);
    expect(at('draw')).toBe(1);
    expect(at('loss')).toBe(1 + lengthOf('standard').step);
  });

  it('happens in real careers, in order: won before defended, defended or lost after', () => {
    let won = 0;
    let defended = 0;
    let lost = 0;
    for (let i = 0; i < 60; i++) {
      let champion = false;
      const { fights, career } = playCareer(prospect(`BELT${i}`, { length: 'long' }));
      for (const { offer, report } of fights) {
        if (offer.kind === 'defence') expect(champion).toBe(true);
        if (offer.kind === 'title') expect(champion).toBe(false);
        if (report.title === 'won') { champion = true; won++; }
        if (report.title === 'defended') defended++;
        if (report.title === 'lost') { champion = false; lost++; }
      }
      expect(isChampion(career)).toBe(champion);
      const belt = career.belts[career.player!.weightClass];
      if (belt) {
        expect(belt.reigns).toBe(fights.filter(({ report }) => report.title === 'won').length);
        expect(belt.defences).toBe(fights.filter(({ report }) => report.title === 'defended').length);
      }
    }
    expect(won).toBeGreaterThan(10);
    expect(defended).toBeGreaterThan(5);
    expect(lost).toBeGreaterThan(5);
  });

  it('whoever takes the belt is the man to beat for it', () => {
    for (let i = 0; i < 80; i++) {
      const { career, fights } = playCareer(prospect(`USURP${i}`, { length: 'long' }), { policy: { choose: (c, offers) => SENSIBLE.choose(c, offers) } });
      const at = fights.findIndex(({ report }) => report.title === 'lost');
      if (at === -1) continue;
      const usurper = fights[at].offer.opponent;
      expect(career.belts[career.player!.weightClass].reigns).toBeGreaterThan(0);
      const next = fights.slice(at + 1).find(({ offer }) => offer.kind === 'title');
      if (next) { expect(next.offer.opponent.id).toBe(usurper.id); return; }
    }
    throw new Error('no career lost a belt and fought for it again');
  });
});

describe('rivals come back (the M12 gate: a rematch happens in a seeded career)', () => {
  const grudgeful = { choose: (_: CareerState, offers: readonly Offer[]) => offers.find((offer) => offer.kind === 'rematch' || offer.kind === 'trilogy') ?? offers[0] };

  it('the man who beat you is on the next slate, and the third fight is the last', () => {
    let rematches = 0;
    let trilogies = 0;
    for (let i = 0; i < 25; i++) {
      const { fights } = playCareer(prospect(`RIVAL${i}`), { policy: grudgeful });
      const meetings = new Map<string, number>();
      fights.forEach(({ offer }, k) => {
        const before = meetings.get(offer.opponent.id) ?? 0;
        if (offer.kind === 'rematch') {
          rematches++;
          expect(before).toBe(1);
          expect(fights.slice(0, k).some((past) => past.offer.opponent.id === offer.opponent.id && past.report.outcome !== 'win')).toBe(true);
        }
        if (offer.kind === 'trilogy') { trilogies++; expect(before).toBe(2); }
        meetings.set(offer.opponent.id, before + 1);
      });
    }
    expect(rematches).toBeGreaterThan(5);
    expect(trilogies).toBeGreaterThan(0);
  });

  it('nobody is met a fourth time, whoever came between, unless it is for a belt', () => {
    // The ladder keeps a man on his rung until somebody beats him, so a player
    // who keeps losing to him kept meeting him: five times, in one career seen
    // on screen, because losing to somebody else had reset the count.
    let most = 0;
    for (let i = 0; i < 40; i++) {
      const { fights } = playCareer(prospect(`AGAIN${i}`, { length: 'long' }));
      const met = new Map<string, number>();
      for (const { offer } of fights) {
        const before = met.get(offer.opponent.id) ?? 0;
        met.set(offer.opponent.id, before + 1);
        if (offer.kind !== 'title' && offer.kind !== 'defence') most = Math.max(most, before + 1);
      }
    }
    expect(most).toBe(MAX_MEETINGS);
  });

  it('a rival still on his rung is offered as what he is', () => {
    const slate = slateFor({ ...base, ranking: 9 });
    const { opponent, ranking } = slate[1];
    const lost = { fighterAId: base.player!.id, fighterBId: opponent.id, winnerId: opponent.id } as CareerState['fightHistory'][number];
    const again = slateFor({ ...base, ranking: 9, fightHistory: [lost] });
    expect(again).toHaveLength(slate.length);
    expect(again[1]).toMatchObject({ kind: 'rematch', ranking, tier: 'main' });
    expect(again[1].opponent.record.wins).toBe(opponent.record.wins + 1);
    expect(slateFor({ ...base, ranking: 9, fightHistory: [lost, lost] })[1].kind).toBe('trilogy');
  });

  it('the ranking on his card is the one on the ladder, not the one he had that night', () => {
    const met = slateFor({ ...base, ranking: 9 }).find((offer) => offer.ranking === 6)!;
    const grudge = nextGrudge(null, met, 'loss', { meetings: 1, wins: 0, losses: 1, draws: 0 });
    const rematch = (patch: Partial<CareerState>) => slateFor({ ...base, grudge, ...patch }).find((offer) => offer.kind === 'rematch')!;
    // The player went past him, which pushed him down one.
    expect(rematch({ ranking: 2 }).ranking).toBe(7);
    expect(rungsFor({ ...base, ranking: 2 })[6].fighter.id).toBe(met.opponent.id);
    // Somebody took his rung since.
    expect(rematch({ ranking: 2, beaten: [met.opponent.id] }).ranking).toBeNull();
  });

  it('a score settled is forgotten, and a beaten stranger never becomes one', () => {
    const offer = slateFor({ ...base, ranking: 9 })[1];
    const met = (...outcomes: ('win' | 'loss' | 'draw')[]) => headToHead(outcomes.map((outcome) => ({
      fighterBId: offer.opponent.id, winnerId: outcome === 'win' ? 'me' : outcome === 'loss' ? offer.opponent.id : null,
    })), offer.opponent.id);
    expect(met('loss', 'draw', 'win')).toEqual({ meetings: 3, wins: 1, losses: 1, draws: 1 });
    expect(nextGrudge(null, offer, 'win', met('win'))).toBeNull();
    const first = nextGrudge(null, offer, 'loss', met('loss'))!;
    expect(first).toMatchObject({ meetings: 1, losses: 1 });
    expect(first.fighter.record.wins).toBe(offer.opponent.record.wins + 1);
    expect(nextGrudge(first, offer, 'win', met('loss', 'win'))).toMatchObject({ meetings: 2, wins: 1, losses: 1 });
    expect(nextGrudge(first, offer, 'loss', met('loss', 'win', 'loss'))).toBeNull();
    // Somebody else's grudge survives a night that was not about him.
    const other = { ...first, fighter: { ...first.fighter, id: 'somebody-else' } };
    expect(nextGrudge(other, offer, 'win', met('win'))).toBe(other);
  });
});

describe('traits (DESIGN.md §4.2)', () => {
  const attributes = { ...base.player!.attributes };

  it('unlock at the threshold, one per attribute, and only once', () => {
    expect(new Set(traits.map((trait) => trait.attribute)).size).toBe(8);
    for (const trait of traits) {
      const at = (value: number) => newlyUnlocked({ ...attributes, [trait.attribute]: value }, []);
      expect(at(balance.traitUnlockThreshold)).toContain(trait.id);
      expect(at(balance.traitUnlockThreshold - 1)).not.toContain(trait.id);
      expect(newlyUnlocked({ ...attributes, [trait.attribute]: 99 }, [trait.id])).not.toContain(trait.id);
    }
  });

  it('a camp that crosses the line unlocks one, and the report says so', () => {
    const close = { ...base, player: { ...base.player!, attributes: { ...attributes, cardio: balance.traitUnlockThreshold - 0.1 } } };
    const { career, report } = resolveWeek(close, ['roadwork', 'roadwork']);
    expect(report.traits).toEqual(['cardioMachine']);
    expect(career.traitsUnlocked).toEqual(['cardioMachine']);
  });

  it('at most two are equipped, never a locked one, never mid-fight', () => {
    const all = { ...base, traitsUnlocked: traits.map((trait) => trait.id) };
    const two = traits.slice(0, 4).reduce((career, trait) => toggleTrait(career, trait.id), all);
    expect(two.player!.traits).toEqual([traits[0].id, traits[1].id]);
    expect(toggleTrait(two, traits[0].id).player!.traits).toEqual([traits[1].id]);
    expect(toggleTrait(base, traits[0].id)).toBe(base);
    const fighting = { ...all, activeBout: { ...onFightWeek(base).booking } } as unknown as CareerState;
    expect(toggleTrait(fighting, traits[0].id)).toBe(fighting);
  });

  it.each(traits.map((trait) => trait.id))('%s helps its owner in an even fight, by a little', (id) => {
    const fighter = (key: string, equipped: string[]): Fighter => ({
      ...base.player!, id: key, traits: equipped, weakness: null, signature: null,
      attributes: { power: 62, technique: 62, speed: 62, wrestling: 62, groundControl: 62, chin: 66, cardio: 60, fightIQ: 60 },
    });
    expect(traitEffects({ traits: [id] })).not.toEqual(traitEffects({ traits: [] }));
    let wins = 0;
    const n = 1500;
    for (let seed = 0; seed < n; seed++) {
      if (simulateFight(fighter('a', [id]), fighter('b', []), {}, mulberry32(seed)).winnerId === 'a') wins++;
      if (simulateFight(fighter('a', []), fighter('b', [id]), {}, mulberry32(seed + n)).winnerId === 'b') wins++;
    }
    const rate = wins / (2 * n);
    expect(rate, `${id} ${(rate * 100).toFixed(1)}%`).toBeGreaterThan(0.495);
    expect(rate, `${id} ${(rate * 100).toFixed(1)}%`).toBeLessThanOrEqual(0.62);
  });
});

describe('four divisions (M13)', () => {
  it('the engine never reads the division, so the lab gates hold in all four', () => {
    const opponent = slateFor(base)[0].opponent;
    const night = (id: string) => simulateFight(
      { ...base.player!, weightClass: id }, { ...opponent, weightClass: id }, {}, mulberry32(7),
    );
    for (const { id } of DIVISIONS) expect(night(id)).toEqual(night(DIVISIONS[0].id));
  });

  it('the build decides where a career starts, and every division gets somebody', () => {
    expect(new Set([0, 1, 2, 3, 4].map(divisionForBuild)).size).toBe(DIVISIONS.length);
    for (let build = 1; build < 5; build++) {
      const kg = (b: number) => DIVISIONS.find(({ id }) => id === divisionForBuild(b))!.kg;
      expect(kg(build)).toBeGreaterThanOrEqual(kg(build - 1));
    }
  });

  it('down is a harder cut; up is a bigger opponent', () => {
    const mid: CareerState = { ...base, homeDivision: 'lightweight', player: { ...base.player!, weightClass: 'lightweight' } };
    const moves = divisionMoves(mid);
    expect(moves.map((move) => move.direction)).toEqual(['down', 'up']);
    expect(cutThreshold(moveDivision(mid, 'featherweight'))).toBeGreaterThan(cutThreshold(mid));
    const opponent = slateFor(mid)[0].opponent;
    expect(outsized(opponent, 1).attributes.power).toBeGreaterThan(opponent.attributes.power);
    expect(outsized(opponent, -1)).toBe(opponent);
  });

  it('a move starts a new climb, keeps the belt left behind, and waits for the booked fight', () => {
    const champion = { ...base, ranking: 1, belts: held() };
    const [move] = divisionMoves(champion);
    const moved = moveDivision(champion, move.to);
    expect(moved.player!.weightClass).toBe(move.to);
    expect(moved.ranking).toBe(balance.division.championSeed);
    expect(isChampion(moved)).toBe(false);
    expect(moved.belts[division].held).toBe(true);
    expect(isChampion(moveDivision(moved, division as typeof move.to))).toBe(true);
    const booked = acceptOffer(base, slateFor(base)[0]);
    expect(divisionMoves(booked)).toEqual([]);
    expect(moveDivision(booked, move.to)).toBe(booked);
  });

  it('two belts at once are possible', () => {
    for (let i = 0; i < 40; i++) {
      let { career } = playCareer(prospect(`DOUBLE${i}`, { length: 'long' }), { policy: { perform: () => 1 }, fights: 18 });
      if (!isChampion(career)) continue;
      const [move] = divisionMoves(career);
      if (!move) continue;
      ({ career } = playCareer(moveDivision(career, move.to), { policy: { perform: () => 1 } }));
      if (Object.values(career.belts).filter((belt) => belt.held).length >= 2) return;
    }
    throw new Error('nobody held two belts in 40 long careers');
  });
});

describe('sponsors pay for what they asked (M13)', () => {
  const famous = { ...base, hype: 100 };
  const ctx = { outcome: 'win', method: 'KO', tier: 'main', streak: 3 } as const;

  it('offers only what the hype can carry, and at most two deals at once', () => {
    for (const offer of sponsorOffers({ ...base, hype: 0 })) expect(offer.minHype).toBe(0);
    let career: CareerState = famous;
    for (let i = 0; i < 4; i++) {
      const [next] = sponsorOffers(career);
      if (next) career = signDeal(career, next.id);
    }
    expect(career.deals).toHaveLength(MAX_DEALS);
    expect(career.purse).toBeGreaterThan(famous.purse);
    expect(signDeal({ ...base, hype: 0 }, 'banco').deals).toEqual([]);
  });

  it.each(sponsors.map((sponsor) => [sponsor.id, sponsor.condition] as const))('%s pays its condition (%s) and nothing else', (id, condition) => {
    const deal = [{ id, fightsLeft: 2 }];
    const paid = (patch: object) => settleDeals(deal, { ...ctx, ...patch }).payouts[0].amount;
    expect(paid({})).toBe(sponsorById(id)!.bonus);
    const loss = paid({ outcome: 'loss', method: 'UD', tier: 'main' });
    expect(loss).toBe(condition === 'show' || condition === 'main' ? sponsorById(id)!.bonus : 0);
    if (condition === 'finish') expect(paid({ method: 'UD' })).toBe(0);
    if (condition === 'streak') expect(paid({ streak: 1 })).toBe(0);
    if (condition === 'main') expect(paid({ tier: 'prelim' })).toBe(0);
  });

  it('runs out after the fights it was signed for', () => {
    const once = settleDeals([{ id: 'acai', fightsLeft: 2 }], ctx);
    expect(once.deals).toEqual([{ id: 'acai', fightsLeft: 1 }]);
    const twice = settleDeals(once.deals, ctx);
    expect(twice.deals).toEqual([]);
    expect(twice.payouts[0].ended).toBe(true);
  });

  it('some of them dress the fighter', () => {
    const painted = sponsors.find((sponsor) => sponsor.colours !== undefined)!;
    let career = { ...famous };
    for (let i = 0; i < 400 && !career.deals.some((deal) => deal.id === painted.id); i++) {
      career = signDeal({ ...base, hype: 5, seed: `PAINT${i}` }, painted.id);
    }
    expect(career.player!.gear!.shorts).toBe(painted.colours);
  });

  it('a streak is counted backwards from the last fight', () => {
    const fight = (winnerId: string | null) => ({ winnerId }) as FightSummary;
    expect(winStreak([fight('x'), fight('me'), fight('me')], 'me')).toBe(2);
    expect(winStreak([fight('me'), fight('x')], 'me')).toBe(0);
    expect(winStreak([], 'me')).toBe(0);
  });
});

describe('money buys a better team (M13: each spending option changes outcomes)', () => {
  const rich = { ...base, purse: 1_000_000 };

  it.each(STAFF_ROLES)('%s has two levels, costs more the second time, and needs the cash', (role) => {
    const first = staffCost(rich.staff, role)!;
    const once = hireStaff(rich, role);
    const second = staffCost(once.staff, role)!;
    expect(second).toBeGreaterThan(first);
    const twice = hireStaff(once, role);
    expect(staffCost(twice.staff, role)).toBeNull();
    expect(hireStaff(twice, role)).toBe(twice);
    expect(hireStaff({ ...base, purse: first - 1 }, role).staff[role]).toBe(0);
  });

  it('a better coach reads the round right more often', () => {
    const before = cornerCoach(rich)!;
    const after = cornerCoach(hireStaff(rich, 'coach'))!;
    expect(after.acuity).toBeGreaterThan(before.acuity);
    expect(adviceAccuracy(after.acuity, 50)).toBeGreaterThan(adviceAccuracy(before.acuity, 50));
  });

  it('a full team wins more fights over a career than none', () => {
    const rate = (staff: CareerState['staff']) => {
      const fights = Array.from({ length: 50 }, (_, i) => playCareer({ ...prospect(`STAFF${i}`), staff }).fights).flat();
      return fights.filter(({ report }) => report.outcome === 'win').length / fights.length;
    };
    expect(rate({ coach: 2, physio: 2, nutrition: 2, partners: 2 })).toBeGreaterThan(rate({ coach: 0, physio: 0, nutrition: 0, partners: 0 }));
  });
});
