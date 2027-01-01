// cast.ts — M13: the people around the fighter. Two training partners with
// names of their own, and the coach. They are derived from the career seed, so
// there is nothing to save but how far each story has gone.

import { namePools } from '../content';
import { faceFromSeed, serializeFaceCode } from '../ui/portrait/faceCode';
import type { LifeEvent } from '../state/schema';
import type { CareerState } from '../state/store';
import { careerRng } from './seed';

export type CastRole = 'veteran' | 'rookie' | 'coach';

export interface Cast {
  veteran: string;
  rookie: string;
  coach: string;
}

export function castFor(career: Pick<CareerState, 'seed' | 'coach'>): Cast {
  const rng = careerRng(career.seed, 'cast', 0);
  const brazil = namePools.find((pool) => pool.nationality === 'Brazil') ?? namePools[0];
  const first = Math.floor(rng.next() * brazil.firstNames.length);
  const second = (first + 1 + Math.floor(rng.next() * (brazil.firstNames.length - 1))) % brazil.firstNames.length;
  return {
    veteran: brazil.firstNames[first],
    rookie: brazil.firstNames[second],
    coach: career.coach?.name ?? '',
  };
}

export const REACTIONS_PER_OUTCOME = 4;

export interface Reaction {
  who: CastRole;
  outcome: 'win' | 'loss' | 'draw';
  /** 1-based, into the i18n pool `cast.reaction.<who>.<outcome>.<n>`. */
  line: number;
}

/** Who speaks up after this fight, and which of their lines. */
export function reactionFor(career: Pick<CareerState, 'seed'>, outcome: Reaction['outcome'], index: number): Reaction {
  const rng = careerRng(career.seed, 'cast', index + 1);
  const who = (['coach', 'veteran', 'rookie'] as const)[Math.floor(rng.next() * 3)];
  return { who, outcome, line: 1 + Math.floor(rng.next() * REACTIONS_PER_OUTCOME) };
}

/** Life events may name the cast: {veterano}, {promessa}, {treinador}. */
export function withCast(event: LifeEvent, cast: Cast): LifeEvent {
  const fill = (text: string) => text
    .replaceAll('{veterano}', cast.veteran)
    .replaceAll('{promessa}', cast.rookie)
    .replaceAll('{treinador}', cast.coach);
  return {
    ...event,
    prompt: fill(event.prompt),
    options: event.options.map((option) => ({ ...option, label: fill(option.label), text: fill(option.text) })),
  };
}

/** One colour each, so they are told apart before the name is read. */
export const CAST_SHIRTS: Readonly<Record<CastRole, string>> = Object.freeze({
  coach: '#2B3A55', veteran: '#6B4A2A', rookie: '#2F6B45',
});

const GREY_HAIR = 5;
const NO_GEAR = 0;

/** Their faces come from the career too: the same room every time it is opened.
 *  Two of them have been around, and grey hair says so at forty pixels. */
export function castFace(career: Pick<CareerState, 'seed' | 'coach'>, who: CastRole): string {
  const key = who === 'coach' ? career.coach?.id ?? who : who;
  const face = faceFromSeed(careerRng(`${career.seed}:face:${key}`, 'cast', 0));
  return serializeFaceCode({ ...face, gear: NO_GEAR, ...(who === 'rookie' ? {} : { hairColor: GREY_HAIR }) });
}
