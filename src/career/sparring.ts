// sparring.ts — M10: the optional hard-sparring drill. It is fight night's own
// gestures against a training partner, so the first time a player meets a swipe
// can be here, where it costs a session and not a fight.

import { actions, balance } from '../content';
import type { ActionDef, Attributes, Fighter, PromptSituation } from '../engine/types';
import { qteSpec, type GestureSpec } from '../fight/qte';
import type { CareerState } from '../state/store';
import { careerRng } from './seed';

export interface DrillStep {
  situation: PromptSituation;
  action: ActionDef;
  spec: GestureSpec;
  /** The gesture has never been explained on this device. */
  firstTime: boolean;
}

const DRILL_SITUATIONS: readonly PromptSituation[] = [
  'feetOffence', 'feetDefence', 'takedownTheirs', 'groundTop', 'groundBottom', 'takedownYours',
];

/** A partner a shade below the player at everything: a drill, not an exam. */
function partnerAttributes(player: Fighter): Attributes {
  const out = { ...player.attributes };
  for (const key of Object.keys(out) as (keyof Attributes)[]) out[key] = Math.max(10, out[key] - 4);
  return out;
}

/** This week's drill. Every step uses a different gesture from the one before,
 *  so four steps show the whole set. */
export function sparringDrill(career: CareerState, seenTips: readonly string[]): DrillStep[] {
  const player = career.player;
  if (player === null) return [];
  const rng = careerRng(career.seed, 'drill', career.week);
  const opponent = partnerAttributes(player);
  const steps: DrillStep[] = [];
  const taught = new Set(seenTips);
  for (let i = 0; i < balance.camp.sparringPrompts; i++) {
    const last = steps[steps.length - 1]?.action.gesture;
    const pool = actions.filter(
      (action) => DRILL_SITUATIONS.includes(action.situation) && action.signature === undefined
        && action.gesture !== 'none' && action.gesture !== last,
    );
    const action = pool[Math.floor(rng.next() * pool.length)];
    const firstTime = !taught.has(action.gesture);
    steps.push({
      situation: action.situation,
      action,
      firstTime,
      spec: qteSpec({
        action, player: player.attributes, opponent,
        self: { stamina: 100 - i * 12, hurt: false, cut: 0 },
        firstTime,
        seed: `${career.seed}:drill:${career.week}:${i}`,
      }),
    });
    taught.add(action.gesture);
  }
  return steps;
}
