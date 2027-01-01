// M11 — who the fighter is (spec §6): name and nickname with the likeness rule,
// a style that is a direction and not a head start, a signature move the engine
// only lends to its owner, and a daily where only the looks can differ.

import { describe, expect, it } from 'vitest';
import { broadcastFor } from '../src/fight/broadcast';
import { runBooked } from '../src/career/bout';
import { dailyOrigin } from '../src/career/daily';
import denylist from '../src/career/denylist.json';
import { ledgerOf } from '../src/career/ledger';
import {
  autoPersona, gearOf, GLOVE_COLOURS, NAME_MAX, nameProblem, NATIONALITIES, NICKNAME_MAX, nicknameSuggestions, openCareer,
  randomName, SHORTS_COLOURS, signaturesFor, STYLE_BONUS, styleFromOrigin, STYLES, WALKOUTS,
} from '../src/career/persona';
import { careerRng } from '../src/career/seed';
import { computeCareerCardData, formatShareText } from '../src/career/shareCard';
import { actions, amateurMoments, nicknames } from '../src/content';
import { loadNarration } from '../src/content/narration';
import { mulberry32 } from '../src/engine';
import { actionName } from '../src/i18n/content';
import { extractBeats } from '../src/narration/beats';
import { narrateBeats } from '../src/narration/select';
import { CareerStateSchema } from '../src/state/schema';
import { inBout, playCareer, prospect } from './support/autoplay';

describe('names and nicknames', () => {
  it.each(denylist.monikers)('"%s" is somebody’s nickname already', (moniker) => {
    expect(nameProblem(moniker, 'nickname')).toBe('denied');
  });

  it('the article and the accents do not get a real one through', () => {
    for (const disguise of ['the spider', 'o Aranha', 'ARANHA', 'aranha.']) {
      expect(nameProblem(disguise, 'nickname'), disguise).toBe('denied');
    }
  });

  it('refuses a promotion’s mark and a swear word anywhere', () => {
    for (const mark of denylist.marks) expect(nameProblem(`Zé ${mark}`, 'name'), mark).toBe('denied');
    for (const word of denylist.profanity) expect(nameProblem(`Zé ${word}`, 'nickname'), word).toBe('denied');
  });

  it('says what is wrong, and accepts an ordinary Brazilian name', () => {
    expect(nameProblem('  ', 'name')).toBe('empty');
    expect(nameProblem('', 'nickname')).toBeNull();
    expect(nameProblem('a'.repeat(NAME_MAX + 1), 'name')).toBe('long');
    expect(nameProblem('a'.repeat(NICKNAME_MAX + 1), 'nickname')).toBe('long');
    expect(nameProblem('Иван', 'name')).toBe('chars');
    for (const name of ['João da Conceição', "Ana D'Ávila", 'Zé Jr.', 'Túlio Brandão-Reis']) {
      expect(nameProblem(name, 'name'), name).toBeNull();
    }
  });

  it('never suggests something it would refuse', () => {
    for (const nationality of NATIONALITIES) {
      for (const style of STYLES) {
        for (let seed = 0; seed < 25; seed++) {
          expect(nameProblem(randomName(mulberry32(seed), nationality), 'name')).toBeNull();
          const ideas = nicknameSuggestions(mulberry32(seed), style, nationality);
          expect(new Set(ideas).size).toBe(ideas.length);
          for (const idea of ideas) expect(nameProblem(idea, 'nickname'), idea).toBeNull();
        }
      }
    }
    for (const { text } of nicknames.standalone) expect(nameProblem(text, 'nickname'), text).toBeNull();
  });
});

describe('a style is a direction, not a better start', () => {
  it('every style gives the same number of points', () => {
    const totals = STYLES.map((style) => Object.values(STYLE_BONUS[style]).reduce((sum, points) => sum + points, 0));
    expect(new Set(totals).size).toBe(1);
  });

  it('the amateur years point at each of the four', () => {
    const pointed = new Set<string>();
    for (const striking of [0, 20]) {
      for (const [wrestling, groundControl] of [[0, 0], [20, 4], [4, 20]]) {
        const archetype = striking - wrestling - groundControl > 6 ? 'striker'
          : striking - wrestling - groundControl < -6 ? 'wrestler' : 'allrounder';
        pointed.add(styleFromOrigin({
          statDeltas: { power: striking, wrestling, groundControl }, archetype, weakness: null,
          mentorGymId: 'x', hypeModifier: 0, amateurRecord: { wins: 1, losses: 0 },
        }));
      }
    }
    expect([...pointed].sort()).toEqual([...STYLES].sort());
  });
});

