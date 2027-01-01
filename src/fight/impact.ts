// impact.ts — M14: what a beat should feel like. A beat can cover a dozen
// events; the screen can only kick once, so this picks the biggest thing that
// happened in it. Pure: the stage draws it and the speaker plays it, and both
// ask here.

import type { FightEvent } from '../engine/types';

export type ImpactKind =
  | 'finish' | 'knockdown' | 'takedown' | 'stuffed' | 'choke' | 'won' | 'lost' | 'heavy' | 'hit' | 'cut' | 'bell';

export interface Impact {
  kind: ImpactKind;
  /** The side it happened to; null when it happened to the room. */
  side: 'a' | 'b' | null;
}

/** Damage one side takes inside a beat before it reads as a heavy exchange. The
 *  same line narration/beats.ts draws, so the prose and the kick agree. */
export const HEAVY_BEAT = 10;

const ORDER: readonly ImpactKind[] = [
  'finish', 'knockdown', 'choke', 'takedown', 'won', 'lost', 'cut', 'heavy', 'bell', 'stuffed', 'hit',
];

function read(event: FightEvent, aId: string): Impact | null {
  const against = (id: string): 'a' | 'b' => (id === aId ? 'b' : 'a');
  const on = (id: string): 'a' | 'b' => (id === aId ? 'a' : 'b');
  switch (event.t) {
    case 'finish': return { kind: 'finish', side: against(event.who) };
    case 'knockdown': return { kind: 'knockdown', side: on(event.who) };
    case 'submissionAttempt': return { kind: 'choke', side: against(event.by) };
    case 'takedown': return event.success ? { kind: 'takedown', side: against(event.by) } : { kind: 'stuffed', side: on(event.by) };
    case 'prompt': return event.outcome === 'success' ? { kind: 'won', side: 'b' } : { kind: 'lost', side: 'a' };
    case 'cut': return { kind: 'cut', side: on(event.who) };
    case 'roundEnd': return { kind: 'bell', side: null };
    default: return null;
  }
}

/** The loudest thing in `events[from..to)`. */
export function impactOf(events: readonly FightEvent[], from: number, to: number, aId: string): Impact | null {
  let best: Impact | null = null;
  const taken = { a: 0, b: 0 };
  const offer = (next: Impact | null) => {
    if (next && (best === null || ORDER.indexOf(next.kind) < ORDER.indexOf(best.kind))) best = next;
  };
  for (let i = from; i < to && i < events.length; i++) {
    const event = events[i];
    if (event.t === 'strike') {
      if (event.landed) taken[event.by === aId ? 'b' : 'a'] += event.damage;
    } else {
      offer(read(event, aId));
    }
  }
  const worst = Math.max(taken.a, taken.b);
  if (worst > 0) offer({ kind: worst >= HEAVY_BEAT ? 'heavy' : 'hit', side: taken.a > taken.b ? 'a' : 'b' });
  return best;
}
