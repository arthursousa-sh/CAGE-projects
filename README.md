# CAGE — MMA Career RPG

> A browser-hosted, single-player MMA career RPG in the spirit of *New Star Soccer*.
> Static. No backend. No accounts. Hosted on GitHub Pages.

---

## What it is

CAGE is a passion project: a light RPG where you build a fighter, sign dated fights, spend camp weeks getting ready for them, keep a life going on the side, and fight your way up a ranking ladder to a belt. A career is one bounded run of about 25, 50 or 90 minutes. The game is in Brazilian Portuguese; the code and the documents are in English.

It is not a simulation of any real promotion or roster. All fighters, gyms, promoters, and events are fictional.

---

## Core loop

```
Character creation (or a fighter dealt at random, or the daily one)
  ↓
An offer: an opponent, a date, a purse  ←──────────┐
  ↓                                                │
Camp weeks (five training cards each, and          │
            whoever is at the door)                │
  ↓                                                │
Fight night (a plan, decisions carried out by      │
             gestures, the corner between rounds)  │
  ↓                                                │
Aftermath (purse, ranking, damage, belts, rivals) ─┘
  ↓  after 8, 15 or 25 fights, or when the body gives out
Career card (record, grade, shareable text)
```

A career is a **run**, not a save-file contract. Losing persistence costs one session. Replays are fast; that is intentional.

---

## Design references

| Reference | What was borrowed |
|---|---|
| *New Star Soccer* | Scarce energy, decaying relationship bars, training vs life tension |
| mmafightsim.com | Four-pillar fight model, attribute-to-pillar compression, matchup-over-rating property |
| 7a0.com.br | Bounded run (7 matches), seeded daily challenge, shareable single-score result, blind "skip" mode |

---

## Key design decisions (locked)

- **Engine is pure.** `simulateFight(a, b, tactics, rng) => FightResult`. No DOM, no `Math.random`, no clock. UI replays the event log. This cannot be undone without rewriting the game.
- **Determinism everywhere.** One seeded RNG threaded explicitly through every roll. This unlocks the daily challenge, shareable seeds, replayable debugging, and automated balance testing.
- **The amateur wrapper is skippable.** First run: six formative moments (character creation disguised as a montage) resolve into a reveal screen (radar chart, archetype, weakness). Second run: auto-roll the origin and jump straight to a randomized pro debut — a harder, faster variant.
- **Four gestures, reused everywhere.** The fight pauses for a decision; a tap, a swipe, a hold or a burst of taps carries it out. Attributes set how hard the gesture is, and every one can be left on automatic.
- **Balance by measurement.** A hidden `/lab` route runs 10,000 seeded simulations across archetype pairings and prints the win-rate matrix, finish distribution, and stamina-fade curves. All tunable constants live in `balance.json`. No balance change ships without re-running the lab.
- **The fight narrates itself, and the engine stays pure.** Commentary is a selection layer over the event log the engine already emits — pre-authored line pools in `/content`, a pure selector in `/narration`, its own seeded stream. A replayed seed narrates identically. See `DESIGN.md` §16.6.
- **Content is capped hard.** Opponents are generated; 60 life events, four short stories and 669 lines of commentary are written. A hand-authored content treadmill is how projects like this die.
- **One button always knows what comes next.** `nextStep(career)` decides it for every screen, so a stranger can play a whole career by pressing it.

---

## Tech stack

| | |
|---|---|
| Language | TypeScript (strict) |
| Build | Vite |
| UI | Preact (React API, ~3KB runtime — memory-adequate for a HUD text game) |
| State | Zustand (one store, sliced) |
| Styling | CSS Modules + design-token CSS custom properties (two registers — `DESIGN.md` §15) |
| Art | Procedural SVG only. Zero raster assets, zero art pipeline. |
| Content | JSON files validated by Zod at boot |
| RNG | Custom `mulberry32` (seedable, ~10 lines, no deps) |
| Persistence | `localStorage`, single versioned key, debounced writes |
| Tests | Vitest |
| Deploy | GitHub Actions → GitHub Pages |

No canvas, no game engine, no art pipeline for v1.

---

## Repository structure (abbreviated)

