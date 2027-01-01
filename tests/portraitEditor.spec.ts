// portraitEditor.spec.ts — the face a player picked is the face that turns pro,
// and the face a reload brings back.

import { describe, expect, it } from 'vitest';
import { buildOriginFromChoices } from '../src/career/origin';
import { autoPersona, openCareer } from '../src/career/persona';
import { amateurMoments } from '../src/content';
import { mulberry32 } from '../src/engine/rng';
import { loadCareer, saveCareerImmediate } from '../src/state/persist';
import { faceFromSeed, parseFaceCode, serializeFaceCode } from '../src/ui/portrait/faceCode';

function makeMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    clear: () => data.clear(),
    key: (index) => Array.from(data.keys())[index] ?? null,
    get length() { return data.size; },
  };
}

describe('an authored face', () => {
  const authored = faceFromSeed(mulberry32(123));
  const face = serializeFaceCode(authored);
  const origin = buildOriginFromChoices(amateurMoments.map((moment) => moment.options[0]));
  const career = openCareer({ seed: 'face', origin, face, persona: autoPersona('face', 'striker'), length: 'standard' });

  it('reaches the pro debut unchanged', () => {
    expect(career.player?.face).toBe(face);
    expect(parseFaceCode(career.player!.face)).toEqual(authored);
  });

  it('survives a save and a load', () => {
    const storage = makeMemoryStorage();
    saveCareerImmediate(career, storage);
    const loaded = loadCareer(storage);
    expect(loaded.status).toBe('loaded');
    expect(loaded.career).toEqual(career);
  });
});
