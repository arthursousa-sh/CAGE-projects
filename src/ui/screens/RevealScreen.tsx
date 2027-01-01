// RevealScreen.tsx — the licence: the fighter as he will walk in, before the
// career is committed. It is handed a career rather than the parts of one, so
// what it shows is exactly what starts.

import { useState } from 'preact/hooks';
import { fightLimit } from '../../career/length';
import { gearOf, WALKOUTS, type WalkoutId } from '../../career/persona';
import { attributeMeta } from '../../content';
import type { Attributes } from '../../engine/types';
import { t, tn } from '../../i18n';
import {
  actionName, archetypeName, attributeLabel, nationalityName, walkoutName, weaknessText, weightClassName,
} from '../../i18n/content';
import type { CareerState } from '../../state/store';
import { Bar } from '../components/Bar';
import { Button } from '../components/Button';
import { FlagChip } from '../components/FlagChip';
import { FormRow } from '../components/FormRow';
import { Options } from '../components/Options';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Stamp } from '../components/Stamp';
import { Portrait } from '../portrait/Portrait';
import { play } from '../sound/play';
import styles from './RevealScreen.module.css';

interface RevealScreenProps {
  career: CareerState;
  title: string;
  onBegin: (career: CareerState) => void;
  again?: { label: string; onClick: () => void };
  back: { label: string; onClick: () => void };
}

export function RevealScreen({ career, title, onBegin, again, back }: RevealScreenProps) {
  const player = career.player!;
  const [walkout, setWalkout] = useState<WalkoutId>((player.walkout as WalkoutId | undefined) ?? 'calm');
  const origin = career.origin!;
  const best = attributeMeta.reduce((top, next) => (
    player.attributes[next.id as keyof Attributes] > player.attributes[top.id as keyof Attributes] ? next : top
  ));

  return (
    <Screen
      register="file"
      id="reveal-screen"
      eyebrow={t('reveal.eyebrow')}
      title={title}
      back={back}
      action={(
        <>
          <Button variant="primary" block data-begin onClick={() => { play('stamp'); onBegin({ ...career, player: { ...player, walkout } }); }}>
            {t('reveal.begin')}
          </Button>
          {again && <Button block onClick={again.onClick} data-again>{again.label}</Button>}
        </>
      )}
    >
      <section class={styles.licence}>
        <Portrait face={player.face} crop="body" size="136px" stance={player.stance} gear={gearOf(player)} expression="focused" />
        <div class={styles.id}>
          <h2 class={styles.name}>{player.name}</h2>
          {player.nickname && <p class={styles.nickname}>“{player.nickname}”</p>}
          <p class={styles.meta}><FlagChip nationality={player.nationality} /> {nationalityName(player.nationality)}</p>
          <p>{weightClassName(player.weightClass)}</p>
          <p class={styles.stamp}><Stamp>{archetypeName(player.archetype)}</Stamp></p>
        </div>
      </section>

      <div class={styles.bars}>
        {attributeMeta.map(({ id }) => (
          <Bar key={id} label={attributeLabel(id)} value={player.attributes[id as keyof Attributes]} />
        ))}
      </div>

      <Sheet>
        <FormRow label={t('reveal.strong')} value={attributeLabel(best.id)} prose />
        <FormRow label={t('reveal.weak')} value={player.weakness ? weaknessText(player.weakness) : t('reveal.weakness.none')} prose />
        {player.signature && <FormRow label={t('reveal.signature')} value={actionName(player.signature)} prose />}
        <FormRow label={t('reveal.record')} value={`${origin.amateurRecord.wins}-${origin.amateurRecord.losses}`} />
      </Sheet>

      <h2 class={styles.heading}>{t('reveal.walkout')}</h2>
      <Options grid label={t('reveal.walkout')} value={walkout} onPick={setWalkout} options={WALKOUTS.map((id) => ({ id, label: walkoutName(id) }))} />
      <p class={styles.plan}>{t('reveal.plan', { fights: tn('common.fights', fightLimit(career)) })}</p>
    </Screen>
  );
}
