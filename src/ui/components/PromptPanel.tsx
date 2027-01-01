// PromptPanel.tsx — Loop 9.14: a decision, then a gesture (spec M9-C). The fight
// is paused while the player decides; the gesture is timed. Mount one per prompt
// (keyed by its index) so a choice never carries over to the next.

import { useState } from 'preact/hooks';
import { gestureEase, isStudied } from '../../career/prep';
import type { Tendency } from '../../career/identity';
import { actions } from '../../content';
import { actionById } from '../../engine';
import type { Fighter, FightEvent, PromptInput } from '../../engine/types';
import { actionChip } from '../../fight/chips';
import { qteSpec } from '../../fight/qte';
import { t, tn, type MessageKey } from '../../i18n';
import { actionName } from '../../i18n/content';
import { useCageStore } from '../../state/store';
import { GesturePad } from '../gestures/GesturePad';
import { ChoiceCard } from './ChoiceCard';
import { FightSheet, SheetFooter } from './FightSheet';
import styles from './FightSheet.module.css';

interface PromptPanelProps {
  /** The prompt as the engine posed it: unanswered, so `action` is the plan's. */
  prompt: Extract<FightEvent, { t: 'prompt' }>;
  player: Fighter;
  opponent: Fighter;
  boutSeed: string;
  /** M10: how well the camp studied this man, and what there was to see. */
  prep: number;
  tendencies: readonly Tendency[];
  /** M11: signature moves still unspent tonight. */
  signatureLeft: number;
  onResolve: (input: PromptInput) => void;
  onAuto: () => void;
  onSkip: () => void;
}

export function PromptPanel({
  prompt, player, opponent, boutSeed, prep, tendencies, signatureLeft, onResolve, onAuto, onSkip,
}: PromptPanelProps) {
  // Loop 9.16: decided once, when the action is picked, so marking the tip seen
  // cannot narrow the window under the player's thumb.
  const [chosen, setChosen] = useState<{ id: string; firstTime: boolean } | null>(null);
  const seenTips = useCageStore((s) => s.settings.seenTips);
  const markTipSeen = useCageStore((s) => s.markTipSeen);
  const situation = t(`prompts.situation.${prompt.situation}`);
  const studied = isStudied(prep, tendencies, prompt.situation);

  function choose(id: string) {
    // An action with nothing to execute resolves at the engine's own odds.
    const { gesture } = actionById(id);
    if (gesture === 'none') onResolve({ action: id, performance: 0 });
    else setChosen({ id, firstTime: !seenTips.includes(gesture) });
  }

  if (chosen !== null) {
    const { id, firstTime } = chosen;
    const action = actionById(id);
    const spec = qteSpec({
      action, player: player.attributes, opponent: opponent.attributes, self: prompt.self, firstTime,
      ease: gestureEase({ prep, tendencies, situation: prompt.situation, signature: action.signature !== undefined, player }),
      seed: `${boutSeed}:prompt:${prompt.index}`,
    });
    return (
      <FightSheet
        kind="gesture"
        label={t('prompts.sheet.gesture')}
        eyebrow={t('prompts.gesture.eyebrow', { round: prompt.round })}
        title={actionName(id)}
        promptIndex={prompt.index}
        round={prompt.round}
      >
        {/* Skip sits above the pad, away from a thumb that is tapping. */}
        <SheetFooter onSkip={onSkip} />
        {studied && <p class={styles.studied}>{t('prompts.studied')}</p>}
        <GesturePad
          spec={spec}
          autoFocus
          tip={firstTime ? t(`prompts.tips.${action.gesture}` as MessageKey) : undefined}
          onResolve={(performance) => {
            markTipSeen(action.gesture);
            onResolve({ action: id, performance });
          }}
        />
      </FightSheet>
    );
  }

  return (
    <FightSheet
      kind="prompt"
      label={t('prompts.sheet.prompt')}
      eyebrow={t('prompts.prompt.eyebrow', { round: prompt.round })}
      title={situation}
      promptIndex={prompt.index}
      round={prompt.round}
    >
      <div class={`${styles.cards} ${styles.rows}`}>
        {actions
          .filter((action) => action.situation === prompt.situation
            // A signature is only offered when the engine says it can answer.
            && (action.signature === undefined || (prompt.signature === true && action.id === player.signature)))
          .map((action) => (
            <ChoiceCard
              key={action.id}
              label={actionName(action.id)}
              consequence={actionChip(action)}
              recommended={action.signature !== undefined}
              flag={`${t('prompts.signature')} · ${tn('prompts.signature.left', signatureLeft)}`}
              onChoose={() => choose(action.id)}
            />
          ))}
      </div>
      <SheetFooter
        autoHint={t('prompts.prompt.autoHint', { action: actionName(prompt.action) })}
        onAuto={onAuto}
        onSkip={onSkip}
      />
    </FightSheet>
  );
}
