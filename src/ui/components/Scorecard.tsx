// Scorecard.tsx — Loop 6.8's round-by-round judge grid (§15.3, §15.8). Only the
// rounds revealed so far, one total per judge. Five rounds have to fit a 360px
// phone, so a judge goes by surname and the two corners share one column.

import { formatNumber, t } from '../../i18n';
import { judgeName } from '../../i18n/content';
import { Plate } from './Plate';
import type { Scorecard as ScorecardData } from '../../engine/types';
import type { Judge } from '../../engine/judging';
import styles from './Scorecard.module.css';

interface ScorecardProps {
  scorecards: ScorecardData[];
  judges: readonly Judge[];
  roundsScored: number;
}

export function Scorecard({ scorecards, judges, roundsScored }: ScorecardProps) {
  if (roundsScored === 0) return null;
  const surname = (id: string) => (judges.some((judge) => judge.id === id) ? judgeName(id).split(' ').at(-1) : id);

  return (
    <Plate eyebrow={t('fight.scorecards')}>
      <div class={styles.scroll}>
        <table class={styles.table}>
          <thead>
            <tr>
              <th scope="col" class={styles.judge}>{t('fight.judge')}</th>
              {Array.from({ length: roundsScored }, (_, i) => <th key={i} scope="col">{t('app.ledger.round', { n: i + 1 })}</th>)}
              <th scope="col" class={styles.total}>{t('fight.total')}</th>
            </tr>
          </thead>
          <tbody>
            {scorecards.map(({ judgeId, roundScores }) => {
              const scored = roundScores.slice(0, roundsScored);
              const total = scored.reduce((sum, round) => ({ a: sum.a + round.a, b: sum.b + round.b }), { a: 0, b: 0 });
              return (
                <tr key={judgeId}>
                  <th scope="row" class={styles.judge}>{surname(judgeId)}</th>
                  {scored.map((round, i) => (
                    <td key={i} class={round.a > round.b ? styles.a : round.b > round.a ? styles.b : undefined}>{round.a}-{round.b}</td>
                  ))}
                  <td class={styles.total}>
                    <span class={styles.a}>{formatNumber(total.a)}</span>-<span class={styles.b}>{formatNumber(total.b)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Plate>
  );
}
