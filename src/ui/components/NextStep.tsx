// NextStep.tsx — M16: the button that always knows what comes next. The hub, the
// title, the week report and the aftermath all end in this one, so a player who
// only ever presses the big button plays a whole career.

import { nextStep, startBout, type NextStep as Step } from '../../career/next';
import { t, tn, type MessageKey } from '../../i18n';
import { navigate } from '../../router';
import { CAMP_ROUTE, LIFE_ROUTE, OFFERS_ROUTE } from '../../routes';
import { useCageStore } from '../../state/store';
import { Button } from './Button';
import styles from './NextStep.module.css';

const ROUTE: Record<Step, string> = {
  resume: '/fight', card: '/card', event: LIFE_ROUTE, fight: CAMP_ROUTE, camp: CAMP_ROUTE, heal: CAMP_ROUTE, offers: OFFERS_ROUTE,
};

/** Go where the career goes next. Used by a button, never by an effect. */
export function goNext(): void {
  navigate(ROUTE[nextStep(useCageStore.getState().career)]);
}

export function walkOut(): void {
  const { career, setCareer } = useCageStore.getState();
  setCareer(startBout(career));
  navigate('/fight');
}

interface NextStepProps {
  hint?: boolean;
  /** Runs before moving on, for a screen whose next step is itself. */
  onGo?: () => void;
}

export function NextStep({ hint = true, onGo }: NextStepProps) {
  const career = useCageStore((s) => s.career);
  if (career.player === null) return null;
  const step = nextStep(career);
  const booking = career.booking;
  return (
    <>
      {hint && (
        <p class={styles.hint}>
          {t(`hub.next.${step}.hint` as MessageKey, {
            name: booking?.offer.opponent.name ?? '',
            weeks: tn('common.weeks', booking?.weeksLeft ?? 0),
          })}
        </p>
      )}
      <Button variant="primary" block onClick={() => { onGo?.(); goNext(); }} data-next={step}>{t(`hub.next.${step}` as MessageKey)}</Button>
    </>
  );
}
