// M10 — the camp week (spec §6): five session slots, each card moving exactly
// what it prints, targeted gains that never round away, and a booked fight that
// counts down.

import { describe, expect, it } from 'vitest';
import {
  diminish, legalWeek, sessionEffect, sessionLimit, SESSIONS, sparringInjuryChance, sparringMultiplier,
  TRAINING_SESSIONS, trainingQuality, type SessionId,
} from '../src/career/camp';
import { hireStaff, STAFF_ROLES } from '../src/career/staff';
import { sparringDrill } from '../src/career/sparring';
import { resolveWeek } from '../src/career/week';
import { balance } from '../src/content';
import type { Attributes } from '../src/engine/types';
import type { CareerState } from '../src/state/store';
import { onFightWeek, prospect } from './support/autoplay';

const fresh = prospect('CAMPSEED01');
const booked: CareerState = (() => {
  const ready = onFightWeek(fresh);
  return { ...ready, booking: { ...ready.booking!, weeksLeft: 4 } };
})();
const withHealth = (career: CareerState, health: number, injuries = career.player!.condition.injuries): CareerState => ({
  ...career, player: { ...career.player!, condition: { health, injuries } },
});
const withAttributes = (career: CareerState, patch: Partial<Attributes>): CareerState => ({
  ...career, player: { ...career.player!, attributes: { ...career.player!.attributes, ...patch } },
});
const attrs = (career: CareerState) => career.player!.attributes;

describe('every card moves exactly what it prints', () => {
  it.each(SESSIONS.filter((id) => id !== 'sparring'))('%s', (id) => {
    const before = withHealth(booked, 50);
    const effect = sessionEffect(before, id);
    const { career: after, report } = resolveWeek(before, [id]);
    for (const key of Object.keys(attrs(before)) as (keyof Attributes)[]) {
      expect(attrs(after)[key] - attrs(before)[key], key).toBeCloseTo(effect.attributes[key] ?? 0, 9);
    }
    expect(after.player!.condition.health).toBeCloseTo(50 + balance.camp.restPerWeek + effect.health, 9);
    expect(after.weightCutProgress - before.weightCutProgress).toBeCloseTo(effect.cut, 9);
    expect(after.booking!.prep - before.booking!.prep).toBeCloseTo(effect.prep, 9);
    // The report says the same thing the store did.
    expect(report.attributes).toEqual(effect.attributes);
    expect(report.prep).toBeCloseTo(effect.prep, 9);
  });

  it('raises one or two attributes per training card, and chin slowest', () => {
    const gainOf = (id: SessionId) => sessionEffect(booked, id).attributes;
    for (const id of TRAINING_SESSIONS) {
      const moved = Object.values(gainOf(id));
      expect(moved.length, id).toBeGreaterThanOrEqual(1);
      expect(moved.length, id).toBeLessThanOrEqual(2);
      for (const gain of moved) expect(gain, id).toBeGreaterThan(0);
    }
    const all = TRAINING_SESSIONS.flatMap((id) => Object.entries(gainOf(id)));
    const chin = all.find(([key]) => key === 'chin')![1];
    expect(chin).toBe(Math.min(...all.map(([, gain]) => gain)));
    // Nothing is out of a camp's reach any more.
    expect(new Set(all.map(([key]) => key)).size).toBe(8);
  });

  it('a single session is never lost to rounding, even at the slowest pace', () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      const career = { ...booked, length };
      const { career: after } = resolveWeek(career, ['strength']);
      expect(attrs(after).chin).toBeGreaterThan(attrs(career).chin);
    }
  });

  it('pays less above the soft cap, and nothing at 100', () => {
    expect(diminish(balance.camp.softCap)).toBe(1);
    expect(diminish(90)).toBeGreaterThan(0);
    expect(diminish(90)).toBeLessThan(1);
    expect(diminish(100)).toBe(0);
    const low = sessionEffect(withAttributes(booked, { power: 60 }), 'strength').attributes.power!;
    const high = sessionEffect(withAttributes(booked, { power: 92 }), 'strength').attributes.power!;
    expect(high).toBeLessThan(low);
  });

  it('a shorter career grows faster per session', () => {
    const gain = (length: CareerState['length']) => sessionEffect({ ...booked, length }, 'roadwork').attributes.cardio!;
    expect(gain('short')).toBeGreaterThan(gain('standard'));
    expect(gain('standard')).toBeGreaterThan(gain('long'));
  });
});

describe('a week has five slots and honest limits', () => {
  it('ignores anything past the fifth card', () => {
    const plan = Array.from({ length: 9 }, () => 'roadwork' as const);
    expect(legalWeek(booked, plan)).toHaveLength(balance.camp.slots);
  });

  it('allows one hard sparring a week, and none while hurt or resting from it', () => {
    expect(legalWeek(booked, ['sparring', 'sparring', 'film'])).toEqual(['sparring', 'film']);
    expect(sessionLimit({ ...booked, sparringRest: 2 }, 'sparring')).toBe(0);
    const hurt = withHealth(booked, 80, [{ id: 'x', bodyPart: 'hand', severity: 30, weeksRemaining: 2 }]);
    expect(legalWeek(hurt, ['sparring', 'film'])).toEqual(['film']);
  });

  it('an empty week still passes', () => {
    const { career: after } = resolveWeek(booked, []);
    expect(after.week).toBe(booked.week + 1);
    expect(after.booking!.weeksLeft).toBe(3);
  });
});

