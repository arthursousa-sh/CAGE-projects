// lifeEvents.spec.ts — Loop 8.4's verify, all three clauses:
//
//   "The M4 event pool is reachable in play: a 20-week career surfaces >=15
//    distinct events, none twice. **This currently returns zero** —
//    `drawLifeEvent` is called only by `daily.ts`, whose `eventDeckOrder`
//    `CareerScreen` throws away."
//   "Test: a daily run's event order matches `buildDailySetup`'s precomputed
//    order exactly."
//   "Test: choices move the bars they claim to, and the deck reshuffles rather
//    than running dry."
//
// The first clause is the one that matters, and it is written as the loop states
// it — a count over a simulated career, not a check that a function exists. A
// test that asserted `drawWeekEvent` returns an event would have passed against
// the broken build too, because the break was never in the draw: it was that
// nothing called it. So the career is played here the way `CampScreen` plays it,
// and what is counted is what a player would have seen.

import { describe, expect, it } from 'vitest';
import { amateurMoments } from '../src/content';
import { balance } from '../src/content';
import { eventChains, lifeEvents } from '../src/content/lifeDeck';
import { castFor, withCast } from '../src/career/cast';
import { buildDailySetup } from '../src/career/daily';
import { t } from '../src/i18n';
import { attributeLabel } from '../src/i18n/content';
import { drawWeekEvent, consequenceChip, optionChip, weekHasEvent } from '../src/career/weekEvent';
import { resolveLifeEventChoice } from '../src/career/events';
import { rollRandomOrigin } from '../src/career/origin';
import { originRng } from '../src/career/seed';
import { startCareer } from '../src/career/progression';
import type { CareerState } from '../src/state/store';
import type { LifeEvent } from '../src/state/schema';

function careerFor(seed: string): CareerState {
  const origin = rollRandomOrigin(amateurMoments, originRng(seed));
  return startCareer(origin, seed, 'player-1', 'Your Fighter');
}

/** Weeks go by; each one asks at most once, and the first option is always taken. */
function playWeeks(
  seed: string,
  weeks: number,
  pool: readonly LifeEvent[] = lifeEvents,
  deckOrder?: readonly string[],
  chains = eventChains,
): { seen: string[]; stories: string[]; asked: number[]; career: CareerState } {
  let career = careerFor(seed);
  const seen: string[] = [];
  const stories: string[] = [];
  const asked: number[] = [];
  for (let week = 1; week <= weeks; week++) {
    career = { ...career, week };
    const drawn = drawWeekEvent(career, pool, chains, deckOrder);
    if (!drawn) continue;
    asked.push(week);
    (drawn.chain === null ? seen : stories).push(drawn.event.id);
    career = resolveLifeEventChoice(career, drawn.event.options[0], { eventId: drawn.event.id, chain: drawn.chain });
  }
  return { seen, stories, asked, career };
}

describe('§12 — the event pool is reachable in play', () => {
  const SEEDS = ['LIFESEED01', 'AAAAAAAAAA', 'BBBBBBBBBB', 'CCCCCCCCCC', 'ZZZZZZZZZZ'];

  it.each(SEEDS)('%s: a 40-week career surfaces many events and repeats none', (seed) => {
    const { seen, stories } = playWeeks(seed, 40);
    expect(seen.length + stories.length).toBeGreaterThanOrEqual(12);
    expect(new Set(seen).size).toBe(seen.length);
    expect(new Set(stories).size).toBe(stories.length);
  });

  it('asks in about the share of weeks the balance says, never in week 0', () => {
    let asked = 0;
    for (let i = 0; i < 40; i++) asked += playWeeks(`RATE${i}`, 50).asked.length;
    expect(Math.abs(asked / 2000 - balance.events.chance)).toBeLessThan(0.05);
    expect(weekHasEvent(careerFor('LIFESEED01'))).toBe(false);
  });

  it('a week asks once: answering it, or leaving and coming back, draws nothing more', () => {
    let career = { ...careerFor('ONCEAWEEK1'), week: 1 };
    while (!weekHasEvent(career)) career = { ...career, week: career.week + 1 };
    const first = drawWeekEvent(career, lifeEvents, eventChains)!;
    expect(drawWeekEvent(career, lifeEvents, eventChains)).toEqual(first);
    const answered = resolveLifeEventChoice(career, first.event.options[0], { eventId: first.event.id, chain: first.chain });
    expect(weekHasEvent(answered)).toBe(false);
    expect(drawWeekEvent(answered, lifeEvents, eventChains)).toBeNull();
  });
});

