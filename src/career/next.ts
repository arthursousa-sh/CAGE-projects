// next.ts — M16's onboarding rule: at any point of a career there is exactly
// one thing to do next, and every screen that offers a way forward offers this
// one. The hub, the title screen and the aftermath all ask the same function,
// so they can never send the player to different places.

import type { CareerState } from '../state/store';
import { newActiveBout } from './bout';
import { bookingBlock, isFightWeek } from './offers';
import { weekHasEvent } from './weekEvent';

export type NextStep =
  | 'resume' // a fight was left in the middle
  | 'card' // the career is over
  | 'event' // somebody is waiting for an answer
  | 'fight' // the camp is done: weigh in and walk out
  | 'camp' // a fight is booked, and there are weeks left to use
  | 'heal' // nobody books an injured fighter: train around it
  | 'offers'; // nothing booked

export function nextStep(career: CareerState): NextStep {
  if (career.activeBout !== null) return 'resume';
  if (career.retired) return 'card';
  if (weekHasEvent(career)) return 'event';
  if (isFightWeek(career)) return 'fight';
  if (career.booking !== null) return 'camp';
  return bookingBlock(career)?.reason === 'injury' ? 'heal' : 'offers';
}

/** Walk out. Only on fight week, and only once. */
export function startBout(career: CareerState): CareerState {
  if (!isFightWeek(career) || career.booking === null || career.activeBout !== null) return career;
  const { slot, tier } = career.booking.offer;
  return { ...career, activeBout: newActiveBout(career.fightHistory.length, slot, tier) };
}
