// FightScreen.tsx — fight night: the bout the career booked, replayed from its
// event log at a readable pace (DESIGN.md §6.7, §16.6).
//
// Three rules hold this screen together:
//
//   1. The saved bout is the ONLY copy of the player's choices. Every one is
//      written the moment it is made and the fight is re-simulated from the
//      save, so what is on screen and what a reload resumes cannot disagree.
//   2. Re-running with one more input reproduces the same events up to that
//      choice and diverges after it, so a choice never rewrites what has been
//      watched (career/bout.ts).
//   3. Everything shown is derived from the revealed prefix of the log
//      (fight/hud.ts), never counted alongside it.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { boutSeedFor, buildAftermath, runBooked, type ActiveBout } from '../../career/bout';
import { castFace } from '../../career/cast';
import { tendenciesFor } from '../../career/identity';
import { headlineFrom, withLedger } from '../../career/ledger';
import { opponentStreamIndex, type Booking } from '../../career/offers';
import { planOptions } from '../../career/plans';
import { nextPlan, plansAt } from '../../career/prep';
import { careerRng } from '../../career/seed';
import { cornerCoach } from '../../career/staff';
import { balance, judges } from '../../content';
import { loadNarration } from '../../content/narration';
import { computePillars, defaultPlanFor, effectiveTactic, planById, planIdAt, roundsFor } from '../../engine';
import type { Fighter, FightEvent, FightResult, GamePlanId, PromptInput, TacticId } from '../../engine/types';
import { broadcastFor } from '../../fight/broadcast';
import { beatIntervalFor, deriveCornerSituation, deriveHudState, healthTone } from '../../fight/hud';
import { impactOf } from '../../fight/impact';
import {
  cutLevelAt, pendingCorner, pendingPlan, pendingPrompt, skipToEnd, watchedRounds,
  withAutoCorner, withAutoPrompt, withCutWork, withPlan, withPromptAnswer, withTactic,
} from '../../fight/pending';
import { resumeBeat } from '../../fight/resume';
import { t, tn } from '../../i18n';
import { billingName, methodName } from '../../i18n/content';
import { extractBeats } from '../../narration/beats';
import { cornerAdvice } from '../../narration/corner';
import { narrateBeats } from '../../narration/select';
import type { NarrationLine } from '../../narration/types';
import { navigate } from '../../router';
import { HUB_ROUTE } from '../../routes';
import { SPEED_FACTOR } from '../../state/settings';
import { useCageStore, type CareerState } from '../../state/store';
import { Button } from '../components/Button';
import { CommentaryFeed, type FeedLine } from '../components/CommentaryFeed';
import { CornerPanel } from '../components/CornerPanel';
import { FightStage } from '../components/FightStage';
import { LinkButton } from '../components/LinkButton';
import { PlanPicker } from '../components/PlanPicker';
import { Plate } from '../components/Plate';
import { PlayByPlay } from '../components/PlayByPlay';
import { PromptPanel } from '../components/PromptPanel';
import { Scorecard } from '../components/Scorecard';
import { Screen } from '../components/Screen';
import { TaleOfTheTape } from '../components/TaleOfTheTape';
import { Walkout } from '../components/Walkout';
import { damageFor, expressionFor, type Ending, type SideReading } from '../portrait/condition';
import { faceWear } from '../portrait/wear';
import { prefersReducedMotion } from '../prefs';
import { callFor, soundsFor } from '../sound/calls';
import { crowd, play } from '../sound/play';
import styles from './FightScreen.module.css';

function resultTitle(result: FightResult, a: Fighter, b: Fighter): string {
  if (!result.winnerId) return t('fight.draw');
  return t('fight.wins', { name: result.winnerId === a.id ? a.name : b.name, method: methodName(result.method) });
}

/** How the night ended for one of them, for his face. */
function endingFor(result: FightResult, id: string): Ending {
  if (result.winnerId === null) return 'drew';
  if (result.winnerId === id) return 'won';
  if (result.method === 'KO' || result.method === 'TKO') return 'stopped';
  return result.method === 'SUB' ? 'tapped' : 'lost';
}

/** How long after the screen changes a tap, or a key, still belongs to what was
 *  there before. */
