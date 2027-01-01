import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { t } from './i18n';
import { currentRoute, navigate, scrollToTop, useHashRoute } from './router';
import {
  CAMP_ROUTE, HUB_ROUTE, LADDER_ROUTE, LIFE_ROUTE, NEW_RUN_ROUTE, OFFERS_ROUTE, resolveRoute, SCOUT_ROUTE, SETTINGS_ROUTE,
  STYLE_ROUTE, TEAM_ROUTE,
} from './routes';
import { useCageStore } from './state/store';
import { bookingBlock } from './career/offers';
import { FightScreen } from './ui/screens/FightScreen';
import { CampScreen } from './ui/screens/CampScreen';
import { LifeScreen } from './ui/screens/LifeScreen';
import { OffersScreen } from './ui/screens/OffersScreen';
import { AftermathScreen } from './ui/screens/AftermathScreen';
import { CareerScreen } from './ui/screens/CareerScreen';
import { ChargenWrapper } from './ui/screens/ChargenWrapper';
import { TitleScreen } from './ui/screens/TitleScreen';
import { NewRunScreen } from './ui/screens/NewRunScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import { KeyMapDialog } from './ui/components/KeyMap';
import { Sprite } from './ui/sprite/Sprite';
// Aliased: `DeferredScreen`'s own local is called `Screen` (the component it
// loaded), and the layout primitive needs a name that does not collide with it.
import { Screen as Screens } from './ui/components/Screen';
import { Sheet } from './ui/components/Sheet';
import { Button } from './ui/components/Button';

// Screens a player may not reach for a minute, or ever, load on first visit
// (§16.9): the two developer surfaces, the career card, the ladder, the scouting
// page and M13's two management screens. Everything the loop passes through every
// week (hub, offers, camp, life, fight, aftermath) stays in the first download:
// a split there buys a second request and a loading line on the main path.
//
// `#/aftermath` and `#/life` were measured as splits at Loops 8.4 and 8.6 and
// reverted: each pulled a shared stylesheet out of index.css, and two
// dictionaries gzip worse than one.
const DEFERRED_SCREENS: Record<string, () => Promise<{ default: ComponentType }>> = {
  '/lab': () => import('./lab/LabScreen').then((m) => ({ default: m.LabScreen })),
  '/kit': () => import('./ui/screens/KitScreen').then((m) => ({ default: m.KitScreen })),
  '/card': () => import('./ui/screens/CareerCardScreen').then((m) => ({ default: m.CareerCardScreen })),
  [LADDER_ROUTE]: () => import('./ui/screens/LadderScreen').then((m) => ({ default: m.LadderScreen })),
  [SCOUT_ROUTE]: () => import('./ui/screens/ScoutScreen').then((m) => ({ default: m.ScoutScreen })),
  [STYLE_ROUTE]: () => import('./ui/screens/StyleScreen').then((m) => ({ default: m.StyleScreen })),
  [TEAM_ROUTE]: () => import('./ui/screens/TeamScreen').then((m) => ({ default: m.TeamScreen })),
};

/**
 * Loads a deferred screen's chunk on first navigation to its route.
 *
 * Five routes sit behind this now and three of them are on a player's path
 * (`#/card`, `#/scout/:i`, `#/ladder`), so the loading and failure states are
 * real screens in the File register with real back paths — not the bare status
 * line this rendered while the only split routes were `#/lab` and `#/kit`.
 */
function DeferredScreen({ route }: { route: string }) {
  const [Screen, setScreen] = useState<ComponentType | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setScreen(null);
    setFailed(false);
    DEFERRED_SCREENS[route]().then(
      (m) => { if (live) setScreen(() => m.default); },
      // THE DEAD END THIS CLOSES. The import had no rejection handler, so a
      // chunk that failed to fetch left a bare unstyled `<p>Loading…</p>` — no
      // register, no back path, ZERO controls on the page — plus an unhandled
      // `TypeError: Failed to fetch dynamically imported module`. Measured by
      // aborting the request in a browser.
      //
      // That was survivable while the only split routes were the two developer
      // surfaces. Loop 8.6 put `#/scout/:i` and `#/ladder` behind this, both on
      // a player's path, and §16.3's hard requirement is that EVERY screen has
      // a named back path. A screen that fails to load is still a screen.
      () => { if (live) setFailed(true); },
    );
    return () => {
      live = false;
    };
  }, [route]);

  // One wrapper, two states. Both are real screens in the File register — the
  // loading line used to render outside any `Screen` at all, which is why a
  // failed fetch looked like a broken page rather than a screen with a problem.
  // One wrapper, two states, and the back path comes from `Screen` itself —
  // the same `back` prop every other screen in the game uses. The loading line
  // used to render outside any `Screen` at all, which is why a failed fetch
  // looked like a broken page rather than a screen with a problem.
  if (failed || !Screen) {
    return (
      <Screens
        register="file"
        id={failed ? 'deferred-error' : 'deferred-loading'}
        title={failed ? t('app.error.title') : t('app.loading.title')}
        back={{ href: HUB_ROUTE, label: t('app.back.career') }}
      >
        {failed ? (
          <Sheet>
            <p>{t('app.error.body')}</p>
            {/* A RELOAD, not a re-import, and the difference is measurable.
                The first version bumped a counter in the effect's deps to call
                `import()` again — and the browser never re-requested the file:
                a failed module fetch is cached in the module map, so every
                retry returned the same rejected promise. That made "Try again"
                a control whose advice cannot work, which is the exact bug 8.5
                found in "rest in camp" and 8.6 found in the ladder's empty
                state. Reloading clears the module map, and the route rides in
                the hash, so the player lands back where they were. */}
            <Button variant="primary" onClick={() => window.location.reload()}>{t('app.error.retry')}</Button>
          </Sheet>
        ) : (
          <p aria-live="polite">{t('app.loading.line')}</p>
        )}
      </Screens>
    );
  }
  return <Screen />;
}

