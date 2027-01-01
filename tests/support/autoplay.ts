// A career played by a policy, through the same functions the screens call:
// take an offer, train, answer the week, weigh in, fight, read the aftermath.
// Specs use it to reach states a fixture could only pretend to, and the balance
// bench uses it to measure whole careers.

import { balance } from '../../src/content';
import { eventChains, lifeEvents } from '../../src/content/lifeDeck';
import { amateurMoments } from '../../src/content';
import { buildAftermath, newActiveBout, runBooked, type ActiveBout } from '../../src/career/bout';
import { resolveLifeEventChoice } from '../../src/career/events';
import { cutThreshold } from '../../src/career/divisions';
import type { CareerLength } from '../../src/career/length';
import type { SessionId } from '../../src/career/camp';
import { nextStep, startBout } from '../../src/career/next';
import { acceptOffer, offerInjury, slateFor, type Offer } from '../../src/career/offers';
import { rollRandomOrigin } from '../../src/career/origin';
import { autoPersona, openCareer, styleFromOrigin, type Persona } from '../../src/career/persona';
import { careerRng, originRng } from '../../src/career/seed';
import { toggleTrait } from '../../src/career/traits';
import { resolveWeek } from '../../src/career/week';
import { drawWeekEvent } from '../../src/career/weekEvent';
import { withLedger } from '../../src/career/ledger';
import { mulberry32, seedFromString, type RNG } from '../../src/engine';
import type { FightResult } from '../../src/engine/types';
import type { AftermathReport, CareerState } from '../../src/state/store';
import { faceFromSeed, serializeFaceCode } from '../../src/ui/portrait/faceCode';
import type { PromptEvent } from './prompts';

/** A career straight out of the creator, with a generated identity. */
export function prospect(
  seed: string,
  options: { length?: CareerLength; persona?: Partial<Persona> } = {},
): CareerState {
  const rng = originRng(seed);
  const origin = rollRandomOrigin(amateurMoments, rng);
  const face = serializeFaceCode(faceFromSeed(rng));
  const style = options.persona?.style ?? styleFromOrigin(origin);
  return openCareer({
    seed, origin, face,
    persona: { ...autoPersona(seed, style), ...options.persona },
    length: options.length ?? 'standard',
  });
}

export interface Policy {
  /** The gesture result for every prompt; null leaves them all automatic. */
  perform: (rng: RNG) => number | null;
  /** Which offer to sign; null trains a week without a fight. */
  choose: (career: CareerState, offers: readonly Offer[]) => Offer | null;
  train: (career: CareerState) => SessionId[];
  /** Which option of a life event to take. */
  answer: (rng: RNG, options: number) => number;
  sparring: number;
}

const byRank = (a: Offer, b: Offer) => (a.ranking ?? 99) - (b.ranking ?? 99);

/** A sensible first-time player: the fight in the middle, a balanced camp. */
export const SENSIBLE: Policy = {
  perform: () => null,
  choose: (career, offers) => {
    const open = offers.filter((offer) => offerInjury(career, offer) === null);
    const belt = open.find((offer) => offer.kind === 'title');
    if (belt) return belt;
    const regular = open.filter((offer) => offer.kind !== 'rematch' && offer.kind !== 'trilogy').sort(byRank);
    return regular[Math.floor((regular.length - 1) / 2)] ?? open[0] ?? null;
  },
  train: (career) => {
    const player = career.player!;
    const plan: SessionId[] = [];
    if (career.booking && career.weightCutProgress < cutThreshold(career)) plan.push('weight');
    if (career.booking && career.booking.prep < 70) plan.push('film');
    if (player.condition.health < 75) plan.push('recovery', 'recovery');
    if (Math.min(career.lifeBars.partner, career.lifeBars.trainingPartners) < 60) plan.push('life');
    const own: SessionId = player.archetype === 'striker' ? 'striking'
      : player.archetype === 'wrestler' ? 'wrestling'
        : player.archetype === 'grappler' ? 'jiujitsu' : 'strength';
    plan.push(own, 'roadwork', own, 'strength');
    return plan.slice(0, balance.camp.slots);
  },
  answer: (rng, options) => Math.floor(rng.next() * options),
  sparring: 0,
};

