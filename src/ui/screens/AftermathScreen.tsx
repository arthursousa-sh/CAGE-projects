// AftermathScreen.tsx — §16.3 row 12: what the fight cost and what it bought.
//
// It computes NOTHING. Every number is read off `lastAftermath`, which
// `buildAftermath` filled in the same call that changed the career, so the
// screen and the career cannot disagree. The register hands back: the bout ends
// in the arena, and after a beat the consequences are filed on paper.

import { useEffect, useState } from 'preact/hooks';
import { acceptGymMove, resolveGym } from '../../career/gym';
import { gearOf } from '../../career/persona';
import { retirementBeat, retirementReason } from '../../career/retirement';
import { sponsorById } from '../../career/sponsors';
import { fightsOnRecord } from '../../career/length';
import { balance } from '../../content';
import { formatMoney, formatNumber, t, tn, type MessageKey } from '../../i18n';
import { bodyPartName, methodName, divisionName, specialtyName, sponsorName } from '../../i18n/content';
import { useCageStore, type AftermathReport } from '../../state/store';
import { HUB_ROUTE, LADDER_ROUTE } from '../../routes';
import { Belt } from '../components/Belt';
import { Button } from '../components/Button';
import { CountUp } from '../components/CountUp';
import { FormRow } from '../components/FormRow';
import { LinkButton } from '../components/LinkButton';
import { NextStep } from '../components/NextStep';
import { Person } from '../components/Person';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Stamp } from '../components/Stamp';
import { Tip } from '../components/Tip';
import type { Expression } from '../portrait/draw';
import { Portrait } from '../portrait/Portrait';
import { faceWear } from '../portrait/wear';
import { prefersReducedMotion } from '../prefs';
import { play } from '../sound/play';
import styles from './AftermathScreen.module.css';

/** Long enough to read as a hand-off, short enough not to be a wait. */
const HANDBACK_MS = 900;

const money = (value: number) => formatMoney(Math.round(value));
const MOOD: Record<AftermathReport['outcome'], Expression> = { win: 'victorious', loss: 'hurt', draw: 'gassed' };

/** A bar and how far it has come: "26 (+12)", right at every frame of the count. */
const moving = (before: number) => (value: number): string => {
  const by = value - Math.round(before);
  return by === 0
    ? formatNumber(value)
    : t('aftermath.delta', { value: formatNumber(value), delta: `${by > 0 ? '+' : '\u2212'}${formatNumber(Math.abs(by))}` });
};

/** 1 is the top, so "up" is a smaller number and the words have to say so. */
function rankingLine(before: number | null, after: number | null): string {
  if (after === null) return before === null ? t('aftermath.ranking.unranked') : t('aftermath.ranking.out', { before: formatNumber(before) });
  if (before === null) return t('aftermath.ranking.entered', { after: formatNumber(after) });
  return after === before
    ? t('aftermath.ranking.same', { after: formatNumber(after) })
    : t('aftermath.ranking.moved', { before: formatNumber(before), after: formatNumber(after) });
}

