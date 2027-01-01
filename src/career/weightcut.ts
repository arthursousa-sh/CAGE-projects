// weightcut.ts — Loop 3.3, reshaped at M10: weight sessions fill a progress
// bar during camp, and fight week reads it once. How much is enough depends on
// how far the fighter is from the division he was built for (M13).

import type { CutQuality } from '../engine/types';
import { t } from '../i18n';
import type { CareerState } from '../state/store';
import { cutThreshold } from './divisions';

export const initialCutProgress = 0;

/** The quality this fighter would weigh in with today. */
export function cutQualityOf(
  career: Pick<CareerState, 'weightCutProgress' | 'homeDivision' | 'player'>,
): CutQuality {
  return career.weightCutProgress >= cutThreshold(career) ? 'clean' : 'botched';
}

export function cutLabel(quality: CutQuality): string {
  return t(quality === 'clean' ? 'content.cut.clean' : 'content.cut.botched');
}
