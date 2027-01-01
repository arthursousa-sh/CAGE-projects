/// <reference types="node" />

// Content that still reaches the player in English is listed in
// src/i18n/pending.json. M9 opened the list and M16 closes it: it is empty, and
// it stays empty.

import { describe, expect, it } from 'vitest';
import pending from '../src/i18n/pending.json';
import { actions, amateurMoments, archetypes, attributeMeta, gamePlans, judges, sponsors, traits } from '../src/content';
import { eventChains, lifeEvents } from '../src/content/lifeDeck';
import { DESCRIPTORS } from '../src/career/identity';
import { SESSIONS } from '../src/career/camp';
import { REACTIONS_PER_OUTCOME } from '../src/career/cast';
import { DIVISIONS } from '../src/career/divisions';
import { NATIONALITIES, WALKOUTS } from '../src/career/persona';
import { STAFF_ROLES } from '../src/career/staff';
import { TIP_IDS } from '../src/state/settings';
import { computeCareerCardData, formatShareText } from '../src/career/shareCard';
import { initialCareerState } from '../src/state/store';
import { hasMessage, t, type MessageKey } from '../src/i18n';
import {
  descriptorLabel,
  judgeName,
  weaknessText,
} from '../src/i18n/content';

describe('the pending-content list', () => {
  it('is empty: nothing in English reaches the player', () => {
    expect(pending.files).toEqual([]);
  });

  it('reads as Portuguese where the last two entries were', () => {
    // The two files that were on it longest, checked for the words English
    // cannot do without and Portuguese never uses.
    const english = /\b(the|you|your|and|with|his|her|fight|fighter|gym|week|coach)\b/i;
    const prose = [
      ...lifeEvents.flatMap((event) => [event.prompt, ...event.options.flatMap((option) => [option.label, option.text])]),
      ...eventChains.flatMap((chain) => chain.events.flatMap((event) => [event.prompt, ...event.options.flatMap((option) => [option.label, option.text])])),
      ...amateurMoments.flatMap((moment) => [moment.prompt, ...moment.options.flatMap((option) => [option.label, option.text])]),
    ];
    expect(prose.length).toBeGreaterThan(300);
    expect(prose.filter((line) => english.test(line))).toEqual([]);
  });
});

describe('content display text', () => {
  it('names every archetype, attribute, judge and descriptor in pt-BR', () => {
    for (const a of archetypes) expect(hasMessage(`content.archetype.${a.id}.name`), a.id).toBe(true);
    for (const a of attributeMeta) expect(hasMessage(`content.attribute.${a.id}.label`), a.id).toBe(true);
    for (const j of judges) expect(judgeName(j.id)).toBe(j.name);
    for (const d of DESCRIPTORS) expect(descriptorLabel(d.id).length).toBeGreaterThan(0);
  });

  it('has a sentence for every weakness the amateur content can assign', () => {
    const ids = JSON.stringify(amateurMoments).match(/"weakness":"([^"]+)"/g) ?? [];
    expect(ids.length).toBeGreaterThan(0);
    for (const raw of ids) {
      const id = raw.replace(/"weakness":"|"/g, '');
      expect(weaknessText(id), id).not.toMatch(/-/);
    }
  });

  it('names the three card tiers', () => {
    for (const tier of ['prelim', 'main', 'title'] as const) {
      expect(t(`tier.${tier}` as MessageKey).length).toBeGreaterThan(0);
    }
  });
});

describe('ids the engine and content can emit', () => {
  it.each([
    ['fight methods', 'content.method.', ['KO', 'TKO', 'SUB', 'UD', 'SD', 'MD', 'DRAW']],
    ['injury body parts', 'content.bodyPart.', ['hand', 'foot', 'knee', 'shoulder', 'ribs', 'eye', 'nose']],
    ['nationalities', 'content.nationality.', NATIONALITIES],
    ['walkouts', 'content.walkout.', WALKOUTS],
    ['walkout lines', 'fight.walkout.', WALKOUTS],
    ['stakes', 'content.stakes.', ['regular', 'title', 'defence', 'rematch', 'trilogy']],
    ['signature moves', 'content.signature.', actions.filter((action) => action.signature).map((action) => action.id)],
    ['actions', 'prompts.action.', actions.map((action) => action.id)],
    ['game plans', 'prompts.plan.', gamePlans.flatMap((plan) => [`${plan.id}.name`, `${plan.id}.pitch`, `${plan.id}.chip`])],
    ['traits', 'content.trait.', traits.flatMap((trait) => [`${trait.id}.name`, `${trait.id}.effect`])],
    ['sponsors', 'content.sponsor.', sponsors.flatMap((sponsor) => [`${sponsor.id}.name`, `${sponsor.id}.pitch`])],
    ['sponsor conditions', 'content.condition.', sponsors.map((sponsor) => sponsor.condition)],
    ['divisions', 'content.weightClass.', DIVISIONS.map((division) => division.id)],
    ['staff', 'team.staff.', STAFF_ROLES.flatMap((role) => [`${role}.name`, `${role}.effect`])],
    ['training sessions', 'camp.session.', SESSIONS],
    ['one-time tips', 'tip.', TIP_IDS],
    ['story names', 'life.chain.', eventChains.map((chain) => chain.id)],
    ['cast reactions', 'cast.reaction.', (['coach', 'veteran', 'rookie'] as const).flatMap((who) => (['win', 'loss', 'draw'] as const)
      .flatMap((outcome) => Array.from({ length: REACTIONS_PER_OUTCOME }, (_, i) => `${who}.${outcome}.${i + 1}`)))],
    ['stances', 'content.stance.', ['orthodox', 'southpaw']],
    ['corner tactics', 'fight.tactic.', ['pressPace', 'shootTakedowns', 'protectLead', 'headhunt', 'balanced']],
    ['positions', 'fight.position.', ['standing', 'clinch', 'topControl', 'bottomControl']],
  ])('has text for every one of the %s', (_name, prefix, ids) => {
    for (const id of ids) expect(hasMessage(`${prefix}${id}`), `${prefix}${id}`).toBe(true);
  });
});

describe('the share text', () => {
  const card = computeCareerCardData({
    ...initialCareerState,
    player: {
      id: 'p',
      name: 'Seu lutador',
      nickname: null,
      nationality: 'usa',
      face: '000000000',
      weightClass: 'lightweight',
      stance: 'orthodox',
      attributes: {
        power: 50, technique: 50, speed: 50, wrestling: 50, groundControl: 50, chin: 50, cardio: 50, fightIQ: 50,
      },
      archetype: 'striker',
      weakness: null,
      record: { wins: 9, losses: 3, draws: 1, noContests: 0 },
      traits: [],
      condition: { health: 100, injuries: [] },
    },
    ranking: 2,
    purse: 187_400,
    retired: true,
  })!;
  const text = formatShareText(card, 'Seu lutador');

  it('has no English words from the old labels', () => {
    expect(text).not.toMatch(/\b(Record|Wins|Losses|Grade|Retired|Active|Unranked|finishes)\b/);
  });

  it('renders the purse in dollars the pt-BR way', () => {
    expect(text).toContain('US$ 187.400');
  });

  it('names the archetype instead of printing its id', () => {
    expect(text).toContain('Trocador');
    expect(text).not.toContain('striker');
  });
});

describe('the catalog tidy-ups', () => {
  it('uses one demonstrative in the load-failure message', () => {
    const body = t('app.error.body');
    expect(body).not.toMatch(/\bneste\b.*\bnesse\b|\bnesse\b.*\bneste\b/);
  });

});