describe('time passes whether or not it is used', () => {
  it('counts a booked fight down and keeps its slate', () => {
    let career = booked;
    for (let left = 3; left >= 0; left--) {
      career = resolveWeek(career, ['roadwork']).career;
      expect(career.booking!.weeksLeft).toBe(left);
      expect(career.slate).toBe(booked.slate);
    }
    expect(resolveWeek(career, []).career.booking!.weeksLeft).toBe(0);
  });

  it('with nobody booked, the slate turns over and hype cools faster', () => {
    const idle = { ...fresh, hype: 50 };
    const { career: after } = resolveWeek(idle, ['roadwork']);
    expect(after.slate).toBe(idle.slate + 1);
    expect(idle.hype - after.hype).toBe(balance.weeklyDecay.hype + balance.offers.declineHype);
    const kept = resolveWeek({ ...booked, hype: 50 }, ['roadwork']).career;
    expect(50 - kept.hype).toBe(balance.weeklyDecay.hype);
  });

  it('heals an injury a week at a time and drops it when it runs out', () => {
    const injury = { id: 'a', bodyPart: 'rib', severity: 30, weeksRemaining: 2 };
    let career = withHealth(booked, 60, [injury]);
    career = resolveWeek(career, ['recovery']).career;
    expect(career.player!.condition.injuries).toEqual([{ ...injury, weeksRemaining: 1 }]);
    career = resolveWeek(career, ['striking']).career;
    expect(career.player!.condition.injuries).toEqual([]);
  });

  it('rest mends more than time does', () => {
    const tired = withHealth(booked, 40);
    const rested = resolveWeek(tired, ['recovery', 'recovery']).career.player!.condition.health;
    const trained = resolveWeek(tired, ['striking', 'striking']).career.player!.condition.health;
    expect(rested).toBeGreaterThan(trained);
    expect(trained).toBeGreaterThan(40);
  });

  it('never leaves the 0-100 range', () => {
    const extreme = withHealth(withAttributes({ ...booked, weightCutProgress: 95 }, { cardio: 100 }), 99);
    const { career: after } = resolveWeek(extreme, ['recovery', 'recovery', 'weight', 'weight', 'roadwork']);
    expect(after.player!.condition.health).toBe(100);
    expect(after.weightCutProgress).toBe(100);
    expect(attrs(after).cardio).toBe(100);
  });
});

describe('the room a fighter trains in', () => {
  it('empty of partners it still teaches something; full of them it teaches more', () => {
    const empty = { ...booked, lifeBars: { ...booked.lifeBars, trainingPartners: 0 } };
    expect(trainingQuality(empty)).toBeGreaterThan(0);
    expect(trainingQuality(booked)).toBeGreaterThan(trainingQuality(empty));
  });

  it.each(STAFF_ROLES.filter((role) => role !== 'coach'))('hiring %s changes what a week does', (role) => {
    const rich = { ...withHealth(booked, 50), purse: 1_000_000 };
    const hired = hireStaff(rich, role);
    expect(hired.staff[role]).toBe(1);
    expect(hired.purse).toBeLessThan(rich.purse);
    const plan: SessionId[] = ['weight', 'recovery', 'striking'];
    expect(resolveWeek(hired, plan).report).not.toEqual(resolveWeek(rich, plan).report);
  });
});

describe('hard sparring: the week, played', () => {
  it('scales the week it is part of, both ways', () => {
    expect(sparringMultiplier(1)).toBeGreaterThan(sparringMultiplier(0));
    expect(sparringMultiplier(0)).toBeGreaterThan(sparringMultiplier(-1));
    const gain = (performance: number, plan: SessionId[]) =>
      resolveWeek(booked, plan, performance).report.attributes.cardio!;
    expect(gain(1, ['sparring', 'roadwork'])).toBeGreaterThan(gain(0, ['sparring', 'roadwork']));
    expect(gain(1, ['roadwork'])).toBe(gain(0, ['roadwork']));
  });

  it('deals three to five gestures, the same ones for the same week', () => {
    const drill = sparringDrill(booked, []);
    expect(drill.length).toBeGreaterThanOrEqual(3);
    expect(drill.length).toBeLessThanOrEqual(5);
    expect(sparringDrill(booked, [])).toEqual(drill);
    expect(sparringDrill({ ...booked, week: booked.week + 1 }, [])).not.toEqual(drill);
    for (const step of drill) expect(step.spec.gesture).toBe(step.action.gesture);
  });

  it('hurts at the rate it says, more when the fighter is worn', () => {
    const rate = (health: number) => {
      let hurt = 0;
      for (let week = 0; week < 1500; week++) {
        if (resolveWeek({ ...withHealth(booked, health), week }, ['sparring']).report.injury) hurt++;
      }
      return hurt / 1500;
    };
    const well = rate(100);
    const worn = rate(40);
    expect(Math.abs(well - sparringInjuryChance({ condition: { health: 100, injuries: [] } }))).toBeLessThan(0.02);
    expect(Math.abs(worn - sparringInjuryChance({ condition: { health: 40, injuries: [] } }))).toBeLessThan(0.03);
    expect(worn).toBeGreaterThan(well);
    expect(worn).toBeLessThan(0.2);
  });

  it('an injury sends the gloves away for a while', () => {
    for (let week = 0; week < 400; week++) {
      const { career, report } = resolveWeek({ ...withHealth(booked, 30), week }, ['sparring']);
      if (!report.injury) continue;
      expect(career.sparringRest).toBe(balance.camp.sparringRestWeeks);
      expect(sessionLimit(career, 'sparring')).toBe(0);
      return;
    }
    throw new Error('no injury in 400 weeks');
  });
});