export function AftermathScreen() {
  const report = useCageStore((state) => state.lastAftermath);
  const career = useCageStore((state) => state.career);
  const setCareer = useCageStore((state) => state.setCareer);
  const [filed, setFiled] = useState(() => prefersReducedMotion());
  const [refusal, setRefusal] = useState<string | null>(null);
  // Who spoke up is fixed when the screen opens: taking a gym move changes the
  // coach, and the old one does not stop having said it.
  const [spoke] = useState(career);

  useEffect(() => {
    if (!report) return;
    play(report.title === 'won' || report.title === 'defended' ? 'roar' : report.outcome === 'win' ? 'cheer' : report.outcome === 'loss' ? 'bad' : 'bell');
    if (filed) return;
    const timer = window.setTimeout(() => { setFiled(true); play('cash'); }, HANDBACK_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const player = career.player;
  if (!report || !player) return null;

  const { gymOffer } = report;
  // Derived from the career, not held here: it survives leaving and coming back.
  const moved = gymOffer !== null && career.gymId === gymOffer.gym.id;
  const retirement = career.retired ? retirementReason(career, balance) : null;
  const how = t('aftermath.how', { method: methodName(report.method), round: formatNumber(report.endRound) });
  const division = divisionName(player.weightClass);
  const beltLine = report.title && t(`aftermath.title.${report.title}` as MessageKey, { division, name: report.opponentName });

  function takeGymOffer() {
    if (!gymOffer) return;
    const result = acceptGymMove(career, gymOffer);
    if (!result.ok) {
      setRefusal(result.message);
      return;
    }
    play('stamp');
    setCareer(result.career);
  }

  return (
    <Screen
      register={filed ? 'file' : 'broadcast'}
      id="aftermath-screen"
      eyebrow={report.stakes === 'regular' ? how : t('aftermath.eyebrow', { stakes: t(`content.stakes.${report.stakes}`), how })}
      title={t(`aftermath.outcome.${report.outcome}`)}
      back={{ href: HUB_ROUTE, label: t('app.back.career') }}
      action={<NextStep />}
    >
      <div class={styles.hero} data-outcome={report.outcome}>
        <Portrait
          face={player.face} crop="bust" size="148px" stance={player.stance} gear={gearOf(player)}
          expression={MOOD[report.outcome]} wear={faceWear(player, player.record, career.fightHistory)}
        />
        <div>
          <p class={styles.versus}>{t('aftermath.versus', { name: report.opponentName })}</p>
          {report.ledgerEntry.summary.headline && <p class={styles.headline}>{report.ledgerEntry.summary.headline}</p>}
        </div>
      </div>

      {beltLine && (
        <div class={`${styles.belt} ${report.title === 'won' || report.title === 'defended' ? styles.mine : ''}`} data-title={report.title}>
          <Belt />
          <p>{beltLine}</p>
        </div>
      )}

      <Tip id="aftermath">{t('tip.aftermath')}</Tip>

      <Sheet>
        <FormRow label={t('aftermath.money')} value={<CountUp from={0} to={report.purseEarned} format={money} />} />
        {report.payouts.map((payout) => (
          <FormRow
            key={payout.id} label={sponsorName(payout.id)} prose={payout.amount === 0}
            value={payout.amount > 0
              ? money(payout.amount)
              : t('aftermath.sponsor.nothing', { condition: t(`content.condition.${sponsorById(payout.id)?.condition ?? 'win'}`) })}
          />
        ))}
        <FormRow label={t('aftermath.ranking')} value={rankingLine(report.rankingBefore, report.rankingAfter)} prose />
        <FormRow label={t('hub.hype')} value={<CountUp from={Math.round(report.hypeBefore)} to={Math.round(report.hypeAfter)} format={moving(report.hypeBefore)} />} />
        <FormRow label={t('hub.condition')} value={<CountUp from={Math.round(report.healthBefore)} to={Math.round(report.healthAfter)} format={moving(report.healthBefore)} />} />
        {report.injuries.map((injury) => (
          <FormRow
            key={injury.id} label={t('aftermath.injuries')} prose
            value={t('aftermath.injury', { part: bodyPartName(injury.bodyPart), weeks: tn('common.weeks', Math.ceil(injury.weeksRemaining)) })}
          />
        ))}
      </Sheet>

      {report.callout !== null && !career.retired && (
        <p class={styles.callout}>{t(report.callout >= 2 ? 'aftermath.callout.2' : 'aftermath.callout.1')}</p>
      )}

      <Person
        career={spoke} who={report.reaction.who}
        line={t(`cast.reaction.${report.reaction.who}.${report.reaction.outcome}.${report.reaction.line}` as MessageKey)}
      />

      {gymOffer && !career.retired && (
        <Sheet variant="carbon" title={t('aftermath.gym.title')}>
          {moved ? <p>{t('aftermath.gym.taken', { gym: gymOffer.gym.name })}</p> : (
            <>
              <p>{t('aftermath.gym.pitch', { gym: gymOffer.gym.name, city: gymOffer.gym.city, coach: gymOffer.coach.name })}</p>
              <p class={styles.now}>{t('aftermath.gym.now', { name: resolveGym(career).name, n: formatNumber(resolveGym(career).reputation) })}</p>
              <FormRow label={t('aftermath.gym.reputation')} value={formatNumber(gymOffer.gym.reputation)} />
              <FormRow label={t('aftermath.gym.specialty')} value={specialtyName(gymOffer.gym.specialty)} prose />
              <FormRow label={t('aftermath.gym.dues')} value={money(gymOffer.gym.dues)} />
              <FormRow label={t('aftermath.gym.fee')} value={money(gymOffer.cost)} />
              <FormRow label={t('aftermath.gym.bank')} value={money(career.purse)} />
              {refusal && <p role="alert">{refusal}</p>}
              <Button block onClick={takeGymOffer}>{t('aftermath.gym.take')}</Button>
            </>
          )}
        </Sheet>
      )}

      {retirement && (
        <Sheet variant="medical">
          <Stamp tone="blue">{t('aftermath.retired')}</Stamp>
          <p id="retirement-beat" class={styles.retirement}>{retirementBeat(retirement, fightsOnRecord(player))}</p>
        </Sheet>
      )}

      <LinkButton to={LADDER_ROUTE} block>{t('aftermath.ladder')}</LinkButton>
    </Screen>
  );
}
