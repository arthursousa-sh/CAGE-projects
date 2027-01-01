// offers.ts — §16.3 row 9, rebuilt at M10 and M12.
//
// A slate is a pure function of the career: seed, slate number, ranking, belts.
// An offer carries everything the bout will need (the opponent included), so
// accepting one freezes it — hype and ranking may drift during the camp and the
// fight that was signed does not change.

import { archetypes, balance, namePools } from '../content';
import { tierFor, type Fighter, type FightStakes, type FightTier, type Injury } from '../engine';
import type { CareerState } from '../state/store';
import { faceFromSeed, serializeFaceCode } from '../ui/portrait/faceCode';
import { beltOf, divisionSteps, isChampion, outsized } from './divisions';
import { generateGym, type Gym } from './gym';
import { CHAMPION_SLOT, contenderAt, LADDER_DEPTH, rungsFor, rungStrength, slotAtRanking, withStrength } from './ladder';
import { fightLimit, fightsOnRecord, lengthOf } from './length';
import { sponsorPurseMultiplier } from './life';
import { generateOpponent, offerQuality } from './matchmaking';
import { headToHead, meetingKind, type HeadToHead } from './rivals';
import { careerRng } from './seed';

/** The stride of the opponent streams, and the most cards a slate can show. */
export const SLATE_SIZE = 6;
const TITLE_SLOT = 3;
const REMATCH_SLOT = 4;

export function opponentStreamIndex(slate: number, slot: number): number {
  return SLATE_SIZE * slate + slot;
}

export type OfferKind = FightStakes;

export interface Offer {
  slot: number;
  kind: OfferKind;
  opponent: Fighter;
  gym: Gym;
  purse: number;
  hypeReward: number;
  ranking: number | null;
  tier: FightTier;
  weeksOut: number;
}

export function isShortNotice(offer: Pick<Offer, 'weeksOut'>): boolean {
  return offer.weeksOut <= balance.offers.shortNoticeWeeks;
}

/** An opponent off the ladder: nobody the rankings have heard of. */
export function unrankedOpponent(careerSeed: string, slate: number, slot: number, weightClass: string): { fighter: Fighter; gym: Gym } {
  const index = opponentStreamIndex(slate, slot);
  const fighter = generateOpponent(
    archetypes, namePools, careerRng(careerSeed, 'opponent', index),
    { weightClass, idPrefix: 'opp', ranking: null },
    (faceRng) => serializeFaceCode(faceFromSeed(faceRng)),
  );
  return {
    fighter: withStrength(fighter, rungStrength(null, 'standard')),
    gym: generateGym(careerRng(`${careerSeed}:gym`, 'opponent', index), balance, 'oppgym'),
  };
}

/** The rankings on offer: one safe, one even, one bold. Null is unranked. */
export function slateRankings(ranking: number | null, step: number): (number | null)[] {
  if (ranking === null) return [null, null, LADDER_DEPTH];
  const safe = ranking + 2 > LADDER_DEPTH ? null : ranking + 2;
  if (ranking === 1) return [3, 2];
  const even = Math.max(1, ranking - step);
  const bold = Math.max(1, ranking - 2 * step);
  return even === bold ? [safe, even] : [safe, even, bold];
}

function weeksFor(career: CareerState, slot: number): number {
  const { weeks } = balance.offers;
  return weeks[Math.floor(careerRng(career.seed, 'offer', opponentStreamIndex(career.slate, slot)).next() * weeks.length)];
}

function priced(career: CareerState, base: Omit<Offer, 'purse' | 'hypeReward'>): Offer {
  const quality = offerQuality(
    base.kind === 'title' || base.kind === 'defence' ? 1 : base.ranking,
    career.hype, balance, sponsorPurseMultiplier(career.lifeBars),
  );
  const o = balance.offers;
  const short = isShortNotice(base);
  const stake =
    base.kind === 'title' ? o.titlePurse
      : base.kind === 'defence' ? o.defencePurse
        : base.kind === 'regular' ? 1 : o.rematchPurse;
  const hype =
    base.kind === 'title' || base.kind === 'defence' ? o.titleHype : base.kind === 'regular' ? 0 : o.rematchHype;
  return {
    ...base,
    purse: Math.round((quality.purse * stake * (short ? o.shortNoticePurse : 1)) / 100) * 100,
    hypeReward: quality.hypeReward + hype + (short ? o.shortNoticeHype : 0),
  };
}

/** Somebody the player has fought before: he has been training too, and the
 *  second and third fights are main events with a full camp. */
function again(
  met: HeadToHead,
  base: Pick<Offer, 'slot' | 'opponent' | 'gym' | 'ranking'>,
): Omit<Offer, 'purse' | 'hypeReward'> {
  return {
    ...base,
    kind: meetingKind(met),
    opponent: withStrength(base.opponent, balance.offers.rematchGrowth),
    tier: 'main',
    weeksOut: balance.offers.rematchWeeks,
  };
}