```
/src
  /engine      ← PURE. Never imports from /ui or /state.
  /fight       ← PURE. Gestures, playback and reactions on fight night.
  /narration   ← PURE. Picks the commentary from the event log.
  /career      ← Career-layer logic (offers, camp, belts, rivals, events)
  /content     ← JSON files (events, names, gyms, judges, commentary)
  /i18n        ← The pt-BR catalogs
  /state       ← Zustand store + localStorage persist
  /ui          ← Screens and components
  /lab         ← Hidden /lab route: batch simulation + balance report
```

The full architecture, data model and engine spec are in [`DESIGN.md`](./DESIGN.md); its §17 describes the game as it stands. What changed for players is in [`RELEASE_NOTES.md`](./RELEASE_NOTES.md).

### Checks

| Command | What it proves |
|---|---|
| `npm test` | rules, balance gates, content, contrast |
| `npm run budget` | the sizes a phone downloads, after `npm run build` |
| `npm run play` | a browser plays the built game: a whole career by touch, a fight by keyboard, reduced motion, reloads, and axe on every screen |

---

## Milestones

| # | Deliverable | Done when |
|---|---|---|
| M1 | Engine + lab | `simulateFight` is deterministic; matchup-over-rating property is provable in the lab |
| M2 | Fight viewer | Full round playback, corner decisions, player moments, scorecards |
| M3 | Career shell | Camp weeks, energy, matchmaking, ranking, retirement card |
| M4 | Life layer + wrapper | Decay bars, weight cut, amateur wrapper, reveal screen, skip path, first 60 events |
| M5 | Daily prospect | Seeded daily run + shareable result |
| M6 | Visual system | Two-register design system, procedural portraits with damage, flags, scene plates, one set piece — all inside the budgets in `DESIGN.md` §15.9 |
| M7 | Identity and voice | A career is seeded and saved; opponents read as people (record, gym, nickname, style, scouted tendencies); a bout is narrated live by two commentators from the engine's own event log; the corner speaks |
| M8 | Front of house | Every screen in `DESIGN.md` §16.3 exists at its route, with an empty state, an error state, and a back path — title screen to retirement card |
| M9 | Fight night in pt-BR | Fights pause for decisions, gestures carry them out, the opponent has its own plan, and fight night and the menus speak Portuguese — confirmed on a real phone and by a native speaker |
| M10 | Camp | Dated offers, training cards, preparation, playable sparring |
| M11 | Your fighter | Name, style, signature move, colours and entrance, named everywhere |
| M12 | Career arc I | Three career lengths, belts and defences, rivals, traits |
| M13 | Career arc II | Four divisions, sponsors, staff, people with stories |
| M14 | Motion and sound | Impacts, transitions, synthesised sound, all of it optional |
| M15 | Portraits | Whole fighters drawn in code, damaged live, aged by the career |
| M16 | Launch | A stranger can play start to finish; name, phones and the merge are decided by a person |

---

## Status

- [x] Concept and reference research
- [x] Loop and mechanics design
- [x] Architecture and data model specified (`DESIGN.md`)
- [x] M1 — Engine + lab
- [x] M2 — Fight viewer
- [x] M3 — Career shell
- [x] M4 — Life layer + wrapper
- [x] M5 — Daily prospect
- [x] M6 — Visual system
- [x] M7 — Identity and voice
- [x] M8 — Front of house
- [ ] M9 to M16 — built and passing every automated check; awaiting a real phone, a native speaker, the name and the merge

---

## Legal

- No UFC trademarks. The promotion, its president, and all fighters are fictional.
- "Octagon" (Zuffa trademark) is not used. The arena has a different name.
- Procedurally generated opponents — no real athletes modelled.

---

## Notes (Obsidian)

- Related projects: [[Crisol]] (gamified life-tracker, same RPG-aesthetic sensibility; visual language may cross-pollinate)
- Stack overlap: Vite + TypeScript baseline is portable to Crisol's web layer if ever needed
- The seeded-RNG and balance-lab patterns are reusable in any future simulation project
- The "bounded run with a shareable career card" structure is a template worth keeping

---

*Working title: CAGE. Subject to change before any public release.*
