// FightStage.tsx — M14/M15: the two of them, for as long as the fight lasts.
// What the fight has done shows on their faces, and what just happened shows in
// how the picture moves. Every motion is decoration over the same facts the feed
// and the bars already carry, so reduced motion removes it and loses nothing.

import type { Fighter } from '../../engine/types';
import type { Impact } from '../../fight/impact';
import { gearOf } from '../../career/persona';
import { t } from '../../i18n';
import type { Damage, Expression } from '../portrait/draw';
import { Portrait } from '../portrait/Portrait';
import type { WearLayers } from '../portrait/wear';
import { Bar } from './Bar';
import styles from './FightStage.module.css';

export interface StageSide {
  fighter: Fighter;
  health: number;
  stamina: number;
  healthTone: 'default' | 'warn';
  expression: Expression;
  damage: Damage;
  wear?: WearLayers;
}

interface FightStageProps {
  a: StageSide;
  b: StageSide;
  clock: string;
  impact: Impact | null;
  /** Which beat this is. Two in a row can hit the same way, so its parity is
   *  what restarts the animation. */
  beat: number;
  /** A word over the picture: a knockdown, a takedown, a new round. */
  call: string | null;
  /** A decision is open below: give it the room. */
  small?: boolean;
}

/** Kicks that move the whole picture rather than one man in it. */
const SHAKES = new Set<Impact['kind']>(['knockdown', 'finish', 'takedown', 'heavy']);

function Side({ side, corner, struck, kind, parity, small }: {
  side: StageSide; corner: 'red' | 'blue'; struck: boolean; kind: Impact['kind'] | null; parity: number; small: boolean;
}) {
  const { fighter } = side;
  return (
    <div class={`corner-${corner} ${styles.side}`} data-corner={corner}>
      <div class={styles.picture} data-hit={struck && kind ? `${kind}-${parity}` : undefined}>
        <Portrait
          face={fighter.face} crop={small ? 'head' : 'bust'} size={small ? '92px' : '100%'} corner={corner}
          turn={corner === 'red' ? 1 : -1} gear={gearOf(fighter)}
          expression={side.expression} damage={side.damage} wear={side.wear}
        />
      </div>
      <p class={styles.name}>{fighter.name}</p>
      <Bar label={t('fight.health')} value={side.health} tone={side.healthTone} />
      <Bar label={t('fight.stamina')} value={side.stamina} />
    </div>
  );
}

export function FightStage({ a, b, clock, impact, beat, call, small = false }: FightStageProps) {
  const parity = beat % 2;
  const shake = impact && SHAKES.has(impact.kind) ? `${impact.kind}-${parity}` : undefined;
  return (
    <section class={small ? styles.small : undefined} aria-label={t('fight.title')} data-stage>
      <p class={styles.clock}>{clock}</p>
      <div class={styles.sides} data-shake={shake}>
        <Side side={a} corner="red" struck={impact?.side === 'a'} kind={impact?.kind ?? null} parity={parity} small={small} />
        <Side side={b} corner="blue" struck={impact?.side === 'b'} kind={impact?.kind ?? null} parity={parity} small={small} />
        {call && <p key={beat} class={styles.call} aria-hidden="true">{call}</p>}
      </div>
    </section>
  );
}
