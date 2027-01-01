// Drill.tsx — M10: hard sparring. Four gestures, the same ones fight night asks
// for, so the gym is also where a player learns them with nothing at stake but
// a week of training.

import { useEffect, useRef, useState } from 'preact/hooks';
import { sparringDrill } from '../../../career/sparring';
import { gearOf } from '../../../career/persona';
import { formatNumber, t, type MessageKey } from '../../../i18n';
import { actionName } from '../../../i18n/content';
import { useCageStore } from '../../../state/store';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { GesturePad } from '../../gestures/GesturePad';
import { Portrait } from '../../portrait/Portrait';
import { play } from '../../sound/play';
import styles from './camp.module.css';

const FEEDBACK_MS = 750;

export function Drill({ onDone }: { onDone: (performance: number) => void }) {
  const career = useCageStore((s) => s.career);
  const seenTips = useCageStore((s) => s.settings.seenTips);
  const markTipSeen = useCageStore((s) => s.markTipSeen);
  const player = career.player!;
  // Fixed on entry: marking a tip seen must not change the steps still to come.
  const [steps] = useState(() => sparringDrill(career, seenTips));
  const [at, setAt] = useState(-1);
  const [results, setResults] = useState<number[]>([]);
  const answered = results.length > at;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function resolve(performance: number) {
    const all = [...results, performance];
    markTipSeen(steps[at].action.gesture);
    play(performance > 0 ? 'hit' : 'whoosh');
    setResults(all);
    timer.current = window.setTimeout(() => {
      if (all.length < steps.length) setAt(all.length);
      else onDone(all.reduce((sum, value) => sum + value, 0) / all.length);
    }, FEEDBACK_MS);
  }

  const last = results[results.length - 1];
  const landed = answered && last !== undefined && last > 0;
  const step = steps[at];

  return (
    <Screen
      register="broadcast"
      id="drill-screen"
      eyebrow={at < 0 ? t('camp.report.sparring') : t('camp.drill.eyebrow', { n: formatNumber(at + 1), total: formatNumber(steps.length) })}
      title={step ? t(`prompts.situation.${step.situation}`) : t('camp.drill.title')}
      action={<Button block onClick={() => onDone(0)} data-auto>{t('camp.drill.auto')}</Button>}
    >
      <div class={styles.drill}>
        <Portrait
          face={player.face} crop="bust" size="180px" stance={player.stance} gear={gearOf(player)} corner="red"
          expression={!answered || at < 0 ? 'focused' : landed ? 'confident' : 'hurt'}
        />
        {at < 0 ? (
          <>
            <p class={styles.drillText}>{t('camp.drill.intro', { n: formatNumber(steps.length) })}</p>
            <Button variant="primary" block onClick={() => setAt(0)} data-start>{t('camp.drill.start')}</Button>
          </>
        ) : answered ? (
          <p class={`${styles.verdict} ${landed ? styles.landed : ''}`} role="status">{t(landed ? 'camp.drill.hit' : 'camp.drill.miss')}</p>
        ) : (
          <>
            <p class={styles.drillText}>{actionName(step.action.id)}</p>
            <GesturePad
              key={at} spec={step.spec} autoFocus onResolve={resolve}
              tip={step.firstTime ? t(`prompts.tips.${step.action.gesture}` as MessageKey) : undefined}
            />
          </>
        )}
      </div>
    </Screen>
  );
}
