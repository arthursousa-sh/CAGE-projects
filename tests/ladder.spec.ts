// The ladder (Loop 8.6), as the place a career is fought in since M10: the
// people on it are the people the slate offers, and since M13 every division
// has its own.

import { describe, expect, it } from 'vitest';
import { championOf, CHAMPION_SLOT, contenderAt, LADDER_DEPTH, rungsFor, rungStrength, winsToTitle } from '../src/career/ladder';
import { lengthOf } from '../src/career/length';
import { slateFor } from '../src/career/offers';
import { nextRanking } from '../src/career/progression';
import { balance } from '../src/content';
import { KNOWN_ROUTES, LADDER_ROUTE, resolveRoute, TITLE_ROUTE } from '../src/routes';
import { initialCareerState, type CareerState } from '../src/state/store';
import { prospect } from './support/autoplay';

const base = prospect('ladder-seed');
const careerAt = (ranking: number | null, patch: Partial<CareerState> = {}): CareerState => ({ ...base, ranking, ...patch });
const overall = (attributes: object) => Object.values(attributes).reduce((sum: number, value) => sum + Number(value), 0);

describe('the ladder is as deep as the game says it is', () => {
  it('has exactly one rung per ranked position, best first', () => {
    expect(rungsFor(careerAt(7)).map((rung) => rung.ranking)).toEqual(
      Array.from({ length: LADDER_DEPTH }, (_, i) => i + 1),
    );
    expect(LADDER_DEPTH).toBe(balance.unrankedEntryRanking);
  });

  it('marks exactly one rung as the player, and only when he is ranked', () => {
    const ranked = rungsFor(careerAt(4)).filter((rung) => rung.isPlayer);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ ranking: 4, fighter: base.player });
    expect(rungsFor(careerAt(null)).some((rung) => rung.isPlayer)).toBe(false);
    expect(rungsFor(initialCareerState)).toEqual([]);
  });
});

describe('the contenders are people, not a fresh roll', () => {
  it('everybody else keeps his order whatever the player does', () => {
    const others = (career: CareerState) => rungsFor(career).filter((rung) => !rung.isPlayer).map((rung) => rung.fighter.id);
    const all = others(careerAt(null));
    // The player takes a rung; the rest close ranks in the same order.
    expect(others(careerAt(9))).toEqual(all.slice(0, LADDER_DEPTH - 1));
    expect(others(careerAt(3))).toEqual(all.slice(0, LADDER_DEPTH - 1));
    expect(new Set(rungsFor(careerAt(null)).map((rung) => rung.fighter.name)).size).toBe(LADDER_DEPTH);
  });

  it('the man on the rung is the man on the offer', () => {
    for (const ranking of [15, 9, 4]) {
      const rungs = rungsFor(careerAt(ranking));
      for (const offer of slateFor(careerAt(ranking))) {
        if (offer.kind !== 'regular' || offer.ranking === null) continue;
        expect(rungs.find((rung) => rung.ranking === offer.ranking)!.fighter.id).toBe(offer.opponent.id);
      }
    }
  });

  it('a beaten contender is replaced by somebody new', () => {
    const before = contenderAt(base, 'lightweight', 5).fighter;
    const after = contenderAt({ ...base, beaten: [before.id] }, 'lightweight', 5).fighter;
    expect(after.id).not.toBe(before.id);
    expect(contenderAt({ ...base, beaten: [before.id] }, 'lightweight', 6).fighter.id)
      .toBe(contenderAt(base, 'lightweight', 6).fighter.id);
  });

  it('gets harder on the way up, and hardest at the belt', () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      const climb = Array.from({ length: LADDER_DEPTH }, (_, i) => rungStrength(LADDER_DEPTH - i, length));
      for (let i = 1; i < climb.length; i++) expect(climb[i]).toBeGreaterThanOrEqual(climb[i - 1]);
      expect(rungStrength(CHAMPION_SLOT, length)).toBeGreaterThan(climb[climb.length - 1]);
      expect(rungStrength(null, length)).toBeLessThan(climb[0]);
    }
    const mean = (slot: number) => {
      let sum = 0;
      for (let i = 0; i < 40; i++) sum += overall(contenderAt({ ...base, seed: `S${i}` }, 'lightweight', slot).fighter.attributes);
      return sum / 40;
    };
    expect(mean(1)).toBeGreaterThan(mean(LADDER_DEPTH));
  });
});