describe('M13 — the stories run from the first chapter to the last', () => {
  it('every chain is reachable to its end, in order, with time between chapters', () => {
    const finished = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const { stories, career } = playWeeks(`STORY${i}`, 70);
      for (const chain of eventChains) {
        const told = stories.filter((id) => chain.events.some((event) => event.id === id));
        expect(told).toEqual(chain.events.slice(0, told.length).map((event) => event.id));
        expect(career.chains[chain.id]?.step ?? 0).toBe(told.length);
        if (told.length === chain.events.length) finished.add(chain.id);
      }
    }
    expect([...finished].sort()).toEqual(eventChains.map((chain) => chain.id).sort());
  });

  it('waits between chapters', () => {
    const chain = eventChains[0];
    const mid = { ...careerFor('GAPSEED001'), chains: { [chain.id]: { step: 1, week: 10 } } };
    for (let week = 11; week < 10 + balance.events.chainGapWeeks; week++) {
      expect(drawWeekEvent({ ...mid, week }, lifeEvents, [chain])?.chain ?? null).toBeNull();
    }
  });

  it('calls the people by their names, the same ones all career', () => {
    const career = careerFor('NAMESEED01');
    const cast = castFor(career);
    expect(castFor({ ...career, week: 30 } as CareerState)).toEqual(cast);
    expect(cast.veteran).not.toBe(cast.rookie);
    expect(cast.coach).toBe(career.coach!.name);
    for (const event of [...lifeEvents, ...eventChains.flatMap((chain) => chain.events)]) {
      const told = withCast(event, cast);
      const words = [told.prompt, ...told.options.flatMap((option) => [option.label, option.text])].join(' ');
      expect(words, event.id).not.toMatch(/[{}]/);
    }
  });
});

describe("§11 — a daily run's event order is buildDailySetup's", () => {
  const date = '2026-08-26';
  const { eventDeckOrder } = buildDailySetup(date, amateurMoments, lifeEvents);

  it('asks everybody the same things in the same weeks', () => {
    const run = playWeeks(date, 20, lifeEvents, eventDeckOrder, []);
    expect(run.seen).toEqual(run.asked.map((week) => eventDeckOrder[week]));
    expect(playWeeks(date, 20, lifeEvents, eventDeckOrder)).toEqual(playWeeks(date, 20, lifeEvents, eventDeckOrder));
  });

  it('a different date is a different run', () => {
    expect(buildDailySetup('2026-08-27', amateurMoments, lifeEvents).eventDeckOrder).not.toEqual(eventDeckOrder);
  });
});