const TAP_SETTLE_MS = 450;
const KEY_SETTLE_MS = 600;

export function FightScreen() {
  const career = useCageStore((state) => state.career);
  const { player, activeBout, booking } = career;
  // `resolveRoute` never sends a player here without a bout. The branch is the
  // type narrowing, and the honest answer if the screen is rendered directly.
  if (!player || !activeBout || !booking) {
    return (
      <Screen register="broadcast" id="fight-screen" title={t('fight.title')}>
        <Plate eyebrow={t('fight.empty.eyebrow')} title={t('fight.empty.title')}>
          <p>{t('fight.empty.body')}</p>
          <LinkButton to={HUB_ROUTE} variant="primary">{t('common.backToFile')}</LinkButton>
        </Plate>
      </Screen>
    );
  }
  return <Bout career={career} player={player} bout={activeBout} booking={booking} />;
}

interface BoutProps {
  career: CareerState;
  player: Fighter;
  bout: ActiveBout;
  booking: Booking;
}

/** Split from `FightScreen` so every hook below can assume a bout exists. */
function Bout({ career, player, bout, booking }: BoutProps) {
  const updateCareer = useCageStore((state) => state.updateCareer);
  const setCareer = useCageStore((state) => state.setCareer);
  const setLastAftermath = useCageStore((state) => state.setLastAftermath);
  const { offer, prep } = booking;
  const opponent = offer.opponent;
  const rounds = roundsFor(bout.tier);
  const boutSeed = boutSeedFor(career.seed, bout.index);

  // A resumed bout skips the walkout: it already happened. A bout with no game
  // plan yet has not started.
  const [showWalkout, setShowWalkout] = useState(
    () => pendingPlan(bout) && bout.roundsRevealed === 0 && !prefersReducedMotion(),
  );
  // Commentary off is §16.6's degraded path chosen on purpose: "commentary off,
  // tape on". Read once: settings cannot be reached from inside a bout.
  const [commentaryOn] = useState(() => useCageStore.getState().settings.commentary);
  const speedFactor = useCageStore((s) => SPEED_FACTOR[s.settings.speed]);
  const [tapeOpen, setTapeOpen] = useState(!commentaryOn);
  const reduceMotion = useMemo(() => prefersReducedMotion(), []);

  // 'loading' is a third state and not "no pool": the beat clock waits on it.
  const [pool, setPool] = useState<readonly NarrationLine[] | null>(null);
  const [narrationState, setNarrationState] = useState<'loading' | 'ready' | 'failed'>(commentaryOn ? 'loading' : 'failed');
  useEffect(() => {
    if (!commentaryOn) return;
    let live = true;
    loadNarration().then(
      (lines) => { if (live) { setPool(lines); setNarrationState('ready'); } },
      () => { if (live) { setNarrationState('failed'); setTapeOpen(true); } },
    );
    return () => { live = false; };
  }, []);

  // The room is loud for as long as this screen is.
  useEffect(() => {
    crowd(true);
    return () => crowd(false);
  }, []);

  const result: FightResult = useMemo(
    () => runBooked(career)!.result,
    [career.seed, booking, player, bout.index, bout.plans, bout.tactics, bout.cutWork, bout.prompts],
  );
  const beats = useMemo(() => extractBeats(result, bout.tier), [result, bout.tier]);

  // Playback is paced in BEATS; the event cursor is derived from this one, so
  // everything that belongs to a beat appears with it. `how` is what decides
  // whether the beat may shake the screen: only one the player saw arrive.
  const [cursor, setCursor] = useState<{ at: number; how: 'resumed' | 'played' | 'skipped' }>(
    () => ({ at: resumeBeat(beats, bout, result.events), how: 'resumed' }),
  );
  const revealedBeats = cursor.at;
  const [playing, setPlaying] = useState(true);
  const done = revealedBeats >= beats.length;
  const eventsThrough = (count: number) => (
    count >= beats.length ? result.events.length : count <= 0 ? 0 : beats[count - 1].throughEvent + 1
  );
  const revealCount = eventsThrough(revealedBeats);

  const narration = useMemo(() => {
    const broadcast = broadcastFor(career);
    return pool && broadcast ? narrateBeats(beats, pool, broadcast) : null;
  }, [beats, pool]);
  const feedLines: FeedLine[] = useMemo(
    () => (narration ?? []).slice(0, revealedBeats).map((line) => ({
      id: `${line.beatIndex}:${line.lineId}`, voice: line.voice, text: line.text,
    })),
    [narration, revealedBeats],
  );

  /** One change to the saved bout, read from the store so two writes in one
   *  frame cannot overwrite each other. */
  function record(change: (current: ActiveBout) => ActiveBout) {
    const current = useCageStore.getState().career.activeBout;
    if (!current) return;
    const next = change(current);
    if (next !== current) updateCareer({ activeBout: next });
  }

  const watched = watchedRounds(beats, revealedBeats, result.endRound);
  useEffect(() => {
    if (watched > bout.roundsRevealed) record((current) => ({ ...current, roundsRevealed: watched }));
  }, [watched]);

  // --- what the fight is waiting on, one thing at a time
  const planPending = pendingPlan(bout) && !done;
  const cornerRound = planPending ? null : pendingCorner(result.events, revealCount, bout, rounds);
  const promptIndex = planPending || cornerRound !== null || revealedBeats === 0
    ? null
    : pendingPrompt(beats, revealedBeats - 1, result.events, bout);
  const prompt = result.events.find(
    (event): event is Extract<FightEvent, { t: 'prompt' }> => event.t === 'prompt' && event.index === promptIndex,
  );
  const waiting = planPending || cornerRound !== null || prompt !== undefined;
  const sheetOpen = waiting && !showWalkout;

  // --- what the two of them look like by now
  const hud = useMemo(() => deriveHudState(result.events, revealCount, player.id, opponent.id), [result, revealCount]);
  const wear = useMemo(() => faceWear(player, player.record, career.fightHistory), []);
  const sideA: SideReading = {
    health: hud.healthA, stamina: hud.staminaA, rocked: hud.rockedA, cut: cutLevelAt(result.events, revealCount, player.id),
  };
  const sideB: SideReading = {
    health: hud.healthB, stamina: hud.staminaB, rocked: hud.rockedB, cut: cutLevelAt(result.events, revealCount, opponent.id),
  };

  // --- what just happened
  const live = cursor.how === 'played';
  const impact = live ? impactOf(result.events, eventsThrough(revealedBeats - 1), revealCount, player.id) : null;
  useEffect(() => {
    if (cursor.how === 'resumed') return;
    if (done) {
      play('bells');
      play(result.winnerId === player.id ? 'roar' : 'cheer');
    } else {
      for (const name of soundsFor(impact)) play(name);
    }
  }, [cursor]);

  const round = revealedBeats === 0 ? 1 : beats[Math.min(revealedBeats, beats.length) - 1].round;
  const opensRound = live && revealedBeats > 1 && !done && beats[revealedBeats - 2].round < round;
  const shout = opensRound ? t('fight.round', { n: round }) : done ? null : callFor(impact);
  const clock = done ? methodName(result.method) : t('fight.clock', { n: round, total: rounds });

  // --- the corner
  const coach = cornerCoach(career);
  const scout = () => careerRng(`${career.seed}:scout`, 'opponent', opponentStreamIndex(career.slate, offer.slot));
  const plans = useMemo(() => planOptions(player, opponent, scout(), prep), [booking, player]);
  const tendencies = useMemo(() => tendenciesFor(opponent, player.attributes.fightIQ, scout()), [booking, player]);
  const defaultPlan: GamePlanId = defaultPlanFor(player.archetype);
  const advice = useMemo(() => {
    if (cornerRound === null || !coach) return null;
    return cornerAdvice({
      pool: pool ?? [],
      temperament: coach.temperament,
      acuity: coach.acuity,
      fightIQ: player.attributes.fightIQ,
      situation: deriveCornerSituation(result.events, revealCount, player.id, opponent.id, cornerRound, rounds),
      boutSeed,
    });
  }, [cornerRound, pool, result, revealCount]);
  const cornerPlan = cornerRound === null ? defaultPlan : planIdAt(bout.plans, cornerRound, player.archetype);
  const autoTactic: TacticId = advice?.recommended
    ?? effectiveTactic({}, player.id, cornerRound ?? 1, planById(cornerPlan));
  const signatureLeft = balance.signatureUses - result.events.filter(
    (event) => event.t === 'prompt' && event.index < (prompt?.index ?? 0) && event.action === player.signature,
  ).length;

  function advance() {
    setCursor((current) => (current.at >= beats.length ? current : { at: current.at + 1, how: 'played' }));
  }

  /** A decision was made: save it and show what came of it at once. */
  function settlePrompt(change: (current: ActiveBout) => ActiveBout) {
    record(change);
    advance();
  }

  function skip() {
    record((current) => skipToEnd(current, result.events, defaultPlan));
    setCursor({ at: beats.length, how: 'skipped' });
  }

  /** The night is over: file it, once, and hand the player to what it cost. */
  function finishBout() {
    const filed = withLedger(result, {
      opponent, headline: narration ? headlineFrom(beats, narration) : '',
    });
    const { career: after, report } = buildAftermath(
      { career, player, opponent, result: filed, offer, index: bout.index }, balance,
    );
    setLastAftermath(report);
    setCareer(after);
    navigate('/aftermath');
  }

  // The interval belongs to the line on screen, not the one about to arrive:
  // how long this one needs before the next may replace it.
  const currentInterval = beatIntervalFor(feedLines[feedLines.length - 1]?.text) * speedFactor;
  const frameRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const accumulatorRef = useRef(0);
  useEffect(() => {
    if (showWalkout || !playing || done || waiting || narrationState === 'loading') return;
    function tick(ts: number) {
      if (lastTsRef.current === null) lastTsRef.current = ts;
      accumulatorRef.current += ts - lastTsRef.current;
      lastTsRef.current = ts;
      // One beat per interval, never a batch: a skipped beat is a line nobody read.
      if (accumulatorRef.current >= currentInterval) {
        accumulatorRef.current = 0;
        advance();
      }
      frameRef.current = requestAnimationFrame(tick);
    }
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastTsRef.current = null;
    };
  }, [showWalkout, playing, done, waiting, currentInterval, beats.length, narrationState]);

  // A decision takes the bottom of the screen: bring the two of them above it.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sheetOpen) stageRef.current?.scrollIntoView({ block: 'start' });
  }, [sheetOpen, promptIndex, cornerRound]);

  // What is under the thumb just changed. A thumb still hammering when a gesture
  // resolves must not pause the fight or skip it, and the tap that ends the
  // walkout must not choose the plan.
  const changedAtRef = useRef(-Infinity);
  const settling = (ms: number) => performance.now() - changedAtRef.current < ms;
  useLayoutEffect(() => { changedAtRef.current = performance.now(); }, [showWalkout, sheetOpen, promptIndex, cornerRound, done]);
  useEffect(() => {
    const guard = (event: MouseEvent) => {
      if (!settling(TAP_SETTLE_MS)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('click', guard, true);
    return () => window.removeEventListener('click', guard, true);
  }, []);

  // §16.6: space toggles, the right arrow advances one beat. Off while a panel
  // is open or a control has the focus, because space activates a button.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== ' ' && event.key !== 'ArrowRight') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, summary, [tabindex]')) return;
      if (done || waiting || event.repeat || settling(KEY_SETTLE_MS)) return;
      event.preventDefault();
      if (event.key === ' ') setPlaying((on) => !on);
      else advance();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pillarsA = useMemo(() => computePillars(player.attributes), [player]);
  const pillarsB = useMemo(() => computePillars(opponent.attributes), [opponent]);

  return (
    <Screen
      register="broadcast"
      id="fight-screen"
      action={sheetOpen ? undefined : done ? (
        // No back path by design (§16.3): the way out of a bout is its result.
        <Button variant="primary" block onClick={finishBout} data-result>{t('fight.result')}</Button>
      ) : (
        <div class={styles.controls}>
          <Button variant="primary" block onClick={() => setPlaying((on) => !on)}>{playing ? t('fight.pause') : t('fight.play')}</Button>
          <Button block onClick={skip}>{t('fight.skip')}</Button>
        </div>
      )}
    >
      <div>
        <h1 class="sr-only">{t('fight.eyebrow', { a: player.name, b: opponent.name })}</h1>

        {showWalkout && (
          <Walkout
            fighterA={player} fighterB={opponent} wear={wear}
            billing={billingName(offer)} rounds={tn('camp.week.rounds', rounds)}
            onDone={() => setShowWalkout(false)}
          />
        )}

        <div ref={stageRef} class={styles.stage}>
          <FightStage
            a={{
              fighter: player, health: hud.healthA, stamina: hud.staminaA, healthTone: healthTone(hud.healthA), wear,
              damage: damageFor(sideA), expression: expressionFor(sideA, sideB, done ? endingFor(result, player.id) : null),
            }}
            b={{
              fighter: opponent, health: hud.healthB, stamina: hud.staminaB, healthTone: healthTone(hud.healthB),
              damage: damageFor(sideB), expression: expressionFor(sideB, sideA, done ? endingFor(result, opponent.id) : null),
            }}
            clock={clock} impact={impact} beat={revealedBeats} call={shout} small={sheetOpen && !planPending}
          />

          {/* While a decision waits, the line that set it up is shown whole.
              Absent only when the pool failed to load or was turned off: the tape
              below is then open, and is what tells the story. */}
          {narration && (
            <CommentaryFeed lines={sheetOpen ? feedLines.slice(-1) : feedLines} reduceMotion={reduceMotion || sheetOpen} compact={sheetOpen} />
          )}
        </div>

        {done && (
          <div class={styles.verdict} role="status">
            <p class={styles.verdictTitle}>{resultTitle(result, player, opponent)}</p>
            <p>{t('fight.round', { n: result.endRound })}</p>
          </div>
        )}

        <Scorecard scorecards={result.scorecards} judges={judges} roundsScored={hud.roundsScored} />

        <details class={styles.tape} hidden={sheetOpen && !tapeOpen} open={tapeOpen} onToggle={(event) => setTapeOpen((event.currentTarget as HTMLDetailsElement).open)}>
          <summary class={styles.tapeSummary}>{t('fight.tape')}</summary>
          <PlayByPlay
            events={result.events} revealCount={revealCount}
            fighterNames={{ [player.id]: player.name, [opponent.id]: opponent.name }}
            cornerOf={{ [player.id]: 'red', [opponent.id]: 'blue' }}
          />
        </details>

        <details class={styles.tape} hidden={sheetOpen}>
          <summary class={styles.tapeSummary}>{t('fight.tape.title')}</summary>
          <TaleOfTheTape fighterA={player} fighterB={opponent} pillarsA={pillarsA} pillarsB={pillarsB} />
        </details>

        {/* Room to scroll everything clear of the sheet. */}
        {sheetOpen && <div class={styles.sheetSpacer} aria-hidden="true" />}

        {sheetOpen && planPending && (
          <PlanPicker
            options={plans} defaultPlan={defaultPlan} locked={nextPlan(prep)}
            onChoose={(plan) => { play('bell'); record((current) => withPlan(current, 1, plan)); }}
            onSkip={skip}
          />
        )}

        {sheetOpen && prompt && (
          <PromptPanel
            key={prompt.index}
            prompt={prompt} player={player} opponent={opponent} boutSeed={boutSeed}
            prep={prep} tendencies={tendencies} signatureLeft={signatureLeft}
            onResolve={(input: PromptInput) => settlePrompt((current) => withPromptAnswer(current, prompt.index, input))}
            onAuto={() => settlePrompt((current) => withAutoPrompt(current, prompt.index))}
            onSkip={skip}
          />
        )}

        {sheetOpen && cornerRound !== null && (
          <CornerPanel
            key={cornerRound}
            fighterName={player.name} round={cornerRound} advice={advice}
            coachName={coach?.name} coachFace={coach ? castFace(career, 'coach') : undefined}
            cutLevel={sideA.cut} plan={cornerPlan} plans={plansAt(prep)} autoTactic={autoTactic}
            onTactic={(tactic) => record((current) => withTactic(current, cornerRound, tactic, sideA.cut))}
            onWorkCut={() => record((current) => withCutWork(current, cornerRound))}
            onPlan={(plan) => record((current) => withPlan(current, cornerRound, plan))}
            onAuto={() => record((current) => withAutoCorner(current, cornerRound, autoTactic))}
            onSkip={skip}
          />
        )}
      </div>
    </Screen>
  );
}
