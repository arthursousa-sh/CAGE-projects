// hud.ts — everything fight night shows that is worked out from the event log.
//
// Pure, and always over a revealed prefix of the log: the HUD, the corner and
// the portraits never keep running totals of their own, so none of them can
// drift from the play-by-play beside them (DESIGN.md §2).

import { balance } from '../content';
import type { FightEvent } from '../engine/types';
import type { CornerSituation } from '../narration/corner';

/** §16.6's reveal rate. The feed types at it and the beat clock is built on it. */
export const MS_PER_CHARACTER = 26;

/**
 * §16.6's beat clock: `beatInterval = min(2600ms, 700ms + 26ms x line.length)`.
 *
 * "When a beat would arrive faster than its line can be read, it cannot." The
 * 700ms floor is the pause between lines, the 26ms/character term is reading
 * time, and the cap pre-empts a very long line, which then snaps to complete as
 * it becomes history (CommentaryFeed).
 */
export const BEAT_INTERVAL_CAP_MS = 2600;
export const BEAT_INTERVAL_FLOOR_MS = 700;

export function beatIntervalFor(text: string | undefined): number {
  return Math.min(BEAT_INTERVAL_CAP_MS, BEAT_INTERVAL_FLOOR_MS + MS_PER_CHARACTER * (text?.length ?? 0));
}

export interface HudState {
  healthA: number;
  healthB: number;
  staminaA: number;
  staminaB: number;
  /** Hurt in the round currently on screen, cleared at the round break. */
  rockedA: boolean;
  rockedB: boolean;
  roundsScored: number;
}

export function deriveHudState(events: FightEvent[], revealCount: number, aId: string, bId: string): HudState {
  const state: HudState = {
    healthA: 100, healthB: 100, staminaA: 100, staminaB: 100, rockedA: false, rockedB: false, roundsScored: 0,
  };
  for (let i = 0; i < revealCount; i++) {
    const event = events[i];
    if (event.t === 'strike') {
      if (event.by === aId) state.healthB = Math.max(0, state.healthB - event.damage);
      else if (event.by === bId) state.healthA = Math.max(0, state.healthA - event.damage);
    } else if (event.t === 'knockdown') {
      if (event.who === aId) state.rockedA = true;
      else if (event.who === bId) state.rockedB = true;
    } else if (event.t === 'roundEnd') {
      state.staminaA = event.staminaA;
      state.staminaB = event.staminaB;
      state.roundsScored += 1;
      // Loop 7.2: the break is the recovery. The health bar keeps the lasting
      // cost; "hurt" is only ever about right now.
      state.rockedA = false;
      state.rockedB = false;
    } else if (event.t === 'finish' && event.method !== 'SUB') {
      // One clean shot can end it with the bar near full. He is out all the
      // same, and a bar that says 96 over an unconscious man reads as a bug.
      if (event.who === aId) state.healthB = 0;
      else if (event.who === bId) state.healthA = 0;
    }
  }
  return state;
}

/** Amber at the same level the engine crosses to emit `knockdown`. */
export function healthTone(health: number): 'default' | 'warn' {
  return health <= balance.knockdownHealthThreshold ? 'warn' : 'default';
}

/**
 * What the corner is talking into, from the player's side (fighter A). The
 * fields match the `corner` beat's facts, so a corner line's predicate means the
 * same thing live as it does when the bout is narrated. `hurt` and
 * `opponentHurt` read the round that just ended: the one the coach saw.
 */
export function deriveCornerSituation(
  events: FightEvent[],
  revealCount: number,
  aId: string,
  bId: string,
  nextRound: number,
  rounds: number,
): CornerSituation {
  let scoreA = 0;
  let scoreB = 0;
  let staminaA = 100;
  let current = { a: 0, b: 0 };
  let previous = { a: 0, b: 0 };
  for (let i = 0; i < revealCount && i < events.length; i++) {
    const event = events[i];
    if (event.t === 'knockdown') {
      if (event.who === aId) current.a++;
      else if (event.who === bId) current.b++;
    } else if (event.t === 'roundEnd') {
      scoreA = event.scoreA;
      scoreB = event.scoreB;
      staminaA = event.staminaA;
      previous = current;
      current = { a: 0, b: 0 };
    }
  }
  const leader: 'a' | 'b' | 'even' = scoreA > scoreB ? 'a' : scoreB > scoreA ? 'b' : 'even';
  return {
    round: nextRound,
    leader,
    ahead: leader === 'a',
    behind: leader === 'b',
    decisive: Math.abs(scoreA - scoreB) >= 2,
    tired: staminaA <= 40,
    hurt: previous.a > 0,
    opponentHurt: previous.b > 0,
    last: nextRound >= rounds,
  };
}
