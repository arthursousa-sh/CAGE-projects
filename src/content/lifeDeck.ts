// lifeDeck.ts — the §12 life-event pool, in a module of its own so it can leave
// the first-paint bundle (DESIGN.md §15.9, "the structural cut that would pay").
//
// `events/life.json` is ~40KB of authored text, and until this split it rode in
// the eager chunk through the `content/index.ts` barrel for a screen no player
// reaches before their first camp week resolves — §16.9's criterion for a route
// split, exactly. `#/life` is now a deferred route (app.tsx), and this module is
// its only application importer, so the deck is fetched with the screen.
//
// It is deliberately NOT re-exported from `content/index.ts`: one import from
// the barrel anywhere in the eager graph would pull the whole deck back into
// first paint, silently. tests/content.spec.ts asserts the barrel stays clear.
//
// The daily's ORIGIN does not need this file — `dailyOrigin` in career/daily.ts
// rolls it from the same stream before any deck draw — which is what lets
// `#/new` start a daily without fetching it.

import { EventChainsSchema, LifeEventContentSchema } from '../state/schema';
import { loadContent } from './load';
import chainsRaw from './events/chains.json';
import lifeEventsRaw from './events/life.json';

export const lifeEvents = loadContent('events/life.json', lifeEventsRaw, LifeEventContentSchema);
/** M13: the linked stories. Same chunk as the deck: both are weekly reading. */
export const eventChains = loadContent('events/chains.json', chainsRaw, EventChainsSchema);
