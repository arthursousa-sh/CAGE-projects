// weekEvent.ts — Loop 8.4 (§16.3 row 8), reshaped at M10 and M13: which life
// event this week asks about, if any, and what its cards say.
//
// Not every week asks. A week that does, asks once: `eventWeek` records the
// answer, so leaving and coming back cannot draw a second event. Story chains
// (M13) share the same weekly slot as the deck.

import { balance } from '../content';
import { formatDecimal, formatMoney, formatNumber, t, type MessageKey } from '../i18n';
import { attributeLabel } from '../i18n/content';
import type { EventChain, LifeEvent, LifeEventEffects, LifeEventOption } from '../state/schema';
import type { CareerState } from '../state/store';
import { castFor, withCast } from './cast';
import { isDailySeed } from './daily';
import { drawLifeEvent } from './events';
import { careerRng } from './seed';

export interface WeekEvent {
  event: LifeEvent;
  /** The chain this event belongs to, or null for a deck card. */
  chain: string | null;
}

/** Cheap enough for the router: no deck needed to know whether to ask. */
export function weekHasEvent(career: Pick<CareerState, 'seed' | 'week' | 'eventWeek' | 'retired' | 'player'>): boolean {
  if (career.player === null || career.retired) return false;
  if (career.week === 0 || career.eventWeek >= career.week) return false;
  return careerRng(career.seed, 'event', career.week).next() < balance.events.chance;
}

/** The next chapter that is ready to be told, in a seeded order. */
function readyChain(career: CareerState, chains: readonly EventChain[], roll: number): { chain: EventChain; step: number } | null {
  const ready = chains.flatMap((chain) => {
    const at = career.chains[chain.id];
    const step = at?.step ?? 0;
    if (step >= chain.events.length) return [];
    if (at && career.week - at.week < balance.events.chainGapWeeks) return [];
    return [{ chain, step }];
  });
  // A story under way comes before a new one starts.
  const started = ready.filter((entry) => entry.step > 0);
  const pool = started.length > 0 ? started : ready;
  return pool.length === 0 ? null : pool[Math.floor(roll * pool.length)];
}

export function drawWeekEvent(
  career: CareerState,
  pool: readonly LifeEvent[],
  chains: readonly EventChain[],
  /** §8.5: the daily's fixed deck, so a date asks everyone the same things. */
  deckOrder?: readonly string[],
): WeekEvent | null {
  if (!weekHasEvent(career) || pool.length === 0) return null;
  const rng = careerRng(career.seed, 'event', career.week);
  rng.next(); // spent by weekHasEvent
  const wantsChain = rng.next() < balance.events.chainChance;
  const next = readyChain(career, chains, rng.next());
  const cast = castFor(career);
  if (wantsChain && next) return { event: withCast(next.chain.events[next.step], cast), chain: next.chain.id };
  if (isDailySeed(career.seed) && deckOrder && deckOrder.length > 0) {
    const id = deckOrder[career.week % deckOrder.length];
    const event = pool.find((candidate) => candidate.id === id);
    return event ? { event: withCast(event, cast), chain: null } : null;
  }
  return { event: withCast(drawLifeEvent(pool, career.seenEventIds, rng).event, cast), chain: null };
}

const CHANNEL_LABELS: Record<string, MessageKey> = {
  trainingPartners: 'life.bar.trainingPartners',
  partner: 'life.bar.partner',
  sponsors: 'life.bar.sponsors',
  hype: 'life.bar.hype',
  health: 'life.bar.health',
  prep: 'life.bar.prep',
};

const MINUS = '\u2212';

function chipTerm(label: string, delta: number, format = formatNumber): string {
  return `${label} ${delta > 0 ? '+' : MINUS}${format(Math.abs(delta))}`;
}

/** What an option costs and gives, in the order the hub lists the same things. */
export function consequenceChip(effects: LifeEventEffects): string {
  const terms: string[] = [];
  const bars = effects.lifeBars;
  const label = (channel: string) => t(CHANNEL_LABELS[channel]);
  if (bars?.trainingPartners) terms.push(chipTerm(label('trainingPartners'), bars.trainingPartners));
  if (bars?.partner) terms.push(chipTerm(label('partner'), bars.partner));
  if (bars?.sponsors) terms.push(chipTerm(label('sponsors'), bars.sponsors));
  if (effects.hype) terms.push(chipTerm(label('hype'), effects.hype));
  if (effects.health) terms.push(chipTerm(label('health'), effects.health));
  for (const [id, delta] of Object.entries(effects.attributes ?? {})) {
    if (delta) terms.push(chipTerm(attributeLabel(id), delta, Number.isInteger(delta) ? formatNumber : formatDecimal));
  }
  if (effects.prep) terms.push(chipTerm(label('prep'), effects.prep));
  if (effects.purse) {
    terms.push(`${t('life.bar.purse')} ${effects.purse > 0 ? '+' : MINUS}${formatMoney(Math.abs(effects.purse))}`);
  }
  return terms.length > 0 ? terms.join(' \u00b7 ') : t('life.noChange');
}

export function optionChip(option: LifeEventOption): string {
  return consequenceChip(option.effects);
}
