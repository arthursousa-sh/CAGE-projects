// NewRunScreen.tsx — §16.3 row 2: how long, and who. Three ways in, and the two
// that deal a fighter show him before anything is committed.

import { useState } from 'preact/hooks';
import { dailyOrigin, todayDateString } from '../../career/daily';
import { CAREER_LENGTHS, lengthOf, type CareerLength } from '../../career/length';
import { rollRandomOrigin } from '../../career/origin';
import { autoPersona, NATIONALITIES, openCareer, styleFromOrigin } from '../../career/persona';
import { originRng, rollCareerSeed } from '../../career/seed';
import { amateurMoments } from '../../content';
import { mulberry32, seedFromString } from '../../engine';
import { formatDate, formatNumber, t, tn } from '../../i18n';
import { navigate } from '../../router';
import { HUB_ROUTE, TITLE_ROUTE } from '../../routes';
import { useCageStore, type CareerState } from '../../state/store';
import { faceFromSeed, serializeFaceCode } from '../portrait/faceCode';
import { play } from '../sound/play';
import { Button } from '../components/Button';
import { LinkButton } from '../components/LinkButton';
import { Screen } from '../components/Screen';
import { Segmented } from '../components/Segmented';
import { Sheet } from '../components/Sheet';
import { RevealScreen } from './RevealScreen';
import styles from './NewRunScreen.module.css';

/** Timed in a browser at the pace of somebody reading everything: 24.5 and 53.8
 *  minutes for the first two, and the third worked out from them. Spec §6 M12
 *  aimed for 20, 40 and 75; the screen promises what was measured. */
const MINUTES: Record<CareerLength, number> = { short: 25, standard: 50, long: 90 };

/** A whole fighter from one seed: what "Sortear" deals, and what today deals. */
export function dealtCareer(seed: string, daily: boolean, length: CareerLength): CareerState {
  const rng = originRng(seed);
  const origin = daily ? dailyOrigin(seed, amateurMoments) : rollRandomOrigin(amateurMoments, rng);
  const face = serializeFaceCode(faceFromSeed(rng));
  const pick = mulberry32(seedFromString(`${seed}:nationality`));
  const nationality = NATIONALITIES[Math.floor(pick.next() * NATIONALITIES.length)];
  return openCareer({ seed, origin, face, persona: autoPersona(seed, styleFromOrigin(origin), nationality), length });
}

export function NewRunScreen() {
  const setCareer = useCageStore((s) => s.setCareer);
  const running = useCageStore((s) => s.career.player !== null && !s.career.retired);
  const length = useCageStore((s) => s.draftLength);
  const setLength = useCageStore((s) => s.setDraftLength);
  const [dealt, setDealt] = useState<{ career: CareerState; daily: boolean } | null>(null);

  const deal = (daily: boolean) => {
    play('card');
    setDealt({ career: dealtCareer(daily ? todayDateString() : rollCareerSeed(), daily, daily ? 'short' : length), daily });
  };

  if (dealt) {
    return (
      <RevealScreen
        key={dealt.career.seed}
        career={dealt.career}
        title={t(dealt.daily ? 'reveal.title.daily' : 'reveal.title.rolled')}
        onBegin={(career) => { setCareer(career); navigate(HUB_ROUTE); }}
        again={dealt.daily ? undefined : { label: t('reveal.again'), onClick: () => deal(false) }}
        back={{ label: t('newrun.eyebrow'), onClick: () => setDealt(null) }}
      />
    );
  }

  return (
    <Screen
      register="file" id="new-run-screen" eyebrow={t('newrun.eyebrow')} title={t('newrun.title')}
      back={{ href: TITLE_ROUTE, label: t('newrun.back') }}
    >
      {running && <p class={styles.replace}>{t('newrun.replace')}</p>}

      <section class={styles.length}>
        <h2>{t('newrun.length')}</h2>
        <Segmented
          label={t('newrun.length')} value={length} onPick={setLength}
          options={CAREER_LENGTHS.map((id) => ({ id, label: t(`newrun.length.${id}`) }))}
        />
        <p class={styles.hint} aria-live="polite">
          {t('newrun.length.hint', { fights: tn('common.fights', lengthOf(length).fights), minutes: formatNumber(MINUTES[length]) })}
        </p>
      </section>

      <Sheet title={t('newrun.full.title')}>
        <p class={styles.body}>{t('newrun.full.body')}</p>
        <LinkButton to="/chargen" variant="primary" block>{t('newrun.full.cta')}</LinkButton>
      </Sheet>
      <Sheet title={t('newrun.skip.title')}>
        <p class={styles.body}>{t('newrun.skip.body')}</p>
        <Button block onClick={() => deal(false)} data-deal="random">{t('newrun.skip.cta')}</Button>
      </Sheet>
      <Sheet variant="carbon" title={t('newrun.daily.title')} caption={formatDate(todayDateString())}>
        <p class={styles.body}>{t('newrun.daily.body')}</p>
        <Button block onClick={() => deal(true)} data-deal="daily">{t('newrun.daily.cta')}</Button>
      </Sheet>
    </Screen>
  );
}