export function slateFor(career: CareerState): Offer[] {
  const player = career.player;
  if (player === null) return [];
  const division = player.weightClass;
  const champion = isChampion(career);
  const own = champion ? null : career.ranking;
  const steps = divisionSteps(career);
  const offers: Offer[] = [];

  if (champion) {
    // A challenger who earned the shot fights like a champion, and everybody has
    // a little more of this one's tape every time he defends.
    const earned = rungStrength(CHAMPION_SLOT, career.length) - rungStrength(1, career.length);
    const studied = Math.round(earned + (beltOf(career, division)?.defences ?? 0) * balance.strength.perDefence);
    for (const ranking of [3, 2, 1]) {
      const { fighter: contender, gym } = contenderAt(career, division, ranking);
      const fighter = withStrength(contender, studied);
      offers.push(priced(career, {
        slot: offers.length, kind: 'defence', opponent: outsized(fighter, steps), gym, ranking, tier: 'title',
        weeksOut: Math.max(balance.offers.defenceWeeksMin, weeksFor(career, offers.length)),
      }));
    }
  } else {
    for (const ranking of slateRankings(own, lengthOf(career.length).step)) {
      const slot = offers.length;
      const { fighter, gym } = ranking === null
        ? unrankedOpponent(career.seed, career.slate, slot, division)
        : contenderAt(career, division, slotAtRanking(ranking, own));
      const met = headToHead(career.fightHistory, fighter.id);
      offers.push(priced(career, met.meetings === 0
        ? {
          slot, kind: 'regular', opponent: outsized(fighter, steps), gym, ranking,
          tier: tierFor(ranking, career.hype), weeksOut: weeksFor(career, slot),
        }
        : again(met, { slot, opponent: outsized(fighter, steps), gym, ranking })));
    }
    if (own === 1) {
      const { fighter, gym } = contenderAt(career, division, CHAMPION_SLOT);
      // A man who took the belt off the player is stored as he was that night.
      const usurper = beltOf(career, division)?.champion?.id === fighter.id;
      offers.push(priced(career, {
        slot: TITLE_SLOT, kind: 'title', opponent: usurper ? fighter : outsized(fighter, steps),
        gym, ranking: null, tier: 'title',
        weeksOut: balance.offers.titleWeeks,
      }));
    }
  }

  const grudge = career.grudge;
  // A grudge with the man who holds the belt is settled as a title fight, from #1.
  const beltHolder = champion ? null : contenderAt(career, division, CHAMPION_SLOT).fighter.id;
  if (grudge && !champion && grudge.fighter.id !== beltHolder
    && !offers.some((offer) => offer.opponent.id === grudge.fighter.id)) {
    const rung = rungsFor(career).find(({ fighter }) => fighter.id === grudge.fighter.id);
    offers.push(priced(career, again(grudge, {
      slot: REMATCH_SLOT, opponent: grudge.fighter, gym: grudge.gym, ranking: rung?.ranking ?? null,
    })));
  }
  return offers;
}

/** §16.3 row 9: a slate that cannot be booked says why. */
export type BookingBlock =
  | { reason: 'fight-cap'; fights: number }
  | { reason: 'injury'; injury: Injury };

function worstInjury(player: Fighter): Injury | null {
  return player.condition.injuries.reduce<Injury | null>(
    (worst, next) => (worst === null || next.weeksRemaining > worst.weeksRemaining ? next : worst),
    null,
  );
}

/** The whole slate is closed: the career is over, or no date is far enough out
 *  for the injury to heal. */
export function bookingBlock(career: Pick<CareerState, 'player' | 'length'>): BookingBlock | null {
  const player = career.player;
  if (player === null) return null;
  const fights = fightsOnRecord(player);
  if (fights >= fightLimit(career)) return { reason: 'fight-cap', fights };
  const injury = worstInjury(player);
  return injury && injury.weeksRemaining > Math.max(...balance.offers.weeks) ? { reason: 'injury', injury } : null;
}

/** One offer is closed: the injury outlasts its camp. */
export function offerInjury(career: Pick<CareerState, 'player'>, offer: Pick<Offer, 'weeksOut'>): Injury | null {
  const injury = career.player ? worstInjury(career.player) : null;
  return injury && injury.weeksRemaining > offer.weeksOut ? injury : null;
}

/** M10: a signed fight. The weeks count down in camp; prep builds on film. */
export interface Booking {
  offer: Offer;
  weeksLeft: number;
  prep: number;
}

export function acceptOffer(career: CareerState, offer: Offer): CareerState {
  if (career.booking !== null || bookingBlock(career) !== null || offerInjury(career, offer) !== null) return career;
  return { ...career, booking: { offer, weeksLeft: offer.weeksOut, prep: 0 }, weightCutProgress: 0 };
}

export function isFightWeek(career: Pick<CareerState, 'booking'>): boolean {
  return career.booking !== null && career.booking.weeksLeft === 0;
}

export const ODDS = ['ahead', 'slightAhead', 'even', 'slightBehind', 'behind'] as const;
export type Odds = (typeof ODDS)[number];

/** What one number says about a fighter: the plain average of the eight. */
export function overall(fighter: Pick<Fighter, 'attributes'>): number {
  const values = Object.values(fighter.attributes);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * M16: how the fight looks on paper, for somebody who has not learned to read
 * the rest of the card yet. It knows nothing the card does not show: condition,
 * weight, preparation and hands are still the player's to add.
 */
export function oddsFor(player: Pick<Fighter, 'attributes'>, opponent: Pick<Fighter, 'attributes'>): Odds {
  const edge = overall(player) - overall(opponent);
  const { clear, slight } = balance.odds;
  if (edge >= clear) return 'ahead';
  if (edge >= slight) return 'slightAhead';
  if (edge > -slight) return 'even';
  return edge > -clear ? 'slightBehind' : 'behind';
}
