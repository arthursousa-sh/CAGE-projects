// LadderScreen.tsx — §16.3 row 13, rebuilt at M12: the division as a list of
// men. The champion on top with the belt, fifteen rungs under him, and the
// player wherever he has got to. The same names stay put until somebody beats
// them, so this is also the list of who is next.

import { beltOf, isChampion } from '../../career/divisions';
import { championOf, rungsFor, winsToTitle } from '../../career/ladder';
import { gearOf } from '../../career/persona';
import type { Fighter } from '../../engine/types';
import { formatNumber, t, tn } from '../../i18n';
import { archetypeName, recordText, weightClassName } from '../../i18n/content';
import { useCageStore, type CareerState } from '../../state/store';
import { HUB_ROUTE } from '../../routes';
import { Belt } from '../components/Belt';
import { FlagChip } from '../components/FlagChip';
import { Screen } from '../components/Screen';
import { Tag } from '../components/Tag';
import { Tip } from '../components/Tip';
import { Portrait } from '../portrait/Portrait';
import styles from './LadderScreen.module.css';

function standingLine(career: CareerState): string {
  const { ranking } = career;
  if (career.retired) return ranking === null ? t('ladder.never.body') : t('ladder.finished.body', { rank: formatNumber(ranking) });
  if (ranking === null) return t('ladder.unranked.body');
  const wins = winsToTitle(ranking, career.length) ?? 0;
  return wins === 0 ? t('ladder.standing.first') : tn('ladder.standing', wins, { rank: formatNumber(ranking) });
}

function Mark({ career, fighter, isPlayer }: { career: CareerState; fighter: Fighter; isPlayer: boolean }) {
  if (isPlayer) return <Tag tone="gold">{t('ladder.you')}</Tag>;
  if (career.booking?.offer.opponent.id === fighter.id) return <Tag tone="hot">{t('ladder.next')}</Tag>;
  return career.grudge?.fighter.id === fighter.id ? <Tag tone="bad">{t('ladder.rival')}</Tag> : null;
}

export function LadderScreen() {
  const career = useCageStore((s) => s.career);
  const player = career.player;
  if (!player) return null;
  const champion = championOf(career)!;
  const mine = isChampion(career);
  const belt = beltOf(career, player.weightClass);

  return (
    <Screen
      register="file"
      id="ladder-screen"
      eyebrow={t('ladder.eyebrow', { division: weightClassName(player.weightClass) })}
      title={t('ladder.title')}
      back={{ href: HUB_ROUTE, label: t('app.back.career') }}
    >
      <Tip id="ladder">{t('tip.ladder')}</Tip>

      <section class={styles.champion} aria-label={t('ladder.champion')}>
        <Portrait face={champion.face} crop="bust" size="112px" stance={champion.stance} gear={gearOf(champion)} expression="confident" />
        <div>
          <Belt size="92px" />
          <p class={styles.championName}>{champion.name}</p>
          <p>{mine ? t('ladder.champion.you') : t('ladder.champion')} · {recordText(champion.record)}</p>
          {mine && belt && <p>{tn('ladder.defences', belt.defences)}</p>}
        </div>
      </section>

      {!mine && <p class={styles.standing}>{standingLine(career)}</p>}

      <ol class={styles.rungs}>
        {rungsFor(career).map(({ ranking, fighter, isPlayer }) => (
          <li key={ranking} class={`${styles.rung}${isPlayer ? ` ${styles.mine}` : ''}`} data-rung={ranking}>
            <span class={styles.rank}>{formatNumber(ranking)}</span>
            <Portrait face={fighter.face} size="48px" stance={fighter.stance} gear={gearOf(fighter)} />
            <span class={styles.who}>
              <strong>{fighter.name}</strong>
              <span class={styles.meta}>
                <FlagChip nationality={fighter.nationality} /> {recordText(fighter.record)} · {archetypeName(fighter.archetype)}
              </span>
            </span>
            <Mark career={career} fighter={fighter} isPlayer={isPlayer} />
          </li>
        ))}
      </ol>
    </Screen>
  );
}
