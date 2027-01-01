// persona.ts — M11: who the fighter is, apart from how well they fight. Style
// and signature move change the bout; the name, the flag, the gear and the
// walkout are for the commentary, the card and the player.

import { actions, namePools, nicknames } from '../content';
import type { ActionDef, Attributes, Fighter, Gear, Origin } from '../engine/types';
import type { RNG } from '../engine';
import type { CareerState } from '../state/store';
import { parseFaceCode } from '../ui/portrait/faceCode';
import denylist from './denylist.json';
import { divisionForBuild } from './divisions';
import { nicknameFor } from './identity';
import type { CareerLength } from './length';
import { startCareer } from './progression';
import { careerRng } from './seed';

export const STYLES = ['striker', 'wrestler', 'grappler', 'allrounder'] as const;
export type StyleId = (typeof STYLES)[number];

/** Six points each, so a style is a direction and never a better start. */
export const STYLE_BONUS: Readonly<Record<StyleId, Partial<Attributes>>> = Object.freeze({
  striker: { technique: 3, power: 3 },
  wrestler: { wrestling: 5, cardio: 1 },
  grappler: { groundControl: 5, fightIQ: 1 },
  allrounder: { technique: 1, speed: 1, wrestling: 1, groundControl: 1, cardio: 1, fightIQ: 1 },
});

export function isStyle(id: string): id is StyleId {
  return (STYLES as readonly string[]).includes(id);
}

/** The style an amateur record points at. The classifier knows three; the
 *  fourth is a wrestler whose ground game outgrew his shot. */
export function styleFromOrigin(origin: Origin): StyleId {
  if (origin.archetype === 'wrestler' && (origin.statDeltas.groundControl ?? 0) > (origin.statDeltas.wrestling ?? 0)) {
    return 'grappler';
  }
  return isStyle(origin.archetype) ? origin.archetype : 'allrounder';
}

export function withStyle(origin: Origin, style: StyleId): Origin {
  const statDeltas = { ...origin.statDeltas };
  for (const [key, bonus] of Object.entries(STYLE_BONUS[style]) as [keyof Attributes, number][]) {
    statDeltas[key] = (statDeltas[key] ?? 0) + bonus;
  }
  return { ...origin, archetype: style, statDeltas };
}

export function signaturesFor(style: string): ActionDef[] {
  return actions.filter((action) => action.signature?.includes(style));
}

export const WALKOUTS = ['calm', 'dance', 'flag', 'stare', 'choir', 'sprint'] as const;
export type WalkoutId = (typeof WALKOUTS)[number];

export const SHORTS_COLOURS = 8;
export const GLOVE_COLOURS = 4;

/** Every fighter wears something. Opponents never chose theirs, so it comes
 *  from who they are rather than from another draw. */
export function gearOf(fighter: Pick<Fighter, 'id' | 'gear'>): Gear {
  if (fighter.gear) return fighter.gear;
  let hash = 7;
  for (const char of fighter.id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return { shorts: hash % SHORTS_COLOURS, gloves: (hash >>> 11) % GLOVE_COLOURS };
}

export const NATIONALITIES: readonly string[] = namePools.map((pool) => pool.nationality);

export const NAME_MAX = 24;
export const NICKNAME_MAX = 22;

export type NameProblem = 'empty' | 'long' | 'chars' | 'denied';

/** Lower case, no accents, no punctuation: how the lists are compared. */
export function normaliseName(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]/g, '').replace(/^(the|o|a) /, '').replace(/\s+/g, ' ').trim();
}

const MONIKERS = new Set(denylist.monikers.map(normaliseName));
const MARKS = denylist.marks.map(normaliseName);
const PROFANITY = new Set(denylist.profanity.map(normaliseName));
// The fonts are subset to Latin-1, so anything else would fall back mid-name.
const ALLOWED = /^[A-Za-z\u00c0-\u00ff0-9 .'-]+$/;

/** What is wrong with a typed name, or null. The likeness rule for nicknames is
 *  §13's: the same list the content lint holds our own pools to. */
export function nameProblem(text: string, kind: 'name' | 'nickname'): NameProblem | null {
  const trimmed = text.trim();
  if (trimmed === '') return kind === 'name' ? 'empty' : null;
  if (!ALLOWED.test(trimmed)) return 'chars';
  const flat = normaliseName(trimmed);
  const words = flat.split(' ');
  if (PROFANITY.has(flat) || words.some((word) => PROFANITY.has(word))) return 'denied';
  if (MARKS.some((mark) => flat.includes(mark))) return 'denied';
  if (kind === 'nickname' && MONIKERS.has(flat)) return 'denied';
  return trimmed.length > (kind === 'name' ? NAME_MAX : NICKNAME_MAX) ? 'long' : null;
}

export function randomName(rng: RNG, nationality: string): string {
  const pool = namePools.find((candidate) => candidate.nationality === nationality) ?? namePools[0];
  const first = pool.firstNames[Math.floor(rng.next() * pool.firstNames.length)];
  const last = pool.lastNames[Math.floor(rng.next() * pool.lastNames.length)];
  return `${first} ${last}`;
}

/** A handful of nicknames to tap instead of typing one. */
export function nicknameSuggestions(rng: RNG, style: string, nationality: string, count = 4): string[] {
  const out = new Set<string>();
  for (let i = 0; i < 60 && out.size < count; i++) {
    const nickname = nicknameFor(rng, style === 'grappler' ? 'wrestler' : style, nationality);
    if (nickname !== null && nickname.length <= NICKNAME_MAX) out.add(nickname);
  }
  return out.size > 0 ? [...out] : [nicknames.standalone[0].text];
}

export interface Persona {
  name: string;
  nickname: string | null;
  nationality: string;
  stance: Fighter['stance'];
  style: StyleId;
  signature: string;
  gear: Gear;
  walkout: WalkoutId;
}

/** The identity a career starts with when nobody sits down to choose one: the
 *  skip path, the daily, and the creator's own starting values. */
export function autoPersona(seed: string, style: StyleId, nationality = 'Brazil'): Persona {
  const rng = careerRng(seed, 'persona', 0);
  const signatures = signaturesFor(style);
  return {
    name: randomName(rng, nationality),
    nickname: nicknameSuggestions(rng, style, nationality, 1)[0],
    nationality,
    stance: rng.next() < 0.85 ? 'orthodox' : 'southpaw',
    style,
    signature: signatures[Math.floor(rng.next() * signatures.length)].id,
    gear: { shorts: Math.floor(rng.next() * SHORTS_COLOURS), gloves: Math.floor(rng.next() * GLOVE_COLOURS) },
    walkout: WALKOUTS[Math.floor(rng.next() * WALKOUTS.length)],
  };
}

/** What a player may change when everybody must fight the same fighter (§8.5). */
export type Cosmetics = Pick<Persona, 'name' | 'nickname' | 'gear' | 'walkout'>;

/** Turn an amateur record, a face and an identity into a pro career. */
export function openCareer(input: {
  seed: string;
  origin: Origin;
  face: string;
  persona: Persona;
  length: CareerLength;
}): CareerState {
  const { seed, origin, face, persona, length } = input;
  return startCareer(withStyle(origin, persona.style), seed, 'player-1', persona.name.trim(), {
    nationality: persona.nationality,
    weightClass: divisionForBuild(parseFaceCode(face).build),
    face,
    nickname: persona.nickname?.trim() || null,
    stance: persona.stance,
    signature: persona.signature,
    gear: persona.gear,
    walkout: persona.walkout,
    length,
  });
}
