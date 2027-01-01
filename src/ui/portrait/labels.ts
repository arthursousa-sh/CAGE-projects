// labels.ts — what each variant of each face slot is called, for the editor.
// The drawing itself lives in draw.ts; this is only the words.

import type { MessageKey } from '../../i18n';
import type { FaceCode } from './faceCode';

export const FEATURE_LABELS = {
  skin: ['chargen.feature.skin.0', 'chargen.feature.skin.1', 'chargen.feature.skin.2', 'chargen.feature.skin.3', 'chargen.feature.skin.4', 'chargen.feature.skin.5'],
  hairColor: ['chargen.feature.hairColor.0', 'chargen.feature.hairColor.1', 'chargen.feature.hairColor.2', 'chargen.feature.hairColor.3', 'chargen.feature.hairColor.4', 'chargen.feature.hairColor.5'],
  build: ['chargen.feature.build.0', 'chargen.feature.build.1', 'chargen.feature.build.2', 'chargen.feature.build.3', 'chargen.feature.build.4'],
  marks: ['chargen.feature.marks.0', 'chargen.feature.marks.1', 'chargen.feature.marks.2', 'chargen.feature.marks.3', 'chargen.feature.marks.4', 'chargen.feature.marks.5', 'chargen.feature.marks.6', 'chargen.feature.marks.7', 'chargen.feature.marks.8', 'chargen.feature.marks.9', 'chargen.feature.marks.10', 'chargen.feature.marks.11'],
  head: ['chargen.feature.head.0', 'chargen.feature.head.1', 'chargen.feature.head.2', 'chargen.feature.head.3', 'chargen.feature.head.4'],
  hair: ['chargen.feature.hair.0', 'chargen.feature.hair.1', 'chargen.feature.hair.2', 'chargen.feature.hair.3', 'chargen.feature.hair.4', 'chargen.feature.hair.5', 'chargen.feature.hair.6', 'chargen.feature.hair.7', 'chargen.feature.hair.8', 'chargen.feature.hair.9'],
  brow: ['chargen.feature.brow.0', 'chargen.feature.brow.1', 'chargen.feature.brow.2', 'chargen.feature.brow.3', 'chargen.feature.brow.4'],
  eyes: ['chargen.feature.eyes.0', 'chargen.feature.eyes.1', 'chargen.feature.eyes.2', 'chargen.feature.eyes.3', 'chargen.feature.eyes.4', 'chargen.feature.eyes.5'],
  nose: ['chargen.feature.nose.0', 'chargen.feature.nose.1', 'chargen.feature.nose.2', 'chargen.feature.nose.3', 'chargen.feature.nose.4'],
  mouth: ['chargen.feature.mouth.0', 'chargen.feature.mouth.1', 'chargen.feature.mouth.2', 'chargen.feature.mouth.3', 'chargen.feature.mouth.4'],
  facialHair: ['chargen.feature.facialHair.0', 'chargen.feature.facialHair.1', 'chargen.feature.facialHair.2', 'chargen.feature.facialHair.3', 'chargen.feature.facialHair.4', 'chargen.feature.facialHair.5', 'chargen.feature.facialHair.6', 'chargen.feature.facialHair.7'],
  gear: ['chargen.feature.gear.0', 'chargen.feature.gear.1', 'chargen.feature.gear.2', 'chargen.feature.gear.3', 'chargen.feature.gear.4', 'chargen.feature.gear.5', 'chargen.feature.gear.6', 'chargen.feature.gear.7'],
} as const satisfies Record<keyof FaceCode, readonly MessageKey[]>;
