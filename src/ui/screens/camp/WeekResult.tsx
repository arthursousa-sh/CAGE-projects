// WeekResult.tsx — M10: what the week did. Only the numbers that moved, each one
// with the new part lit, then straight on to whatever comes next.

import { cutThreshold } from '../../../career/divisions';
import type { WeekReport } from '../../../career/week';
import { attributeMeta } from '../../../content';
import type { Attributes } from '../../../engine/types';
import { formatDecimal, formatMoney, formatNumber, t, tn } from '../../../i18n';
import { attributeLabel, bodyPartName, traitName } from '../../../i18n/content';
import { HUB_ROUTE, STYLE_ROUTE } from '../../../routes';
import { useCageStore } from '../../../state/store';
import { Bar } from '../../components/Bar';
import { LinkButton } from '../../components/LinkButton';
import { NextStep } from '../../components/NextStep';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import styles from './camp.module.css';

/** A drill average past this is a good day; below its mirror, a bad one. */
const CLEAR = 0.2;

const signed = (value: number): string => `${value > 0 ? '+' : '\u2212'}${formatNumber(Math.abs(Math.round(value)))}`;

export function WeekResult({ report, onNext }: { report: WeekReport; onNext: () => void }) {
  const career = useCageStore((s) => s.career);
  const player = career.player!;
  const gains = attributeMeta
    .map(({ id }) => [id as keyof Attributes, report.attributes[id as keyof Attributes] ?? 0] as const)
    .filter(([, gain]) => gain > 0);
  const moved = [
    { key: 'health', label: t('hub.condition'), value: player.condition.health, by: report.health },
    { key: 'hype', label: t('hub.hype'), value: career.hype, by: report.hype },
  ].filter((row) => Math.round(row.by) !== 0);

  return (
    <Screen
      register="file"
      id="week-screen"
      eyebrow={t('camp.report.eyebrow', { week: formatNumber(report.week) })}
      title={t('camp.report.title')}
      back={{ href: HUB_ROUTE, label: t('camp.back') }}
      action={<NextStep onGo={onNext} />}
    >
      {report.traits.map((id) => (
        <Sheet key={id} variant="carbon" title={t('camp.report.trait', { name: traitName(id) })}>
          <LinkButton to={STYLE_ROUTE} block>{t('camp.report.trait.cta')}</LinkButton>
        </Sheet>
      ))}
      {report.injury && (
        <Sheet variant="medical">
          <p>{t('camp.report.injury', { part: bodyPartName(report.injury.bodyPart), weeks: tn('common.weeks', report.injury.weeksRemaining) })}</p>
        </Sheet>
      )}
      {report.sparring !== null && (
        <p class={styles.sparring}>
          <strong>{t('camp.report.sparring')}</strong>
          <span>
            {t(report.sparring > CLEAR ? 'camp.report.sparring.good'
              : report.sparring < -CLEAR ? 'camp.report.sparring.bad' : 'camp.report.sparring.even')}
          </span>
        </p>
      )}
      <div class={styles.results}>
        {gains.map(([id, gain]) => (
          <Bar
            key={id} label={attributeLabel(id)} value={player.attributes[id]} gain={Math.max(1.5, gain)}
            text={`${formatNumber(Math.floor(player.attributes[id]))} (+${formatDecimal(gain)})`}
          />
        ))}
        {career.booking && report.prep > 0 && (
          <Bar label={t('camp.prep')} value={career.booking.prep} gain={report.prep} text={`${formatNumber(Math.round(career.booking.prep))} (${signed(report.prep)})`} />
        )}
        {career.booking && report.cut > 0 && (
          <Bar
            label={t('camp.cut')} value={career.weightCutProgress} gain={report.cut} goal={cutThreshold(career)}
            text={`${formatNumber(Math.round(career.weightCutProgress))} (${signed(report.cut)})`}
          />
        )}
        {moved.map((row) => (
          <Bar key={row.key} label={row.label} value={row.value} gain={Math.max(0, row.by)} text={`${formatNumber(Math.round(row.value))} (${signed(row.by)})`} />
        ))}
      </div>
      {report.dues > 0 && <p class={styles.dues}>{t('camp.report.dues')}: {formatMoney(report.dues)}</p>}
    </Screen>
  );
}
