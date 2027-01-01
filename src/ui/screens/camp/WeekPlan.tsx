// WeekPlan.tsx — M10: five slots and a hand of cards. Each card prints exactly
// what `resolveWeek` will apply, because both read `sessionEffect`.

import { coachPlan, legalWeek, sessionEffect, sessionLimit, sparringInjuryChance, SESSIONS, type SessionEffect, type SessionId } from '../../../career/camp';
import { cutThreshold } from '../../../career/divisions';
import { resolveGym } from '../../../career/gym';
import { nextPlan } from '../../../career/prep';
import { balance } from '../../../content';
import { formatDecimal, formatNumber, t, tn, type MessageKey } from '../../../i18n';
import { attributeLabel, bodyPartName, planName } from '../../../i18n/content';
import { HUB_ROUTE } from '../../../routes';
import { useCageStore, type CareerState } from '../../../state/store';
import { Bar } from '../../components/Bar';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Tip } from '../../components/Tip';
import { Portrait } from '../../portrait/Portrait';
import { gearOf } from '../../../career/persona';
import { play } from '../../sound/play';
import styles from './camp.module.css';

export const sessionName = (id: SessionId): string => t(`camp.session.${id}` as MessageKey);

/** One line per number a card moves. */
function effectLines(effect: SessionEffect): string[] {
  const lines = Object.entries(effect.attributes).map(([id, gain]) => `${attributeLabel(id)} +${formatDecimal(gain ?? 0)}`);
  const whole = (key: MessageKey, value: number) => {
    if (value > 0) lines.push(`${t(key)} +${formatNumber(Math.round(value))}`);
  };
  whole('camp.effect.condition', effect.health);
  whole('camp.effect.cut', effect.cut);
  whole('camp.effect.prep', effect.prep);
  whole('camp.effect.life', effect.bars);
  return lines;
}

/** Why a card cannot be taken, or null when it can. */
function blocked(career: CareerState, id: SessionId): string | null {
  if (id === 'weight' && career.booking === null) return t('camp.weight.free');
  if (id !== 'sparring' || sessionLimit(career, id) > 0) return null;
  return career.sparringRest > 0
    ? t('camp.sparring.rest', { weeks: tn('common.weeks', career.sparringRest) })
    : t('camp.sparring.hurt');
}

interface WeekPlanProps {
  plan: SessionId[];
  onPlan: (plan: SessionId[]) => void;
  onClose: () => void;
}

