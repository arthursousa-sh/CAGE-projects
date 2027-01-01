// Walkout.tsx — Loop 6.10's one choreographed set piece (DESIGN.md §15.7),
// restaged at M15 around the portraits: what the fight is for, the player's own
// entrance, the other man's, and the two of them across a diagonal.
//
// This component only decides WHICH beat is showing; every movement is CSS
// reacting to a data attribute. Any input skips it, and reduced motion never
// mounts it at all (§15.7: cut to the end state).

import { useEffect, useRef, useState } from 'preact/hooks';
import type { Fighter } from '../../engine/types';
import { gearOf } from '../../career/persona';
import { t, type MessageKey } from '../../i18n';
import { recordText } from '../../i18n/content';
import { Portrait } from '../portrait/Portrait';
import type { WearLayers } from '../portrait/wear';
import { play } from '../sound/play';
import { prefersReducedMotion } from '../prefs';
import { FlagChip } from './FlagChip';
import styles from './Walkout.module.css';

export { prefersReducedMotion } from '../prefs';

/** Cumulative ms from mount at which each beat begins. */
const TIMING = { red: 250, blue: 1500, versus: 2300, exit: 3300, done: 3500 } as const;

interface WalkoutProps {
  fighterA: Fighter;
  fighterB: Fighter;
  /** What the fight is for, and how long it is scheduled for. */
  billing: string;
  rounds: string;
  wear?: WearLayers;
  onDone: () => void;
}

function Entrant({ fighter, corner, wear }: { fighter: Fighter; corner: 'red' | 'blue'; wear?: WearLayers }) {
  const walkout = corner === 'red' ? fighter.walkout ?? 'calm' : 'calm';
  return (
    <div class={`corner-${corner} ${styles.entrant} ${styles[corner]}`} data-walk={walkout}>
      <div class={styles.figure}>
        <Portrait
          face={fighter.face} crop="bust" size="100%" stance={fighter.stance} gear={gearOf(fighter)} wear={wear}
          turn={corner === 'red' ? 1 : -1} expression={walkout === 'dance' ? 'confident' : 'focused'} corner={corner}
        />
      </div>
      <div class={styles.plate}>
        <p class={styles.name}>{fighter.name}</p>
        {fighter.nickname && <p class={styles.nickname}>“{fighter.nickname}”</p>}
        <p class={styles.meta}><FlagChip nationality={fighter.nationality} /> {recordText(fighter.record)}</p>
        {corner === 'red' && <p class={styles.how}>{t(`fight.walkout.${walkout}` as MessageKey)}</p>}
      </div>
    </div>
  );
}

export function Walkout({ fighterA, fighterB, billing, rounds, wear, onDone }: WalkoutProps) {
  const [beat, setBeat] = useState<'dark' | 'red' | 'blue' | 'versus' | 'exit'>('dark');
  const timers = useRef<number[]>([]);
  const finished = useRef(false);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    onDone();
  }

  useEffect(() => {
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    const at = (ms: number, run: () => void) => window.setTimeout(run, ms);
    timers.current = [
      at(TIMING.red, () => { setBeat('red'); play('cheer'); }),
      at(TIMING.blue, () => { setBeat('blue'); play('whoosh'); }),
      at(TIMING.versus, () => { setBeat('versus'); play('heavy'); }),
      at(TIMING.exit, () => setBeat('exit')),
      at(TIMING.done, finish),
    ];
    window.addEventListener('keydown', finish);
    // On the click and not the press: whatever replaces this while the finger is
    // still down would be what gets clicked.
    window.addEventListener('click', finish);
    return () => {
      for (const id of timers.current) window.clearTimeout(id);
      window.removeEventListener('keydown', finish);
      window.removeEventListener('click', finish);
    };
    // Once per mount, which is once per fight: never re-subscribes on props.
  }, []);

  if (prefersReducedMotion()) return null;

  return (
    <div class={styles.root} data-walkout data-beat={beat} aria-hidden="true">
      <p class={styles.billing}>{billing}<span>{rounds}</span></p>
      <Entrant fighter={fighterA} corner="red" wear={wear} />
      <Entrant fighter={fighterB} corner="blue" />
      <span class={styles.versus}>{t('fight.vs')}</span>
    </div>
  );
}
