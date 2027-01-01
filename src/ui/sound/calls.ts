// calls.ts — M14: the one word thrown over the picture when a beat earns it, and
// the sound that goes with the beat. Most beats get neither word nor silence:
// a shout on every line would stop meaning anything.

import { t, type MessageKey } from '../../i18n';
import type { Impact, ImpactKind } from '../../fight/impact';
import type { SoundName } from './synth';

const CALL: Partial<Record<ImpactKind, MessageKey>> = {
  knockdown: 'fight.call.knockdown', takedown: 'fight.call.takedown', choke: 'fight.call.choke', cut: 'fight.call.cut',
};

const SOUND: Record<ImpactKind, readonly SoundName[]> = {
  finish: ['heavy', 'roar'],
  knockdown: ['heavy', 'cheer'],
  takedown: ['fall'],
  stuffed: ['whoosh'],
  choke: ['heart', 'cheer'],
  won: ['heavy'],
  lost: ['hit'],
  heavy: ['heavy'],
  hit: ['hit'],
  cut: ['hit'],
  bell: ['bell'],
};

export function callFor(impact: Impact | null): string | null {
  const key = impact ? CALL[impact.kind] : undefined;
  return key ? t(key) : null;
}

export const soundsFor = (impact: Impact | null): readonly SoundName[] => (impact ? SOUND[impact.kind] : []);