export function WeekPlan({ plan, onPlan, onClose }: WeekPlanProps) {
  const career = useCageStore((s) => s.career);
  const player = career.player!;
  const { booking } = career;
  const slots = balance.camp.slots;
  const full = plan.length >= slots;
  const target = cutThreshold(career);
  const unlock = booking ? nextPlan(booking.prep) : null;
  const last = legalWeek(career, career.lastWeekPlan).filter((id) => blocked(career, id) === null);

  function set(next: SessionId[]) {
    play('card');
    onPlan(next);
  }

  return (
    <Screen
      register="file"
      id="camp-screen"
      eyebrow={booking
        ? t('camp.eyebrow.booked', { weeks: tn('common.weeks', booking.weeksLeft), name: booking.offer.opponent.name })
        : t('camp.eyebrow.free')}
      title={t('camp.title', { week: career.week + 1 })}
      back={{ href: HUB_ROUTE, label: t('camp.back') }}
      action={(
        <Button variant="primary" block disabled={plan.length === 0} onClick={onClose} data-close-week>
          {plan.length === 0 ? t('camp.close.empty') : t('camp.close')}
        </Button>
      )}
    >
      <Tip id="camp">{t('tip.camp')}</Tip>

      {booking && (
        <section class={styles.booking} aria-label={t('hub.booked.title')}>
          <Portrait
            face={booking.offer.opponent.face} stance={booking.offer.opponent.stance} size="84px"
            corner="blue" expression="focused" gear={gearOf(booking.offer.opponent)}
          />
          <div class={styles.bars}>
            <Bar
              label={t('camp.prep')} value={booking.prep} goal={unlock?.prep}
              note={unlock ? t('camp.prep.next', { n: formatNumber(unlock.prep ?? 0), plan: planName(unlock.id) }) : t('camp.prep.full')}
            />
            <Bar
              label={t('camp.cut')} value={career.weightCutProgress} goal={target}
              tone={career.weightCutProgress >= target ? 'good' : 'warn'}
              note={career.weightCutProgress >= target ? t('camp.cut.ok') : t('camp.cut.target', { n: formatNumber(target) })}
            />
          </div>
        </section>
      )}

      <section class={styles.plan} aria-label={t('camp.plan')}>
        <header class={styles.planHead}>
          <h2>{t('camp.plan')}</h2>
          <span class={styles.used}>{t('camp.slots', { used: formatNumber(plan.length), total: formatNumber(slots) })}</span>
        </header>
        <ol class={styles.slots}>
          {Array.from({ length: slots }, (_, i) => {
            const id = plan[i];
            return (
              <li key={i}>
                {id ? (
                  <button
                    type="button" class={`${styles.slot} ${styles.filled}`} data-slot={id}
                    aria-label={t('camp.slot.remove', { name: sessionName(id) })}
                    onClick={() => set(plan.filter((_id, at) => at !== i))}
                  >
                    <Icon name={id} />
                  </button>
                ) : <span class={styles.slot}><span class="sr-only">{t('camp.slot.empty')}</span></span>}
              </li>
            );
          })}
        </ol>
        <div class={styles.quick}>
          <Button onClick={() => set(coachPlan(career))} data-coach>{t('camp.coach')}</Button>
          {last.length > 0 && <Button onClick={() => set(last)} data-repeat>{t('camp.repeat')}</Button>}
        </div>
      </section>

      <h2 class={styles.cardsTitle}>{t('camp.cards')}</h2>
      <div class={styles.cards}>
        {SESSIONS.map((id) => {
          const why = blocked(career, id);
          const count = plan.filter((held) => held === id).length;
          const spent = why === null && count >= sessionLimit(career, id);
          return (
            <button
              key={id} type="button" class={styles.card} data-session={id}
              disabled={why !== null || spent || full} onClick={() => set([...plan, id])}
              aria-label={t('camp.add', { name: sessionName(id) })} aria-describedby={`session-${id}`}
            >
              <span class={styles.cardHead}>
                <Icon name={id} />
                <span>{sessionName(id)}</span>
                {count > 0 && <span class={styles.count}>{formatNumber(count)}</span>}
              </span>
              <span class={styles.effects} id={`session-${id}`}>
                {why !== null ? <span>{why}</span> : effectLines(sessionEffect(career, id)).map((line) => <span key={line}>{line}</span>)}
                {id === 'sparring' && why === null && (
                  <>
                    <span>{t('camp.effect.sparring')}</span>
                    <span>{t('camp.effect.risk', { n: formatNumber(Math.round(sparringInjuryChance(player) * 100)) })}</span>
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <Sheet title={t('camp.status')} caption={resolveGym(career).name}>
        <div class={styles.status}>
          <Bar label={t('hub.condition')} value={player.condition.health} tone={player.condition.health < 45 ? 'warn' : 'default'} />
          <Bar label={t('life.bar.trainingPartners')} value={career.lifeBars.trainingPartners} />
          <Bar label={t('life.bar.partner')} value={career.lifeBars.partner} />
          <Bar label={t('life.bar.sponsors')} value={career.lifeBars.sponsors} />
        </div>
        {player.condition.injuries.map((injury) => (
          <p key={injury.id} class={styles.injury}>
            {t('camp.injury', { part: bodyPartName(injury.bodyPart), weeks: tn('common.weeks', Math.ceil(injury.weeksRemaining)) })}
          </p>
        ))}
      </Sheet>
    </Screen>
  );
}
