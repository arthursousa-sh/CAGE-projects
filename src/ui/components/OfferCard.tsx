// OfferCard.tsx — M10: one fight somebody is offering, readable without having
// learned the game: who, how good, when, for how much, and who is favoured.

import type { ComponentChildren } from 'preact';
import { isShortNotice, oddsFor, type Offer } from '../../career/offers';
import { gearOf } from '../../career/persona';
import type { Fighter } from '../../engine/types';
import { roundsFor } from '../../engine';
import { formatMoney, formatNumber, t, tn } from '../../i18n';
import { archetypeName, recordText } from '../../i18n/content';
import { Portrait } from '../portrait/Portrait';
import { FlagChip } from './FlagChip';
import { Tag, type TagTone } from './Tag';
import styles from './OfferCard.module.css';

const ODDS_TONE: Record<ReturnType<typeof oddsFor>, TagTone> = {
  ahead: 'good', slightAhead: 'good', even: 'plain', slightBehind: 'bad', behind: 'bad',
};

interface OfferCardProps {
  offer: Offer;
  player: Fighter;
  children?: ComponentChildren;
}

export function OfferCard({ offer, player, children }: OfferCardProps) {
  const { opponent } = offer;
  const odds = oddsFor(player, opponent);
  const big = offer.kind !== 'regular';
  return (
    <article class={`${styles.root}${big ? ` ${styles.big}` : ''}`} data-offer={offer.slot} data-kind={offer.kind}>
      {big && (
        <p class={styles.stakes}>
          <strong>{t(`content.stakes.${offer.kind}`)}</strong>
          {' · '}
          {offer.kind === 'rematch' || offer.kind === 'trilogy'
            ? t(`offers.stakes.${offer.kind}`)
            : tn('camp.week.rounds', roundsFor(offer.tier))}
        </p>
      )}
      <div class={styles.who}>
        <Portrait face={opponent.face} stance={opponent.stance} size="84px" corner="blue" expression="focused" gear={gearOf(opponent)} />
        <div class={styles.id}>
          <h2 class={styles.name}>{opponent.name}</h2>
          {opponent.nickname && <p class={styles.nickname}>“{opponent.nickname}”</p>}
          <p class={styles.meta}>
            <FlagChip nationality={opponent.nationality} />
            <span class={styles.record}>{recordText(opponent.record)}</span>
            <span>{archetypeName(opponent.archetype)}</span>
          </p>
          <p class={styles.meta}>
            <Tag tone={ODDS_TONE[odds]}>{t(`offers.odds.${odds}`)}</Tag>
            <span>
              {offer.kind === 'title'
                ? t('hub.champion')
                : offer.ranking === null ? t('offers.unranked') : t('offers.ranked', { n: formatNumber(offer.ranking) })}
            </span>
          </p>
        </div>
      </div>
      <dl class={styles.terms}>
        <div>
          <dt>{isShortNotice(offer) ? t('offers.short') : t('offers.date')}</dt>
          <dd>{t('offers.weeks', { weeks: tn('common.weeks', offer.weeksOut) })}</dd>
        </div>
        <div><dt>{t('offers.purse')}</dt><dd>{formatMoney(offer.purse)}</dd></div>
        <div><dt>{t('offers.hype')}</dt><dd>+{formatNumber(Math.round(offer.hypeReward))}</dd></div>
      </dl>
      {children}
    </article>
  );
}
