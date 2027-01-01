// persist.ts — versioned localStorage save/load (DESIGN.md §11). Saving is
// convenience, never a hard dependency: a corrupt or missing save must fall
// back to a clean restart, never throw.

import { autoPersona, isStyle } from '../career/persona';
import type { Fighter } from '../engine/types';
import { CareerStateSchema } from './schema';
import { initialCareerState, type CareerState } from './store';

const STORAGE_KEY = 'cage:save';
// Loop 6.4: Fighter gained a required `face` field. A v1 envelope has no such
// field on its saved player/opponent, and CareerStateSchema now requires it, so a
// v1 save would fail validation anyway — bumping the version makes that a clean,
// intentional "discard and restart" instead of a schema-validation surprise
// (§14 accepts losing a save costs one session).
// Loop 7.1: CareerState gained a required `seed` (§16.2). A v2 envelope has
// none, so it would fail validation anyway — the bump makes that an intentional
// "discard and restart" rather than a schema surprise, and `status: 'discarded'`
// now lets the caller say so out loud instead of silently starting over.
// Loop 7.4: `record` moved from CareerState onto Fighter (§16.5). A v3 envelope
// has it in the old place, so the new FighterSchema rejects it and the old
// CareerStateSchema field is gone — the bump makes that an intentional discard
// rather than a schema surprise, same as the two bumps above.
// Loop 7.6: `nickname` joins Fighter as a required (nullable) field, so a v4
// envelope's player fails FighterSchema. Same intentional discard as above.
// Loop 7.7: FaceCode went 9 slots to 12, and `build` was inserted at index 1.
// `face` is still just a string to the schema, so a v5 save would LOAD — and
// silently decode to a different face, because every slot after `skin` has
// shifted one place. A wrong face is worse than a discarded one: the player
// would think the editor lied to them. Hence the bump.
// Loop 7.8: CareerState gained a required `gymId` (§16.8). A v6 envelope has
// none, so it fails validation — the bump makes that an intentional discard.
// Loop 7.9: CareerState gained required `coach` and `currentGym` (§16.8). Both
// are nullable, so a v7 envelope missing them would FAIL validation rather than
// load — Zod treats a missing key as undefined, not null. The bump makes the
// discard intentional rather than a schema surprise, same as every bump above.
// Loop 7.16: CareerState gained a required (nullable) `activeBout` (§16.2). A
// v8 envelope has no such key, and Zod reads a missing key as undefined rather
// than null, so it would fail validation. The bump makes that an intentional
// discard rather than a schema surprise, same as every bump above.
// Loop 7.17: FightSummary gained the four ledger fields (§16.5). A v9 envelope's
// summaries have none of them, so FightSummarySchema rejects them — and a
// silently emptied ledger would be worse than a discarded save, since the
// player would think the careers they remember never happened.
// Loop 9.12: ActiveBout gained tier, plans, cutWork and autoPrompts. A v10 bout
// lacks them, and backfilling a guess would resume a different fight. Nothing
// else about the career changed, so a v10 envelope still loads: its bout is
// dropped (a bout is the only thing that cannot be rebuilt) and everything the
// player earned — ledger, record, purse, gym — survives. Discarding the whole
// career to fix one bout is the cost every bump above argued against.
// M16 (spec §7): from here on a save MIGRATES. Everything M10-M13 added to the
// career has a default in `CareerStateSchema`, so a version bump only needs a
// step below for what a default cannot express.
const SAVE_VERSION = 12;

type RawCareer = Record<string, unknown>;

/** What every fighter was called before version 12, in each language. */
const PLACEHOLDERS = ['Your Fighter', 'Seu lutador'];

/** Nobody could be named before, or had a move of his own. His seed gives him
 *  both, the way it does for a fighter dealt at random. */
function asSomebody(player: Fighter, seed: string): Fighter {
  const style = isStyle(player.archetype) ? player.archetype : 'allrounder';
  const { name, nickname, signature, gear, walkout } = autoPersona(seed, style, player.nationality);
  return { signature, gear, walkout, ...player, ...(PLACEHOLDERS.includes(player.name) ? { name, nickname } : {}) };
}

