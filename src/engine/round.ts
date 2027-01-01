// Round tick resolution: stamina feedback (§6.3), striking and position
// exchanges (§6.1-6.2), and damage/finish rolls (§6.4). Everything routes
// through the one logistic dial (rng.ts's rollLogistic) — no special-cased
// scripting, per DESIGN.md's "do NOT roll for KO directly" rule.

import type { Attributes } from './types';
import type { RNG } from './rng';
import { rollLogistic } from './rng';

const MAX_STAMINA = 100;

export interface StaminaBalance {
  staminaDrainBase: number;
  cardioDrainScale: number;
}

export function staminaDrainPerTick(cardio: number, balance: StaminaBalance): number {
  return balance.staminaDrainBase * (1 - balance.cardioDrainScale * (cardio / 100));
}

// extraDrain folds in a tactic's stamina cost (e.g. pressPace, §6.7) — added
// on top of the base cardio-scaled drain, resolved by the caller so this
// function stays tactic-agnostic.
export function tickStamina(stamina: number, cardio: number, balance: StaminaBalance, extraDrain = 0): number {
  const drained = stamina - staminaDrainPerTick(cardio, balance) - extraDrain;
  return Math.max(0, Math.min(MAX_STAMINA, drained));
}

// Multiplier applied to accuracy / takedown defense / effective chin.
export function staminaFactor(stamina: number): number {
  return stamina / MAX_STAMINA;
}

// Runs the tick loop for a fighter of fixed cardio, starting at full stamina.
export function simulateStaminaCurve(cardio: number, balance: StaminaBalance, ticks: number): number[] {
  const curve: number[] = [];
  let stamina = MAX_STAMINA;
  for (let i = 0; i < ticks; i++) {
    stamina = tickStamina(stamina, cardio, balance);
    curve.push(stamina);
  }
  return curve;
}

// --- Pillars (§4.1) — derived, never stored. ---

export interface Pillars {
  striking: number;
  grappling: number;
  durability: number;
  mind: number;
}

export function computePillars(attributes: Attributes): Pillars {
  return {
    striking: (attributes.power + attributes.technique + attributes.speed) / 3,
    grappling: (attributes.wrestling + attributes.groundControl) / 2,
    durability: (attributes.chin + attributes.cardio) / 2,
    mind: attributes.fightIQ,
  };
}

// M10: the two halves of grappling pull apart once a camp can train them one at
// a time. Shooting and sprawling lean on wrestling; holding, escaping and
// submitting lean on ground control. The pillar stays their plain average.
const LEAN = 0.7;

export function takedownSkill(attributes: Attributes): number {
  return attributes.wrestling * LEAN + attributes.groundControl * (1 - LEAN);
}

export function groundSkill(attributes: Attributes): number {
  return attributes.groundControl * LEAN + attributes.wrestling * (1 - LEAN);
}

// --- Striking (§6.1-6.2) ---

// Whether a strike attempt lands: striking pillar vs striking pillar,
// each scaled by the fighter's current stamina (§6.3 — stamina multiplies
// accuracy and takedown defense).
export function resolveStrike(
  attackerStriking: number,
  attackerStamina: number,
  defenderStriking: number,
  defenderStamina: number,
  k: number,
  rng: RNG,
): boolean {
  const effectiveAttack = attackerStriking * staminaFactor(attackerStamina);
  const effectiveDefense = defenderStriking * staminaFactor(defenderStamina);
  return rollLogistic(effectiveAttack, effectiveDefense, k, rng);
}

export interface DamageBalance {
  baseStrikeDamage: number;
  /** Power at which a strike does exactly `baseStrikeDamage * power / 100`. */
  powerPivot: number;
  /** How hard power pays off away from the pivot: 1 is linear, lower is flatter. */
  powerCurve: number;
  /** The chin that takes a strike at face value, and what each point off it is worth. */
  chinPivot: number;
  chinToughness: number;
}

// §6.3's damage, reshaped at M10. It was linear in power and blind to the chin,
// which held while every fighter was an archetype. Once training could take one
// attribute to 100, power alone won careers and a trained chin changed nothing.
// Both curves pass through the archetypes' own values, so the M1 lab results
// they were tuned on do not move.
export function effectivePower(power: number, balance: DamageBalance): number {
  return balance.powerPivot * (Math.max(0, power) / balance.powerPivot) ** balance.powerCurve;
}

export function strikeDamage(power: number, defenderChin: number, balance: DamageBalance): number {
  const give = Math.max(0.5, 1 + (balance.chinToughness * (balance.chinPivot - defenderChin)) / 100);
  return balance.baseStrikeDamage * (effectivePower(power, balance) / 100) * give;
}

// --- Position (§6.2) ---

// A position-change attempt (e.g. a takedown): grappling pillar vs
// grappling pillar, stamina-scaled the same way as striking.
export function resolvePositionChange(
  attackerGrappling: number,
  attackerStamina: number,
  defenderGrappling: number,
  defenderStamina: number,
  k: number,
  rng: RNG,
): boolean {
  const effectiveAttack = attackerGrappling * staminaFactor(attackerStamina);
  const effectiveDefense = defenderGrappling * staminaFactor(defenderStamina);
  return rollLogistic(effectiveAttack, effectiveDefense, k, rng);
}

// --- Damage and finishes (§6.4 — do NOT roll for KO directly) ---

// Already folds in accumulated damage, current stamina, and the weight-cut
// penalty (cutPenalty <= 1, from weightcut.ts — Loop 1.6; pass 1 until then).
export function effectiveChin(
  chin: number,
  health: number,
  maxHealth: number,
  stamina: number,
  cutPenalty: number,
): number {
  return chin * (health / maxHealth) * staminaFactor(stamina) * cutPenalty;
}

// Per-landed-strike KO/TKO roll: power vs the defender's effectiveChin,
// through the shared logistic form at kFinish. Submissions reuse this same
// form on the grappling delta (attacker's grappling vs the defender's
// stamina-scaled ground defense), gated by dominant position at the
// call site — no separate finish function needed.
export function rollFinish(attackValue: number, effectiveDefense: number, kFinish: number, rng: RNG): boolean {
  return rollLogistic(attackValue, effectiveDefense, kFinish, rng);
}
