import { describe, expect, it, vi } from 'vitest';
import { clearCareer, deviceStorage, loadCareer, saveCareer, saveCareerImmediate } from '../src/state/persist';
import { initialCareerState, type CareerState } from '../src/state/store';
import { isChampion } from '../src/career/divisions';
import { nextStep } from '../src/career/next';
import { slateFor } from '../src/career/offers';
import { nameProblem, signaturesFor } from '../src/career/persona';
import type { Fighter } from '../src/engine/types';
import { inBout, prospect } from './support/autoplay';

const STORAGE_KEY = 'cage:save';

// Minimal in-memory Storage — tests run under Vitest's default `node`
// environment, where `window`/`localStorage` don't exist.
function makeMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    key: (index) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size;
    },
  };
}

const fixtureFighter: Fighter = {
  id: 'f1',
  name: 'Test Fighter',
  nickname: 'Copper Bell',
  nationality: 'USA',
  face: '000000000',
  weightClass: 'lightweight',
  stance: 'orthodox',
  attributes: {
    power: 60,
    technique: 55,
    speed: 50,
    wrestling: 45,
    groundControl: 40,
    chin: 65,
    cardio: 70,
    fightIQ: 50,
  },
  archetype: 'boxer',
  weakness: null,
  // Loop 7.4 (§16.5): the record lives here now, not on CareerState.
  record: { wins: 3, losses: 1, draws: 0, noContests: 0 },
  traits: [],
  condition: { health: 100, injuries: [] },
};

const fixtureCareer: CareerState = {
  ...initialCareerState,
  seed: 'FIXTURESEED',
  player: fixtureFighter,
  origin: null,
  week: 4,
  purse: 15000,
  hype: 35,
  ranking: 12,
  gymId: 'ironside-mma',
  // An anchor gym, so it re-resolves from the id alone and the career carries
  // no gym of its own (Loop 7.9).
  currentGym: null,
  coach: {
    id: 'coach-vince-mercer',
    name: 'Vince Mercer',
    background: 'boxing',
    temperament: 'calm',
    acuity: 62,
  },
  lifeBars: { trainingPartners: 80, partner: 60, sponsors: 90 },
  weightCutProgress: 45,
  fightHistory: [],
  activeBout: null,
  seenEventIds: [],
  retired: false,
};

