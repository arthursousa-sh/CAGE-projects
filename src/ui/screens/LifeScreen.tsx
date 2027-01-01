// LifeScreen.tsx — §16.3 row 8, rebuilt at M13: somebody wants a word. One event
// a week at most, one choice, and what came of it. The stories that run over
// several weeks (career/weekEvent.ts) have a face to them.

import { useEffect, useState } from 'preact/hooks';
import { castFace, CAST_SHIRTS, type CastRole } from '../../career/cast';
import { buildDailySetup } from '../../career/daily';
import { resolveLifeEventChoice } from '../../career/events';
import { drawWeekEvent, optionChip, type WeekEvent } from '../../career/weekEvent';
import { amateurMoments } from '../../content';
import { formatNumber, t, type MessageKey } from '../../i18n';
import type { LifeEventOption } from '../../state/schema';
import { useCageStore } from '../../state/store';
import { HUB_ROUTE } from '../../routes';
import { Button } from '../components/Button';
import { ChoiceCard } from '../components/ChoiceCard';
import { NextStep } from '../components/NextStep';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Portrait } from '../portrait/Portrait';
import { play } from '../sound/play';
import styles from './LifeScreen.module.css';

// §15.9's structural cut: the deck is authored text and is fetched, not bundled.
// One promise per page; a failed fetch stays failed, because the module map
// caches the rejection, which is why the retry below is a reload.
type Deck = typeof import('../../content/lifeDeck');
let deckRequest: Promise<Deck> | null = null;
export function preloadLifeDeck(): Promise<Deck> {
  return (deckRequest ??= import('../../content/lifeDeck'));
}

/** Who the story is about, when it is about somebody from the room. */
const STORY_FACE: Readonly<Record<string, CastRole>> = { veterano: 'veteran', promessa: 'rookie', treinador: 'coach' };

export function LifeScreen() {
  const career = useCageStore((s) => s.career);
  const setCareer = useCageStore((s) => s.setCareer);
  const [deck, setDeck] = useState<Deck | null | 'failed'>(null);
  // The answered event is held so its outcome can be read after the career has
  // already moved on and would draw nothing for this week.
  const [answered, setAnswered] = useState<{ from: WeekEvent; option: LifeEventOption } | null>(null);

  useEffect(() => {
    let live = true;
    preloadLifeDeck().then(
      (loaded) => { if (live) setDeck(loaded); },
      () => { if (live) setDeck('failed'); },
    );
    return () => { live = false; };
  }, []);

  if (!career.player) return null;

  const loaded = deck === 'failed' ? null : deck;
  // The date's own order. `drawWeekEvent` uses it for a daily run and for
  // nothing else, so this screen does not have to know which one it is in.
  const order = loaded ? buildDailySetup(career.seed, amateurMoments, loaded.lifeEvents).eventDeckOrder : undefined;
  const drawn = answered?.from ?? (loaded ? drawWeekEvent(career, loaded.lifeEvents, loaded.eventChains, order) : null);
  const who = drawn?.chain ? STORY_FACE[drawn.chain] : undefined;

  function choose(from: WeekEvent, option: LifeEventOption) {
    play('card');
    // One write: the effects, the week it was answered in and the seen-list.
    setCareer(resolveLifeEventChoice(career, option, { eventId: from.event.id, chain: from.chain }));
    setAnswered({ from, option });
    window.scrollTo(0, 0);
  }

  return (
    <Screen
      register="file"
      id="life-screen"
      eyebrow={t('life.eyebrow', { week: formatNumber(career.week + 1) })}
      title={answered ? t('life.outcome.title') : t('life.title')}
      back={{ href: HUB_ROUTE, label: t('life.back') }}
      action={answered || (loaded && !drawn) ? <NextStep /> : undefined}
    >
      {deck === 'failed' ? (
        <Sheet>
          <p>{t('life.failed')}</p>
          <Button variant="primary" onClick={() => window.location.reload()}>{t('app.error.retry')}</Button>
        </Sheet>
      ) : !loaded ? (
        <p aria-live="polite">{t('app.loading.line')}</p>
      ) : !drawn ? (
        <p class={styles.prompt}>{t('life.quiet')}</p>
      ) : (
        <>
          <div class={`${styles.scene}${who ? ` ${styles.withFace}` : ''}`}>
            {who && <Portrait face={castFace(career, who)} shirt={CAST_SHIRTS[who]} size="96px" crop="bust" />}
            <div>
              {drawn.chain && <p class={styles.story}>{t('life.story', { name: t(`life.chain.${drawn.chain}` as MessageKey) })}</p>}
              <p class={styles.prompt}>{drawn.event.prompt}</p>
            </div>
          </div>
          {answered ? (
            <Sheet variant="carbon" title={answered.option.label}>
              <p class={styles.outcome}>{answered.option.text}</p>
              <p class={styles.effect}>{optionChip(answered.option)}</p>
            </Sheet>
          ) : (
            <div class={styles.options}>
              {drawn.event.options.map((option) => (
                <ChoiceCard key={option.id} label={option.label} consequence={optionChip(option)} onChoose={() => choose(drawn, option)} />
              ))}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
