// CareerCardScreen.tsx — §16.3 row 14: the career as one page. The face at the
// debut beside the face now, the numbers, the belts, the nights worth
// remembering, and something to send to a friend.

import { useState } from 'preact/hooks';
import { deriveRival, highlightsOf, ledgerOf } from '../../career/ledger';
import { fightsOnRecord } from '../../career/length';
import { gearOf } from '../../career/persona';
import { retirementBeat, retirementReason } from '../../career/retirement';
import { computeCareerCardData, formatShareText } from '../../career/shareCard';
import { balance } from '../../content';
import { formatMoney, formatNumber, t, tn } from '../../i18n';
import { archetypeName, divisionName, nationalityName, rankingText, recordText, weightClassName } from '../../i18n/content';
import { HUB_ROUTE, NEW_RUN_ROUTE, TITLE_ROUTE } from '../../routes';
import { useCageStore } from '../../state/store';
import { Belt } from '../components/Belt';
import { Button } from '../components/Button';
import { FormRow } from '../components/FormRow';
import { Ledger } from '../components/Ledger';
import { LinkButton } from '../components/LinkButton';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Stamp } from '../components/Stamp';
import { Portrait } from '../portrait/Portrait';
import { faceWear, type WearLayers } from '../portrait/wear';
import styles from './CareerCardScreen.module.css';

const COPIED_MS = 2000;

function formatList(items: string[]): string {
  if (items.length < 2) return items.join('');
  return t('card.list.and', { head: items.slice(0, -1).join(', '), last: items[items.length - 1] });
}

/** What the career did to his face, in words. */
function wearNotes(wear: WearLayers): string[] {
  const notes: string[] = [];
  if (wear.cauliflowerEar > 0) notes.push(t(wear.cauliflowerEar > 1 ? 'card.wear.bothEars' : 'card.wear.oneEar'));
  if (wear.browScarring > 0) notes.push(t(wear.browScarring > 2 ? 'card.wear.browBoth' : 'card.wear.browOne'));
  if (wear.noseBreak) notes.push(t('card.wear.nose'));
  if (wear.weathering > 1) notes.push(t('card.wear.years'));
  return notes;
}

export function CareerCardScreen() {
  const career = useCageStore((s) => s.career);
  const [copied, setCopied] = useState(false);
  const card = computeCareerCardData(career);
  const player = career.player;
  if (!card || !player) return null;

  const wear = faceWear(player, player.record, career.fightHistory);
  const notes = wearNotes(wear);
  const ledger = ledgerOf(career.fightHistory, player.id);
  const rival = deriveRival(career.fightHistory, player.id);
  const highlights = highlightsOf(career.fightHistory, player.id);
  const retirement = card.retired ? retirementReason(career, balance) : null;
  const text = formatShareText(card, player.name);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopied(false);
    }
  }

  /** Closing the phone's share sheet is an answer; being refused one is not. */
  function share() {
    navigator.share({ text }).catch((refused: unknown) => {
      if (!(refused instanceof DOMException && refused.name === 'AbortError')) void copy();
    });
  }

  return (
    <Screen
      register="file"
      id="career-card-screen"
      eyebrow={`${archetypeName(card.archetype)} · ${weightClassName(player.weightClass)} · ${nationalityName(player.nationality)}`}
      title={player.name}
      back={{ href: HUB_ROUTE, label: t('app.back.career') }}
      action={card.retired ? <LinkButton to={NEW_RUN_ROUTE} variant="primary" block>{t('card.new')}</LinkButton> : undefined}
    >
      <div class={styles.faces}>
        <figure class={styles.face}>
          <Portrait face={player.face} crop="bust" size="100%" stance={player.stance} gear={gearOf(player)} />
          <figcaption>{t('card.debut')}</figcaption>
        </figure>
        <figure class={styles.face}>
          <Portrait face={player.face} crop="bust" size="100%" stance={player.stance} gear={gearOf(player)} wear={wear} expression={card.belts.length > 0 ? 'confident' : 'neutral'} />
          <figcaption>{t(card.retired ? 'card.retirement' : 'card.current')}</figcaption>
        </figure>
      </div>
      {player.nickname && <p class={styles.nickname}>“{player.nickname}”</p>}
      {notes.length > 0 && <p class={styles.notes}>{t('card.sameFace', { list: formatList(notes) })}</p>}

      <p class={styles.record}>
        <strong>{recordText(player.record)}</strong>
        <span>{t('card.grade')} <b>{card.grade}</b></span>
      </p>

      {card.belts.map((belt) => (
        <div key={belt.division} class={styles.belt} data-belt-row={belt.division}>
          <Belt size="84px" />
          <p>
            <strong>{t('card.belt', { division: divisionName(belt.division) })}</strong>
            <span>{tn('card.belt.reigns', belt.reigns)}, {tn('card.belt.defences', belt.defences)}</span>
          </p>
        </div>
      ))}

      {retirement && (
        <Sheet variant="medical">
          <Stamp tone="blue">{t('card.status.retired')}</Stamp>
          <p id="retirement-beat" class={styles.beat}>{retirementBeat(retirement, fightsOnRecord(player))}</p>
        </Sheet>
      )}

      <Sheet>
        <FormRow
          label={t('card.finishes')}
          value={t('card.finishesValue', { n: formatNumber(card.finishes), pct: formatNumber(Math.round(card.finishRate * 100)) })}
        />
        <FormRow label={t(card.retired ? 'card.finalRanking' : 'hub.ranking')} value={rankingText(card.ranking)} />
        <FormRow label={t('card.purse')} value={formatMoney(card.purse)} />
      </Sheet>

      {highlights.length > 0 && (
        <Sheet title={t('card.remember.title')}>
          <ul class={styles.highlights}>{highlights.map((summary, i) => <li key={i}>{summary.headline}</li>)}</ul>
        </Sheet>
      )}

      {rival && (
        <Sheet title={t('card.rival.title')}>
          <div class={styles.rival}>
            <Portrait face={rival.faceCode} size="64px" expression="confident" />
            <div>
              <p>
                {t('card.rival.line', {
                  name: rival.nickname ? `${rival.name} “${rival.nickname}”` : rival.name,
                  record: tn('hub.meetings', rival.meetings, { wins: rival.wins, losses: rival.losses, draws: rival.draws }),
                })}
              </p>
              {rival.headline && <p class={styles.notes}>{rival.headline}</p>}
            </div>
          </div>
        </Sheet>
      )}

      {ledger.length > 0 && <Sheet title={t('card.log.title')} variant="carbon"><Ledger entries={ledger} /></Sheet>}

      <Sheet title={t('card.share.title')}>
        <pre class={styles.shareText}>{text}</pre>
        <div class={styles.share}>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <Button variant="primary" block onClick={share}>{t('card.share.native')}</Button>
          )}
          <Button block onClick={copy}>{t(copied ? 'card.share.copied' : 'card.share.copy')}</Button>
        </div>
      </Sheet>
      <LinkButton to={TITLE_ROUTE} block>{t('card.quit')}</LinkButton>
    </Screen>
  );
}
