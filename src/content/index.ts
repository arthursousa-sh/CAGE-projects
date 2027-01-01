import { z } from 'zod';
import {
  AmateurContentSchema,
  AttributeMetaSchema,
  ArchetypeSchema,
  BalanceSchema,
  JudgeSchema,
  NamePoolSchema,
  NicknameContentSchema,
  GymContentSchema,
  CoachContentSchema,
  ActionCatalogSchema,
  GamePlansSchema,
  TraitsSchema,
  SponsorsSchema,
} from '../state/schema';
import { loadContent } from './load';
import balanceRaw from './balance.json';
import attributesRaw from './attributes.json';
import archetypesRaw from './archetypes.json';
import judgesRaw from './judges.json';
import amateurEventsRaw from './events/amateur.json';
import namesUsaRaw from './names/usa.json';
import namesBrazilRaw from './names/brazil.json';
import namesJapanRaw from './names/japan.json';
import namesIrelandRaw from './names/ireland.json';
import namesPolandRaw from './names/poland.json';
import namesArgentinaRaw from './names/argentina.json';
import namesMexicoRaw from './names/mexico.json';
import namesPortugalRaw from './names/portugal.json';
import namesNigeriaRaw from './names/nigeria.json';
import namesFranceRaw from './names/france.json';
import nicknamesRaw from './names/pt-BR/nicknames.json';
import gymsRaw from './gyms.json';
import coachesRaw from './coaches.json';
import actionsRaw from './actions.json';
import plansRaw from './plans.json';
import traitsRaw from './traits.json';
import sponsorsRaw from './sponsors.json';

export type { SponsorDef } from '../state/schema';

export const balance = loadContent('balance.json', balanceRaw, BalanceSchema);
export const attributeMeta = loadContent('attributes.json', attributesRaw, z.array(AttributeMetaSchema));
export const archetypes = loadContent('archetypes.json', archetypesRaw, z.array(ArchetypeSchema));
export const judges = loadContent('judges.json', judgesRaw, z.array(JudgeSchema));
export const amateurMoments = loadContent('events/amateur.json', amateurEventsRaw, AmateurContentSchema);

const namePoolFiles = [
  { name: 'names/usa.json', raw: namesUsaRaw },
  { name: 'names/brazil.json', raw: namesBrazilRaw },
  { name: 'names/japan.json', raw: namesJapanRaw },
  { name: 'names/ireland.json', raw: namesIrelandRaw },
  { name: 'names/poland.json', raw: namesPolandRaw },
  { name: 'names/argentina.json', raw: namesArgentinaRaw },
  { name: 'names/mexico.json', raw: namesMexicoRaw },
  { name: 'names/portugal.json', raw: namesPortugalRaw },
  { name: 'names/nigeria.json', raw: namesNigeriaRaw },
  { name: 'names/france.json', raw: namesFranceRaw },
];

export const namePools = Object.freeze(
  namePoolFiles.map(({ name, raw }) => loadContent(name, raw, NamePoolSchema)),
);

export const nicknames = loadContent('names/pt-BR/nicknames.json', nicknamesRaw, NicknameContentSchema);
export const gymContent = loadContent('gyms.json', gymsRaw, GymContentSchema);
export const coachContent = loadContent('coaches.json', coachesRaw, CoachContentSchema);
export const actions = loadContent('actions.json', actionsRaw, ActionCatalogSchema);
export const gamePlans = loadContent('plans.json', plansRaw, GamePlansSchema);
export const traits = loadContent('traits.json', traitsRaw, TraitsSchema);
export const sponsors = loadContent('sponsors.json', sponsorsRaw, SponsorsSchema);
