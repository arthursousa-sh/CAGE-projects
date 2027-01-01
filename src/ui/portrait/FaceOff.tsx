// FaceOff.tsx — M15: two men, one camera. Used when a fight is signed, on fight
// week and at the walkout: the moment before, which is most of what a fight is.

import type { Fighter } from '../../engine/types';
import { gearOf } from '../../career/persona';
import { t } from '../../i18n';
import { Portrait } from './Portrait';
import type { Expression } from './draw';
import { NO_WEAR, type WearLayers } from './wear';
import styles from './FaceOff.module.css';

interface FaceOffProps {
  a: Fighter;
  b: Fighter;
  /** Career wear on the player; opponents arrive without a history. */
  wear?: WearLayers;
  expression?: Expression;
}

export function FaceOff({ a, b, wear = NO_WEAR, expression = 'focused' }: FaceOffProps) {
  return (
    <div class={styles.root} data-faceoff>
      <div class={styles.side}>
        <Portrait face={a.face} crop="bust" size="100%" corner="red" turn={1} expression={expression} wear={wear} gear={gearOf(a)} />
        <span class={styles.name}>{a.name}</span>
      </div>
      <div class={styles.side}>
        <Portrait face={b.face} crop="bust" size="100%" corner="blue" turn={-1} expression={expression} gear={gearOf(b)} />
        <span class={styles.name}>{b.name}</span>
      </div>
      <span class={styles.versus} aria-hidden="true"><span>{t('fight.vs')}</span></span>
    </div>
  );
}