describe('persist', () => {
  it('round-trips a real career state through save/load', () => {
    const storage = makeMemoryStorage();
    saveCareerImmediate(fixtureCareer, storage);
    expect(loadCareer(storage)).toEqual({ career: fixtureCareer, status: 'loaded' });
  });

  it('returns the initial state when nothing has been saved', () => {
    const storage = makeMemoryStorage();
    expect(loadCareer(storage)).toEqual({ career: initialCareerState, status: 'empty' });
  });

  it('clearCareer removes the save', () => {
    const storage = makeMemoryStorage();
    saveCareerImmediate(fixtureCareer, storage);
    clearCareer(storage);
    expect(loadCareer(storage)).toEqual({ career: initialCareerState, status: 'empty' });
  });

  it('debounces saveCareer so only the last write within the window lands', () => {
    vi.useFakeTimers();
    try {
      const storage = makeMemoryStorage();
      saveCareer({ ...fixtureCareer, week: 1 }, storage);
      saveCareer({ ...fixtureCareer, week: 2 }, storage);

      expect(storage.getItem(STORAGE_KEY)).toBeNull();
      vi.runAllTimers();

      expect(loadCareer(storage).career).toEqual({ ...fixtureCareer, week: 2 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('round-trips the career seed — §16.2 is worthless if the seed is what gets lost', () => {
    const storage = makeMemoryStorage();
    saveCareerImmediate({ ...fixtureCareer, seed: '2026-08-18' }, storage);
    expect(loadCareer(storage).career.seed).toBe('2026-08-18');
  });
});

// Loop 7.1 (§16.2): 'discarded' is the status the old signature could not
// express — the caller could not tell "no save" from "a save existed and was
// dropped", so the title screen had no way to explain the loss. Every route to
// it is covered here, and each one must still return initialCareerState and
// still never throw.
describe('loadCareer reports why it returned nothing', () => {
  const discardCases: [string, string][] = [
    ['a version-2 envelope (the pre-seed save format)', JSON.stringify({ version: 2, career: fixtureCareer })],
    ['an unknown future version', JSON.stringify({ version: 999, career: fixtureCareer })],
    ['a malformed JSON blob', '{not valid json::'],
    [
      'a schema-invalid career',
      JSON.stringify({ version: 3, career: { ...fixtureCareer, week: -5 } }),
    ],
    ['an envelope with no career at all', JSON.stringify({ version: 3 })],
    ['a JSON primitive where an envelope should be', '42'],
  ];

  it.each(discardCases)('discards %s without throwing', (_label, raw) => {
    const storage = makeMemoryStorage();
    storage.setItem(STORAGE_KEY, raw);

    expect(() => loadCareer(storage)).not.toThrow();
    const result = loadCareer(storage);
    expect(result.status).toBe('discarded');
    expect(result.career).toEqual(initialCareerState);
  });

  it('distinguishes a discarded save from no save at all', () => {
    const empty = makeMemoryStorage();
    const corrupt = makeMemoryStorage();
    corrupt.setItem(STORAGE_KEY, '{not valid json::');

    // Both hand back the same clean state — the difference is only in `status`,
    // which is the entire point of the change.
    expect(loadCareer(empty).career).toEqual(loadCareer(corrupt).career);
    expect(loadCareer(empty).status).toBe('empty');
    expect(loadCareer(corrupt).status).toBe('discarded');
  });

  it('a v2 save specifically — the format shipped before the seed existed', () => {
    // The realistic case: a real player's v2 save has no `seed` field at all, so
    // it would fail schema validation even if the version check let it through.
    // SAVE_VERSION's bump makes the discard intentional rather than incidental.
    const storage = makeMemoryStorage();
    const v2Career: Record<string, unknown> = { ...fixtureCareer };
    delete v2Career.seed;
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, career: v2Career }));

    expect(loadCareer(storage)).toEqual({ career: initialCareerState, status: 'discarded' });
  });
});

// M16 (spec §7): from here on a save migrates. A career saved by M9 knows
// nothing about bookings, belts, staff or stories, and it has to open anyway.
describe('a browser that refuses storage', () => {
  it('still plays: nothing throws, and nothing is kept', () => {
    const no = () => { throw new Error('denied'); };
    const refusing = { ...makeMemoryStorage(), getItem: no, setItem: no, removeItem: no } as unknown as Storage;
    for (const storage of [refusing, null]) {
      expect(loadCareer(storage)).toEqual({ career: initialCareerState, status: 'empty' });
      expect(() => saveCareerImmediate(fixtureCareer, storage)).not.toThrow();
      expect(() => clearCareer(storage)).not.toThrow();
    }
  });

  it('is recognised by asking, because reading the property is what throws', () => {
    // There is no window here, which is as refused as it gets.
    expect(deviceStorage()).toBeNull();
  });
});

describe('older saves migrate instead of being discarded', () => {
  const bout = {
    index: 1, slot: 2, tier: 'main' as const, plans: { 1: 'pressure' as const },
    tactics: { 2: 'pressPace' as const }, cutWork: { 2: true },
    prompts: { 0: { action: 'x', performance: 0.25 } }, autoPrompts: [1], roundsRevealed: 1,
  };
  /** Exactly the keys an M9 save had. */
  const m9 = (patch: Record<string, unknown> = {}) => {
    const { seed, player, origin, week, energy, purse, hype, ranking, gymId, currentGym, coach, lifeBars,
      weightCutProgress, fightHistory, activeBout, seenEventIds, retired } = { energy: 4, ...fixtureCareer };
    return {
      seed, player, origin, week, energy, purse, hype, ranking, gymId, currentGym, coach, lifeBars,
      weightCutProgress, fightHistory, activeBout, seenEventIds, retired, ...patch,
    };
  };
  const load = (version: number, career: unknown) => {
    const storage = makeMemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version, career }));
    return loadCareer(storage);
  };

  it.each([10, 11])('a version-%i career opens with everything it earned and new things at rest', (version) => {
    const loaded = load(version, m9());
    expect(loaded.status).toBe('loaded');
    expect(loaded.career).toMatchObject({
      purse: fixtureCareer.purse, hype: fixtureCareer.hype, ranking: fixtureCareer.ranking,
      week: fixtureCareer.week, player: fixtureCareer.player, coach: fixtureCareer.coach,
      length: 'standard', booking: null, belts: {}, deals: [], homeDivision: fixtureFighter.weightClass,
    });
    // It is a career the rest of the game can go on with.
    expect(nextStep({ ...loaded.career, eventWeek: loaded.career.week })).toBe('offers');
    expect(slateFor(loaded.career).length).toBeGreaterThan(0);
  });

  it.each([10, 11])('a version-%i career mid-bout keeps the career and drops the bout nobody can rebuild', (version) => {
    const loaded = load(version, m9({ activeBout: version === 10 ? { index: 1, slot: 2, momentOverrides: {} } : bout }));
    expect(loaded.status).toBe('loaded');
    expect(loaded.career.activeBout).toBeNull();
    expect(loaded.career.purse).toBe(fixtureCareer.purse);
  });

  it.each([[10, 'Your Fighter'], [11, 'Seu lutador']] as const)('the placeholder a version-%i career was called becomes somebody', (version, name) => {
    const old = { ...fixtureFighter, name, nickname: 'Two-Round Metronome', archetype: 'wrestler' };
    const player = load(version, m9({ player: old })).career.player!;
    expect(player.name).not.toBe(name);
    expect(nameProblem(player.name, 'name')).toBeNull();
    expect(player.nickname).not.toBe('Two-Round Metronome');
    expect(signaturesFor(player.archetype).map(({ id }) => id)).toContain(player.signature);
    expect(player.gear).toBeDefined();
    expect(load(version, m9({ player: old })).career.player).toEqual(player);
    // He is the same fighter, and a name somebody chose is never touched.
    expect(player.attributes).toEqual(fixtureFighter.attributes);
    expect(load(version, m9({ player: { ...old, name: 'Zé Ninguém' } })).career.player!.name).toBe('Zé Ninguém');
  });

  it('#1 used to mean champion, so a version-11 #1 is one', () => {
    const { career } = load(11, m9({ ranking: 1 }));
    expect(isChampion(career)).toBe(true);
    expect(isChampion(load(11, m9({ ranking: 2 })).career)).toBe(false);
  });

  it('a save from a later version is left alone rather than guessed at', () => {
    expect(load(13, fixtureCareer).status).toBe('discarded');
  });

  it('a bout in progress round-trips through save and load with its booking', () => {
    const storage = makeMemoryStorage();
    const career = inBout(prospect('PERSIST001'));
    const answered = { ...career, activeBout: { ...career.activeBout!, ...bout, index: 0 } };
    saveCareerImmediate(answered, storage);
    expect(loadCareer(storage)).toEqual({ career: answered, status: 'loaded' });
  });
});