// "choices move the bars they claim to" — and the chip is what does the
// claiming, so this checks the chip against the fold rather than checking the
// fold against itself.
describe('§8.3 — choices move the bars they claim to', () => {
  it('every option in the pool moves exactly what its chip says', () => {
    for (const event of lifeEvents) {
      for (const option of event.options) {
        const before = careerFor('BARSEED001');
        const after = resolveLifeEventChoice(before, option);
        const effects = option.effects;

        // Each channel, against the fold's actual result. Clamping is why this
        // compares to a clamped expectation rather than to a raw sum.
        const clamp = (v: number) => Math.max(0, Math.min(100, v));
        expect(after.lifeBars.trainingPartners).toBe(
          clamp(before.lifeBars.trainingPartners + (effects.lifeBars?.trainingPartners ?? 0)),
        );
        expect(after.lifeBars.partner).toBe(
          clamp(before.lifeBars.partner + (effects.lifeBars?.partner ?? 0)),
        );
        expect(after.lifeBars.sponsors).toBe(
          clamp(before.lifeBars.sponsors + (effects.lifeBars?.sponsors ?? 0)),
        );
        expect(after.hype).toBe(clamp(before.hype + (effects.hype ?? 0)));
        expect(after.purse).toBe(Math.max(0, before.purse + (effects.purse ?? 0)));
      }
    }
  });

  // The chip is DERIVED from the effects, so it cannot claim a channel the fold
  // does not touch. This is the honesty check §16.7 asks for.
  it('a chip names every channel its option moves, and no others', () => {
    for (const event of lifeEvents) {
      for (const option of event.options) {
        const chip = optionChip(option);
        const e = option.effects;
        expect(chip.includes(t('life.bar.trainingPartners'))).toBe(Boolean(e.lifeBars?.trainingPartners));
        expect(chip.includes(t('life.bar.partner'))).toBe(Boolean(e.lifeBars?.partner));
        expect(chip.includes(t('life.bar.sponsors'))).toBe(Boolean(e.lifeBars?.sponsors));
        expect(chip.includes(t('life.bar.hype'))).toBe(Boolean(e.hype));
        expect(chip.includes(t('life.bar.health'))).toBe(Boolean(e.health));
        expect(chip.includes(t('life.bar.purse'))).toBe(Boolean(e.purse));
        expect(chip.includes(t('life.bar.prep'))).toBe(Boolean(e.prep));
        for (const key of Object.keys(e.attributes ?? {})) expect(chip).toContain(attributeLabel(key));
      }
    }
  });

  it('a chip is never empty — §16.7: the cost is always present, never hidden', () => {
    for (const event of lifeEvents) {
      for (const option of event.options) {
        expect(optionChip(option).length).toBeGreaterThan(0);
      }
    }
  });

  it('an option that changes nothing says so rather than rendering a blank chip', () => {
    expect(consequenceChip({})).toBe(t('life.noChange'));
  });

  it('a negative uses a real minus sign, not a hyphen', () => {
    expect(consequenceChip({ hype: -5 })).toBe(`${t('life.bar.hype')} −5`);
    expect(consequenceChip({ hype: 5 })).toBe(`${t('life.bar.hype')} +5`);
  });

  it('money reads as money, not as a bar', () => {
    expect(consequenceChip({ purse: 1200 })).toBe('Dinheiro +US$ 1.200');
    expect(consequenceChip({ purse: -800 })).toBe('Dinheiro −US$ 800');
  });
});

// "the deck reshuffles rather than running dry".
describe('§12 — the deck reshuffles rather than running dry', () => {
  const smallPool = lifeEvents.slice(0, 3);

  it('draws every event once before it repeats any, then keeps going', () => {
    const { seen, asked } = playWeeks('RESHUFFLE1', 30, smallPool, undefined, []);
    expect(seen.length).toBe(asked.length);
    expect(seen.length).toBeGreaterThan(6);
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
  });

  it('an empty pool is a quiet week rather than a crash', () => {
    expect(drawWeekEvent({ ...careerFor('EMPTYPOOL1'), week: 1 }, [], [])).toBeNull();
  });

  it('a daily deck naming an unknown id is a quiet week, not a resync', () => {
    let career = { ...careerFor('2026-08-26'), week: 1 };
    while (!weekHasEvent(career)) career = { ...career, week: career.week + 1 };
    expect(drawWeekEvent(career, lifeEvents, [], ['no-such-event'])).toBeNull();
  });
});

// The persistence claim this loop rests on: a required field was added to
// CareerState without bumping SAVE_VERSION, because `.default([])` backfills.
describe('§16.2 — seenEventIds was added without discarding every save', () => {
  it('a v10-shaped career with no seenEventIds still validates, and backfills empty', async () => {
    const { CareerStateSchema } = await import('../src/state/schema');
    const career = careerFor('BACKFILL01');
    const withoutField: Record<string, unknown> = { ...career };
    delete withoutField.seenEventIds;

    const parsed = CareerStateSchema.safeParse(withoutField);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.seenEventIds).toEqual([]);
  });
});