export interface FightLog {
  offer: Offer;
  result: FightResult;
  report: AftermathReport;
  prep: number;
}

/** Fight the booked bout, answering prompts the way the policy performs. */
export function fightBooked(career: CareerState, policy: Policy, rng: RNG): { career: CareerState; log: FightLog } {
  const started = career.activeBout ? career : startBout(career);
  const booking = started.booking;
  if (booking === null || started.activeBout === null) throw new Error('fightBooked: no fight this week');
  let bout: ActiveBout = started.activeBout;
  let run = runBooked({ ...started, activeBout: bout })!;
  for (;;) {
    const next = run.result.events.find((event): event is PromptEvent =>
      event.t === 'prompt' && bout.prompts[event.index] === undefined && !bout.autoPrompts.includes(event.index));
    if (!next) break;
    const performance = policy.perform(rng);
    bout = performance === null
      ? { ...bout, autoPrompts: [...bout.autoPrompts, next.index] }
      : { ...bout, prompts: { ...bout.prompts, [next.index]: { action: next.action, performance } } };
    if (performance !== null) run = runBooked({ ...started, activeBout: bout })!;
  }
  const filed = withLedger(run.result, { opponent: booking.offer.opponent, headline: 'Foi para o registro.' });
  const { career: after, report } = buildAftermath({
    career: started, player: started.player!, opponent: booking.offer.opponent,
    result: filed, offer: booking.offer, index: bout.index,
  }, balance);
  return { career: after, log: { offer: booking.offer, result: filed, report, prep: booking.prep } };
}

/** One step of a career: exactly what the hub would have sent the player to. */
export function step(career: CareerState, policy: Policy, rng: RNG): { career: CareerState; log?: FightLog } {
  switch (nextStep(career)) {
    case 'event': {
      const drawn = drawWeekEvent(career, lifeEvents, eventChains);
      if (!drawn) throw new Error('step: an event was due and none was drawn');
      const option = drawn.event.options[policy.answer(rng, drawn.event.options.length)];
      return { career: resolveLifeEventChoice(career, option, { eventId: drawn.event.id, chain: drawn.chain }) };
    }
    case 'offers': {
      const offer = policy.choose(career, slateFor(career));
      if (offer) return { career: acceptOffer(career, offer) };
      return { career: resolveWeek(career, policy.train(career), policy.sparring).career };
    }
    case 'camp':
    case 'heal':
      return { career: resolveWeek(career, policy.train(career), policy.sparring).career };
    case 'fight':
    case 'resume':
      return fightBooked(career, policy, rng);
    case 'card':
      return { career };
  }
}

export function playCareer(
  start: CareerState,
  options: { policy?: Partial<Policy>; fights?: number; steps?: number } = {},
): { career: CareerState; fights: FightLog[]; weeks: number } {
  const policy: Policy = { ...SENSIBLE, ...options.policy };
  const rng = mulberry32(seedFromString(`${start.seed}:policy`));
  const fights: FightLog[] = [];
  let career = start;
  for (let i = 0; i < (options.steps ?? 4000); i++) {
    if (nextStep(career) === 'card' || fights.length >= (options.fights ?? Infinity)) break;
    const next = step(career, policy, rng);
    career = next.career;
    if (next.log) {
      fights.push(next.log);
      // A player equips what he earns.
      for (const id of career.traitsUnlocked) {
        if (!career.player!.traits.includes(id)) career = toggleTrait(career, id);
      }
    }
  }
  return { career, fights, weeks: career.week };
}

/** A career with a fight signed and its camp already over. */
export function onFightWeek(career: CareerState, slot = 1): CareerState {
  const offer = slateFor(career)[slot];
  const booked = acceptOffer({ ...career, eventWeek: career.week }, offer);
  return { ...booked, booking: { ...booked.booking!, weeksLeft: 0 } };
}

export function inBout(career: CareerState, slot = 1): CareerState {
  const ready = onFightWeek(career, slot);
  return { ...ready, activeBout: newActiveBout(ready.fightHistory.length, slot, ready.booking!.offer.tier) };
}

export const streamFor = (seed: string, index: number): RNG => careerRng(seed, 'opponent', index);