describe('every division has its own ladder and its own belt (M13)', () => {
  it('shares nobody with the next one', () => {
    const ids = (weightClass: string) => rungsFor({ ...base, player: { ...base.player!, weightClass } }).map((r) => r.fighter.id);
    const both = [...ids('lightweight'), ...ids('welterweight')];
    expect(new Set(both).size).toBe(both.length);
  });

  it('the champion is the holder, whoever that is', () => {
    const division = base.player!.weightClass;
    const held = { [division]: { held: true, reigns: 1, defences: 0, champion: null } };
    expect(championOf(base)!.id).toBe(contenderAt(base, division, CHAMPION_SLOT).fighter.id);
    expect(championOf({ ...base, belts: held })).toBe(base.player);
    expect(rungsFor({ ...base, ranking: 1, belts: held }).some((rung) => rung.isPlayer)).toBe(false);
    // Losing it puts the man who won it there.
    const usurper = contenderAt(base, division, 2).fighter;
    const lost = { [division]: { held: false, reigns: 1, defences: 0, champion: usurper } };
    expect(championOf({ ...base, belts: lost })!.id).toBe(usurper.id);
    // And off the rung he climbed from: nobody is the champion and ranked too.
    for (const ranking of [1, 4, null]) {
      const ids = rungsFor({ ...base, ranking, belts: lost }).map((rung) => rung.fighter.id);
      expect(ids).not.toContain(usurper.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('a man met in the cage has that night on his record', () => {
    const division = base.player!.weightClass;
    const before = contenderAt(base, division, 4).fighter;
    const night = (winnerId: string | null) => ({ fighterAId: base.player!.id, fighterBId: before.id, winnerId }) as CareerState['fightHistory'][number];
    const after = contenderAt({ ...base, fightHistory: [night(before.id), night(null)] }, division, 4).fighter;
    expect(after.record).toMatchObject({ wins: before.record.wins + 1, losses: before.record.losses, draws: before.record.draws + 1 });
    expect(contenderAt({ ...base, fightHistory: [night(before.id)] }, division, 5).fighter)
      .toEqual(contenderAt(base, division, 5).fighter);
  });
});

describe('how far the title is', () => {
  it('counts at the rate a win actually moves you, for each career length', () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      for (const from of [15, 10, 4, 1]) {
        let ranking = from;
        let wins = 0;
        while (ranking > 1) {
          const even = Math.max(1, ranking - lengthOf(length).step);
          ranking = nextRanking({ ranking, length }, { kind: 'regular', ranking: even }, 'win', balance)!;
          wins++;
        }
        expect(winsToTitle(from, length)).toBe(wins);
      }
    }
    expect(winsToTitle(null, 'standard')).toBeNull();
  });

  it('a short career has room for the climb and the fight at the top of it', () => {
    const { fights } = lengthOf('short');
    const climb = 1 + winsToTitle(LADDER_DEPTH, 'short')! + 1;
    expect(climb).toBeLessThan(fights);
  });
});

describe('the ladder is reachable', () => {
  it('with a career, retired or not, and never without one', () => {
    expect(KNOWN_ROUTES).toContain(LADDER_ROUTE);
    expect(resolveRoute(careerAt(5), LADDER_ROUTE)).toBe(LADDER_ROUTE);
    expect(resolveRoute({ ...careerAt(2), retired: true }, LADDER_ROUTE)).toBe(LADDER_ROUTE);
    expect(resolveRoute(initialCareerState, LADDER_ROUTE)).toBe(TITLE_ROUTE);
  });
});
