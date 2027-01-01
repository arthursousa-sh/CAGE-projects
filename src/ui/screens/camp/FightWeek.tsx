// FightWeek.tsx — M10: the camp is over. The scale says how it went, the plans
// say what it bought, and the only way on is through the door.

import { cutQualityOf } from '../../../career/weightcut';
import { plansAt } from '../../../career/prep';
import { balance } from '../../../content';
import { roundsFor } from '../../../engine';
import { formatNumber, t, tn } from '../../../i18n';
import { billingName, planName, recordText } from '../../../i18n/content';
import { HUB_ROUTE } from '../../../routes';
import { useCageStore } from '../../../state/store';
import { Button } from '../../components/Button';
import { walkOut } from '../../components/NextStep';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Tag } from '../../components/Tag';
import { Tip } from '../../components/Tip';
import { FaceOff } from '../../portrait/FaceOff';
import { faceWear } from '../../portrait/wear';
import styles from './camp.module.css';

export function FightWeek() {
  const career = useCageStore((s) => s.career);
  const player = career.player!;
  const { offer, prep } = career.booking!;
  const clean = cutQualityOf(career) === 'clean';
  const big = offer.kind !== 'regular';

  return (
    <Screen
      register="broadcast"
      id="fight-week-screen"
      eyebrow={billingName(offer)}
      title={t('camp.week.title')}
      back={{ href: HUB_ROUTE, label: t('camp.back') }}
      action={<Button variant="primary" block onClick={walkOut} data-walk-out>{t('camp.week.go')}</Button>}
    >
      <FaceOff a={player} b={offer.opponent} wear={faceWear(player, player.record, career.fightHistory)} />
      <p class={styles.billing}>
        <span>{recordText(player.record)}</span>
        <Tag tone={big ? 'gold' : 'plain'}>{tn('camp.week.rounds', roundsFor(offer.tier))}</Tag>
        <span>{recordText(offer.opponent.record)}</span>
      </p>
      <Tip id="fightWeek">{t('tip.fightWeek')}</Tip>
      <Sheet title={t('camp.week.scale')}>
        <p class={styles.scale}>
          <Tag tone={clean ? 'good' : 'bad'}>{t(clean ? 'content.cut.clean' : 'content.cut.botched')}</Tag>
          <span>
            {clean ? t('camp.week.clean') : t('camp.week.botched', { n: formatNumber(Math.round((1 - balance.cutPenaltyBotched) * 100)) })}
          </span>
        </p>
      </Sheet>
      <Sheet title={t('camp.week.plans')} caption={`${t('camp.prep')} ${formatNumber(Math.round(prep))}`}>
        <ul class={styles.plans}>
          {plansAt(prep).map((plan) => (
            <li key={plan.id}><Tag tone={plan.prep ? 'gold' : 'plain'}>{planName(plan.id)}</Tag></li>
          ))}
        </ul>
      </Sheet>
    </Screen>
  );
}
