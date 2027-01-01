// TitleScreen.tsx — §16.3 row 1, rebuilt at M16 for somebody who has never heard
// of the game. What it is in two lines, the faces, one button; the rules are one
// tap away and nobody has to read them to start. A player who is coming back
// sees his own fighter instead.

import { isChampion } from '../../career/divisions';
import { gearOf } from '../../career/persona';
import { t } from '../../i18n';
import { rankingText, recordText } from '../../i18n/content';
import { NEW_RUN_ROUTE, TITLE_ROUTE } from '../../routes';
import type { LoadStatus } from '../../state/persist';
import { sessionLoadStatus, sessionSaves } from '../../state/session';
import { useCageStore, type CareerState } from '../../state/store';
import { Icon } from '../components/Icon';
import { LinkButton } from '../components/LinkButton';
import { NextStep } from '../components/NextStep';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Stamp } from '../components/Stamp';
import { Tag } from '../components/Tag';
import { Portrait } from '../portrait/Portrait';
import { faceWear } from '../portrait/wear';
import { openSettingsFrom } from './SettingsScreen';
import styles from './TitleScreen.module.css';

/** The four states a cold open can find. Pure, and told apart by the load status
 *  rather than by the store: a discarded save and a first run both leave it
 *  empty, and only one of them is owed a sentence. */
export type TitleBranch = 'discarded' | 'finished' | 'in-progress' | 'no-save';

export function titleBranch(hasPlayer: boolean, retired: boolean, status: LoadStatus): TitleBranch {
  if (!hasPlayer) return status === 'discarded' ? 'discarded' : 'no-save';
  return retired ? 'finished' : 'in-progress';
}

/** Two men who are nobody: the picture on the box. */
const POSTER = [
  { face: '421800304270', gear: { shorts: 1, gloves: 1 }, corner: 'red', turn: 1 },
  { face: '134443122700', gear: { shorts: 2, gloves: 2 }, corner: 'blue', turn: -1 },
] as const;

const RULES = ['ladder', 'striking', 'film', 'recovery', 'card'] as const;

function Saved({ career }: { career: CareerState }) {
  const player = career.player!;
  return (
    <section class={styles.saved} aria-label={player.name}>
      <Portrait
        face={player.face} crop="bust" size="116px" stance={player.stance} gear={gearOf(player)}
        wear={faceWear(player, player.record, career.fightHistory)} expression={career.retired ? 'neutral' : 'focused'}
      />
      <div>
        <p class={styles.name}>{player.name}</p>
        <p class={styles.record}>{recordText(player.record)}</p>
        <p class={styles.tags}>
          {career.retired && <Stamp>{t('title.closed.stamp')}</Stamp>}
          {isChampion(career) ? <Tag tone="gold">{t('hub.champion')}</Tag> : <Tag>{rankingText(career.ranking)}</Tag>}
        </p>
      </div>
    </section>
  );
}

export function TitleScreen() {
  const career = useCageStore((s) => s.career);
  const branch = titleBranch(career.player !== null, career.retired, sessionLoadStatus());
  const hasCareer = career.player !== null;

  return (
    <Screen
      register="broadcast"
      id="title-screen"
      noStamp
      action={hasCareer ? <NextStep /> : (
        <LinkButton to={NEW_RUN_ROUTE} variant="primary" block>{t('title.start.first')}</LinkButton>
      )}
    >
      <header class={styles.masthead}>
        <h1 class={styles.title}>{t('title.name')}</h1>
        <p class={styles.tagline}>{t('title.eyebrow')}</p>
      </header>

      {branch === 'discarded' && (
        <Sheet variant="medical" title={t('title.discarded.title')}><p>{t('title.discarded.body')}</p></Sheet>
      )}

      {hasCareer ? <Saved career={career} /> : (
        <>
          <div class={styles.poster} aria-hidden="true">
            {POSTER.map((man) => (
              <div key={man.corner} class={styles.man}>
                <Portrait face={man.face} crop="bust" size="100%" gear={man.gear} corner={man.corner} turn={man.turn} expression="focused" />
              </div>
            ))}
          </div>
          <p class={styles.pitch}>{t('title.pitch')}</p>
        </>
      )}

      <details class={styles.how} open={!hasCareer}>
        <summary>{t('title.how')}</summary>
        <ol>
          {RULES.map((icon, i) => (
            <li key={icon}>
              <Icon name={icon} />
              <span>{t(`title.how.${(i + 1) as 1 | 2 | 3 | 4 | 5}`)}</span>
            </li>
          ))}
        </ol>
      </details>

      <nav class={styles.links}>
        {hasCareer && <LinkButton to={NEW_RUN_ROUTE} block>{t('title.start')}</LinkButton>}
        {hasCareer && !career.retired && <LinkButton to="/card" block>{t('title.card')}</LinkButton>}
        <LinkButton to="/settings" block onClick={() => openSettingsFrom(TITLE_ROUTE)}>{t('title.settings')}</LinkButton>
      </nav>
      <p class={styles.saving}>{t(sessionSaves() ? 'title.saved' : 'title.unsaved')}</p>
    </Screen>
  );
}
