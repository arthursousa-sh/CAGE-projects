// condition.ts — M15: what the fight has done to a man, as something a face can
// show. A pure reading of the events revealed so far, so a reload shows the same
// face, and a beat never shows damage that has not happened yet.

import type { Damage, Expression } from './draw';

export interface SideReading {
  health: number;
  stamina: number;
  cut: number;
  /** Knocked down this round. */
  rocked: boolean;
}

export function damageFor({ health, stamina, cut }: SideReading): Damage {
  return {
    swelling: health > 78 ? 0 : health > 55 ? 1 : health > 32 ? 2 : 3,
    cut: Math.max(0, Math.min(3, cut)) as Damage['cut'],
    nose: health <= 48,
    sweat: stamina > 70 ? 0 : stamina > 40 ? 1 : 2,
  };
}

/** How the fight ended for this man, once it has. */
export type Ending = 'won' | 'lost' | 'stopped' | 'tapped' | 'drew';

export function expressionFor(own: SideReading, other: SideReading, ending: Ending | null): Expression {
  if (ending === 'won') return 'victorious';
  if (ending === 'stopped') return 'knockedOut';
  if (ending === 'tapped' || ending === 'lost') return 'hurt';
  if (ending === 'drew') return 'gassed';
  if (own.rocked) return 'dazed';
  if (own.health <= 40) return 'hurt';
  if (own.stamina <= 32) return 'gassed';
  if (own.health - other.health >= 22) return 'confident';
  return 'focused';
}