describe('the signature move belongs to its owner', () => {
  it('is only ever thrown by the fighter who has it, and at most as often as the balance allows', () => {
    let thrown = 0;
    for (const style of STYLES) {
      for (const { id } of signaturesFor(style)) {
        const career = inBout(prospect(`SIG-${id}`, { persona: { style, signature: id } }));
        // Ask for somebody else's move at every prompt: the engine answers with the plan's.
        const stranger = actions.find((action) => action.signature && action.id !== id)!;
        const prompts = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, { action: stranger.id, performance: 1 }]));
        const stolen = runBooked({ ...career, activeBout: { ...career.activeBout!, prompts } })!.result;
        for (const event of stolen.events) if (event.t === 'prompt') expect(event.action).not.toBe(stranger.id);

        const own = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, { action: id, performance: 1 }]));
        const used = runBooked({ ...career, activeBout: { ...career.activeBout!, prompts: own } })!.result.events
          .filter((event) => event.t === 'prompt' && event.action === id);
        for (const event of used) expect(event).toMatchObject({ signature: true });
        expect(used.length).toBeLessThanOrEqual(2);
        thrown += used.length;
      }
    }
    expect(thrown).toBeGreaterThan(5);
  });
});

describe('a custom fighter is named everywhere (the M11 gate)', async () => {
  const pool = await loadNarration();
  const persona = { name: 'Túlio Brandão', nickname: 'Maré Alta', style: 'grappler' as const, signature: 'sigTriangle', walkout: 'choir' as const };

  it('in the commentary, signature included', () => {
    let named = 0;
    let nicknamed = 0;
    let signed = 0;
    for (let i = 0; i < 40; i++) {
      const career = inBout(prospect(`GATE${i}`, { persona }));
      const lines = narrateBeats(extractBeats(runBooked(career)!.result, career.activeBout!.tier), pool, broadcastFor(career)!);
      const text = lines.map((line) => line.text).join(' ');
      expect(text).not.toMatch(/[{}]|undefined|null/);
      if (text.includes('Túlio Brandão')) named++;
      if (text.includes('Maré Alta')) nicknamed++;
      if (text.includes(actionName('sigTriangle').toLowerCase())) signed++;
    }
    expect(named).toBe(40);
    expect(nicknamed).toBeGreaterThan(0);
    expect(signed).toBeGreaterThan(0);
  });

  it('on the card, in the share text, and in the history the ledger reads', () => {
    const { career } = playCareer(prospect('GATECARD01', { persona, length: 'short' }));
    expect(formatShareText(computeCareerCardData(career)!, career.player!.name)).toContain('Túlio Brandão');
    expect(career.player).toMatchObject({ nickname: 'Maré Alta', signature: 'sigTriangle', walkout: 'choir' });
    expect(ledgerOf(career.fightHistory, career.player!.id)).toHaveLength(career.player!.record.wins + career.player!.record.losses + career.player!.record.draws);
    expect(CareerStateSchema.parse(JSON.parse(JSON.stringify(career)))).toEqual(career);
  });
});

describe('a daily is the same fighter for everybody', () => {
  const date = '2027-01-01';
  const origin = dailyOrigin(date, amateurMoments);
  const style = styleFromOrigin(origin);
  const given = autoPersona(date, style);
  const open = (persona: typeof given) => openCareer({ seed: date, origin, face: '000000000000', persona, length: 'short' });

  it('two players who dress him differently fight the same fights', () => {
    const plain = open(given);
    const dressed = open({ ...given, name: 'Outro Nome', nickname: null, gear: { shorts: 7, gloves: 3 }, walkout: 'sprint' });
    expect(dressed.player!.attributes).toEqual(plain.player!.attributes);
    expect(dressed.player!.signature).toBe(plain.player!.signature);
    const methods = (career: typeof plain) => playCareer(career).fights.map(({ result, offer }) => [offer.opponent.id, result.method, result.endRound]);
    expect(methods(dressed)).toEqual(methods(plain));
  });

  it('the generated identity is complete and repeatable', () => {
    expect(autoPersona(date, style)).toEqual(given);
    expect(signaturesFor(style).map((action) => action.id)).toContain(given.signature);
    expect(nameProblem(given.name, 'name')).toBeNull();
    expect(WALKOUTS).toContain(given.walkout);
  });
});

describe('everybody wears something', () => {
  it('an opponent’s colours come from who he is, without another draw', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const gear = gearOf({ id: `opp-${i}` });
      expect(gearOf({ id: `opp-${i}` })).toEqual(gear);
      expect(gear.shorts).toBeLessThan(SHORTS_COLOURS);
      expect(gear.gloves).toBeLessThan(GLOVE_COLOURS);
      seen.add(`${gear.shorts}${gear.gloves}`);
    }
    expect(seen.size).toBe(SHORTS_COLOURS * GLOVE_COLOURS);
    expect(gearOf({ id: 'x', gear: { shorts: 3, gloves: 1 } })).toEqual({ shorts: 3, gloves: 1 });
  });

  it('a seed gives the same suggestions twice', () => {
    const ideas = () => nicknameSuggestions(careerRng('SAME', 'persona', 1), 'striker', 'Brazil');
    expect(ideas()).toEqual(ideas());
  });
});