/**
 * Loop 8.1 (§16.3): "the route is derived, never trusted."
 *
 * Every screen used to carry its own precondition as a `useEffect` that
 * redirected AFTER it had rendered — and four screens carried none at all. The
 * hash is now run through `resolveRoute` before anything mounts, so an illegal
 * route never renders even once, and the hash is corrected to match what is on
 * screen (with `replace`, because a redirect is a state and not a place the
 * player visited).
 *
 * The correction runs in an effect rather than during render because writing to
 * `location` is a side effect; the render itself uses the resolved route
 * immediately, so there is no frame where the illegal screen is visible.
 */
function useResolvedRoute(): string {
  const stale = useHashRoute();
  const career = useCageStore((s) => s.career);
  const hasAftermath = useCageStore((s) => s.lastAftermath !== null);
  // §16.3 row 9's two empty states, as a route precondition. Computed here
  // rather than in routes.ts because it reads `balance` and routes.ts is a pure
  // table over CareerState — the same reason `hasAftermath` is passed in.
  // A signed fight closes the slate too: nobody scouts past a signature.
  const canBook = useCageStore((s) => s.career.booking === null && bookingBlock(s.career) === null);

  // The race Loop 7.16 documented inside `FightScreen`, inherited here along
  // with the answer to it. `finishBout` clears `activeBout` and navigates to
  // `#/aftermath` in one handler: the store write re-renders this tree BEFORE
  // the browser delivers `hashchange`, so `useHashRoute`'s state still says
  // `/fight` while the bout it needs is already gone — and the resolver would
  // "correct" that to the hub, over the top of the result the player is on their
  // way to.
  //
  // `location.hash` is already `#/aftermath` at that moment; it is the EVENT
  // that lags, not the value. Reading it directly during render is what makes a
  // navigation in flight win over a state change that races it, and it costs
  // nothing: `useHashRoute` still drives the re-render, this just reads the
  // fresher of the two sources it is choosing between.
  const requested = currentRoute() || stale;

  const resolved = resolveRoute(career, requested, { hasAftermath, canBook });

  useEffect(() => {
    if (resolved === requested) return;
    // Loop 8.6: re-read the hash INSIDE the effect before correcting it.
    //
    // The effect closes over the `requested` of the render that scheduled it. A
    // hash that changes between that render and this flush — a `location.hash`
    // write, a link click, a `page.goto` to another hash on the same document —
    // leaves this holding a correction for a route the app has already left,
    // and writing it CLOBBERS the newer navigation with an older one.
    //
    // That is a real bug, not a test artefact: Loop 8.6 route-split
    // `#/scout/:i`, which put a chunk fetch between the resolve and the render,
    // and the driver started failing about one run in three on a sequence of
    // fast hash changes ending in `#/scout/3` — landing back on `#/offers`,
    // with the hash rewritten to match. The window was always there; splitting
    // the screen only widened it enough to hit.
    //
    // Comparing against the live hash is what makes the correction conditional
    // on still being needed. The one-frame guarantee above is untouched — the
    // render already used `resolved`, so nothing illegal was ever on screen;
    // this only decides whether the URL still needs the same fix.
    if (currentRoute() !== requested) return;
    navigate(resolved, { replace: true });
  }, [resolved, requested]);

  return resolved;
}

function Routed() {
  const route = useResolvedRoute();
  useEffect(scrollToTop, [route]);

  if (route in DEFERRED_SCREENS) return <DeferredScreen route={route} />;
  // `#/scout/:i` is the one parameterised route, so the map holds `/scout` and
  // the screen reads its slot from the hash, already validated by resolveRoute.
  if (route.startsWith(`${SCOUT_ROUTE}/`)) return <DeferredScreen route={SCOUT_ROUTE} />;
  switch (route) {
    case '/fight': return <FightScreen />;
    case '/aftermath': return <AftermathScreen />;
    case '/chargen': return <ChargenWrapper />;
    case CAMP_ROUTE: return <CampScreen />;
    case LIFE_ROUTE: return <LifeScreen />;
    case OFFERS_ROUTE: return <OffersScreen />;
    case NEW_RUN_ROUTE: return <NewRunScreen />;
    case SETTINGS_ROUTE: return <SettingsScreen />;
    case HUB_ROUTE: return <CareerScreen />;
    // The title is legal in every career state, so it is the safe terminal too.
    default: return <TitleScreen />;
  }
}

export function App() {
  // The sprite defs block mounts once here and never unmounts, so every <use> in
  // the tree — flags now, faces from Loop 6.4 — references geometry that is defined
  // exactly once for the life of the app (§15.4, §2's DOM-reuse rule).
  return (
    <>
      <Sprite />
      <Routed />
      {/* Loop 8.8: `?` opens the key map from any screen, fight night included. */}
      <KeyMapDialog />
    </>
  );
}