/** One step per version, from the version named to the next one up. */
const MIGRATIONS: Record<number, (career: RawCareer) => RawCareer> = {
  10: (career) => ({ ...career, activeBout: null }),
  // A v11 bout has no booking, so nobody can say what was signed for it. The
  // division is the one he was already in, and #1 used to mean champion.
  11: (career) => {
    const player = career.player as Fighter | null | undefined;
    const division = player?.weightClass ?? 'lightweight';
    return {
      ...career,
      ...(player ? { player: asSomebody(player, String(career.seed)) } : {}),
      activeBout: null,
      homeDivision: division,
      ...(career.ranking === 1
        ? { belts: { [division]: { held: true, reigns: 1, defences: 0, champion: null } } }
        : {}),
    };
  },
};

const OLDEST_VERSION = Math.min(...Object.keys(MIGRATIONS).map(Number));

const DEBOUNCE_MS = 500;

interface SaveEnvelope {
  version: number;
  career: CareerState;
}

/**
 * Why `loadCareer` returned what it returned (§16.2).
 *
 *   'empty'     — no save existed. A first run.
 *   'loaded'    — a save existed and was restored.
 *   'discarded' — a save existed and could not be used: malformed JSON, a
 *                 failed schema parse, or an unknown version. The player lost
 *                 a career and is owed an explanation, which is exactly what
 *                 the old signature could not express.
 */
export type LoadStatus = 'empty' | 'loaded' | 'discarded';

export interface LoadResult {
  career: CareerState;
  status: LoadStatus;
}

let debounceTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * The browser's storage, or null where it refuses: a sandboxed frame, a browser
 * with cookies turned off. Reading the property is what throws there. A career
 * is then played without a save, and the title screen says so.
 */
export function deviceStorage(): Storage | null {
  try {
    const storage = window.localStorage;
    storage.getItem(STORAGE_KEY);
    return storage;
  } catch {
    return null;
  }
}

function writeNow(career: CareerState, storage: Storage | null): void {
  const envelope: SaveEnvelope = { version: SAVE_VERSION, career };
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Full or blocked: it costs the save, never the session.
  }
}

// Debounced by default so rapid store updates (e.g. slider drags in camp
// allocation) don't hit localStorage on every tick.
export function saveCareer(career: CareerState, storage: Storage | null = deviceStorage()): void {
  if (debounceTimer !== undefined) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => writeNow(career, storage), DEBOUNCE_MS);
}

// Bypasses the debounce — for explicit "save now" actions or tests.
export function saveCareerImmediate(career: CareerState, storage: Storage | null = deviceStorage()): void {
  if (debounceTimer !== undefined) {
    clearTimeout(debounceTimer);
    debounceTimer = undefined;
  }
  writeNow(career, storage);
}

// Never throws. Returns the initial (empty) career state on any failure:
// missing key, malformed JSON, schema mismatch, or an unknown save version —
// and, since Loop 7.1, says which of those happened. The never-throws contract
// and the clean-restart fallback are unchanged (§16.2).
export function loadCareer(storage: Storage | null = deviceStorage()): LoadResult {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    // Refused, which is the same as having nothing.
  }
  if (raw === null) return { career: initialCareerState, status: 'empty' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { career: initialCareerState, status: 'discarded' };
  }

  if (typeof parsed !== 'object' || parsed === null || !('version' in parsed) || !('career' in parsed)) {
    return { career: initialCareerState, status: 'discarded' };
  }
  const { version, career } = parsed as { version: unknown; career: unknown };
  if (
    typeof version !== 'number' || version < OLDEST_VERSION || version > SAVE_VERSION ||
    !Number.isInteger(version) || typeof career !== 'object' || career === null
  ) {
    return { career: initialCareerState, status: 'discarded' };
  }

  let migrated = career as RawCareer;
  for (let at = version; at < SAVE_VERSION; at++) migrated = MIGRATIONS[at](migrated);
  const result = CareerStateSchema.safeParse(migrated);
  return result.success
    ? { career: result.data, status: 'loaded' }
    : { career: initialCareerState, status: 'discarded' };
}

export function clearCareer(storage: Storage | null = deviceStorage()): void {
  if (debounceTimer !== undefined) {
    clearTimeout(debounceTimer);
    debounceTimer = undefined;
  }
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was kept there anyway.
  }
}
