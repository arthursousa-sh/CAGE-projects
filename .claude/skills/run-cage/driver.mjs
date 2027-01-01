// Plays CAGE in a real browser, the way a player does, and fails on anything a
// player would trip on: an error in the console, something wider than the
// phone, a serious accessibility violation, motion that was asked not to be
// there, a decision asked twice.
//
//   npm run build
//   node .claude/skills/run-cage/driver.mjs               every run
//   node .claude/skills/run-cage/driver.mjs touch keys    only those
//
//   touch   a fighter made by hand, a whole short career by thumb, gestures played
//   keys    title to the first aftermath without a pointer
//   calm    reduced motion, larger text, no sound: a whole career on automatic
//   reload  the page reloaded in camp, at a decision and after one
//   wide    every screen at 768 and 1280
//   unsaved a browser that refuses storage: the game says so and is played
//
// It serves dist/ itself. Drive the production build, never the dev server: a
// run this long exhausts the page with unbundled requests.
//
//   SHOT_DIR      where screenshots go (default: shots/, ignored by git)
//   CHROME_PATH   an installed Chrome instead of the one Playwright downloads

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const DIST = join(ROOT, 'dist');
const SHOTS = process.env.SHOT_DIR ?? join(HERE, 'shots');
const BASE = '/CAGE-projects/';
const PHONE = { width: 360, height: 740 };
/** §15.9's ceiling, raised at M15: a 25-fight card draws 25 portraits. */
const MAX_NODES = 1500;
const RUN_LIMIT_MS = 12 * 60_000;

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No dist/. Run `npm run build` first.');
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

const axeSource = (() => {
  try {
    return readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  } catch {
    console.warn('axe-core is not installed: accessibility is NOT being checked.');
    return null;
  }
})();

/** The catalog the app renders, so a selector can never drift from the copy. */
const CATALOG = Object.assign({}, ...readdirSync(join(ROOT, 'src/i18n/pt-BR'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(join(ROOT, 'src/i18n/pt-BR', file), 'utf8'))));
function T(key) {
  if (!(key in CATALOG)) throw new Error(`missing catalog key "${key}"`);
  return CATALOG[key];
}

// --- the build, served ------------------------------------------------------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://cage').pathname));
  const file = path.startsWith(BASE) ? join(DIST, path.slice(BASE.length) || 'index.html') : null;
  if (!file || !file.startsWith(DIST) || !existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
const URL0 = `http://127.0.0.1:${server.address().port}${BASE}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });

// --- a player ---------------------------------------------------------------

/** One browser profile. `keys` presses with Tab and Enter, never a pointer. */
async function sit(name, { size = PHONE, keys = false, calm = false, refuse = false, settings = {} } = {}) {
  const context = await browser.newContext({
    viewport: size, locale: 'pt-BR', hasTouch: !keys, isMobile: !keys && size.width < 600,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const problems = [];
  const fail = (what) => { if (!problems.includes(what)) problems.push(what); };
  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') fail(`console: ${message.text().slice(0, 200)}`); });
  await page.addInitScript(({ chosen, deny }) => {
    if (deny) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
    else if (!localStorage.getItem('cage:settings')) localStorage.setItem('cage:settings', JSON.stringify(chosen));
  }, { chosen: { speed: 'fast', ...settings }, deny: refuse });
  await page.goto(URL0);

  const route = () => page.evaluate(() => location.hash.slice(1) || '/');
  const sees = (selector) => page.locator(selector).first().isVisible().catch(() => false);
  const career = () => page.evaluate(() => JSON.parse(localStorage.getItem('cage:save') ?? 'null')?.career ?? null);

  async function press(selector) {
    // Fight night ignores a tap this soon after the screen changes.
    if (await route() === '/fight') await page.waitForTimeout(480);
    if (!keys) { await page.locator(selector).first().tap({ timeout: 8000 }); return; }
    for (let i = 0; i < 150; i++) {
      if (await page.evaluate((wanted) => document.activeElement?.matches(wanted) ?? false, selector)) {
        const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
        if (ring === 'none') fail(`no focus ring on ${selector}`);
        await page.keyboard.press('Enter');
        return;
      }
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab never reaches ${selector} on ${await route()}`);
  }

  const seen = new Set();
  /** What is checked once for every kind of screen, sheet and state. */
  async function look(label) {
    if (seen.has(label)) return;
    seen.add(label);
    await page.waitForTimeout(calm ? 60 : 450);
    const { wide, nodes, moving } = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const outside = [...document.querySelectorAll('#app *')].filter((element) => {
        // The walkout brings its men on from off stage, clipped.
        if (element.closest('svg, [data-walkout]') || !element.textContent.trim()) return false;
        const box = element.getBoundingClientRect();
        if (box.width === 0 || (box.right <= width + 1 && box.left >= -1)) return false;
        for (let at = element; at; at = at.parentElement) {
          if (at.getAnimations().length > 0 || /auto|scroll/.test(getComputedStyle(at).overflowX)) return false;
        }
        return true;
      });
      return {
        wide: document.documentElement.scrollWidth > width ? ['the page scrolls sideways'] : outside.slice(0, 2).map((element) => element.textContent.trim().slice(0, 40)),
        nodes: document.querySelectorAll('*').length,
        moving: document.getAnimations()
          .filter((animation) => animation.playState === 'running' && animation.effect.getComputedTiming().duration > 50)
          .map((animation) => animation.animationName ?? animation.transitionProperty),
      };
    });
    for (const what of wide) fail(`${label}: wider than ${size.width}px: ${what}`);
    if (nodes > MAX_NODES && label !== '/kit') fail(`${label}: ${nodes} nodes, over ${MAX_NODES}`);
    if (calm && moving.length > 0) fail(`${label}: moves under reduced motion: ${[...new Set(moving)].join(', ')}`);
    if (axeSource) {
      await page.evaluate(axeSource);
      const violations = await page.evaluate(async () => {
        const { violations: found } = await globalThis.axe.run(document, {
          resultTypes: ['violations'],
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
        });
        return found
          .filter(({ impact }) => impact === 'serious' || impact === 'critical')
          .map(({ id, nodes: at }) => `${id} at ${at.slice(0, 2).map((node) => node.target.join(' ')).join(' | ')}`);
      });
      for (const violation of violations) fail(`${label}: axe ${violation}`);
    }
    await page.screenshot({ path: join(SHOTS, `${name}-${String(seen.size).padStart(2, '0')}-${label.replaceAll('/', '')}.png`) });
  }

  return { name, page, problems, fail, route, sees, career, press, look, keys, calm };
}

/** Performs the gesture on the pad well, with the input this player has. */
async function gesture({ page, keys, fail }) {
  await page.waitForSelector('[data-gesture][data-started-at]', { timeout: 4000 }).catch(() => {});
  const pad = page.locator('[data-gesture]').first();
  const kind = await pad.getAttribute('data-gesture', { timeout: 200 }).catch(() => null);
  const box = await pad.boundingBox({ timeout: 200 }).catch(() => null);
  const lost = await page.evaluate((byKey) => new Promise((done) => {
    const pad = document.querySelector('[data-gesture]');
    if (!pad) { done(false); return; }
    if (byKey && document.activeElement !== pad) { done(true); return; }
    const spec = pad.dataset;
    const started = Number(spec.startedAt);
    const box = pad.getBoundingClientRect();
    const at = { bubbles: true, pointerId: 9, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    const down = () => pad.dispatchEvent(byKey ? new KeyboardEvent('keydown', { key: ' ', bubbles: true }) : new PointerEvent('pointerdown', at));
    const up = () => pad.dispatchEvent(byKey ? new KeyboardEvent('keyup', { key: ' ', bubbles: true }) : new PointerEvent('pointerup', at));
    const swipe = () => {
      if (byKey) {
        pad.dispatchEvent(new KeyboardEvent('keydown', { key: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[spec.direction], bubbles: true }));
        return;
      }
      const [dx, dy] = { left: [-60, 0], right: [60, 0], up: [0, -60], down: [0, 60] }[spec.direction];
      down();
      pad.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: at.clientX + dx, clientY: at.clientY + dy }));
    };
    const step = () => {
      if (!pad.isConnected || pad.dataset.phase === 'done') { done(false); return; }
      const t = performance.now() - started;
      if (spec.gesture === 'mash') {
        down(); up();
        setTimeout(step, 40);
        return;
      }
      const middle = (start, width) => Number(start) + Number(width) / 2;
      if (spec.gesture === 'tap') {
        const target = middle(spec.zoneStart, spec.zoneWidth) * Number(spec.periodMs);
        if (Math.abs((t % Number(spec.periodMs)) - target) < 25) { down(); up(); done(false); return; }
      } else if (spec.gesture === 'swipe') {
        if (t > Number(spec.cueAt) + 40) { swipe(); done(false); return; }
      } else {
        down();
        setTimeout(() => { up(); done(false); }, middle(spec.sweetStart, spec.sweetWidth) * Number(spec.chargeMs));
        return;
      }
      requestAnimationFrame(step);
    };
    step();
  }), keys);
  if (lost) fail('the gesture pad does not take focus');
  if (kind === 'mash' && box && !keys) {
    // Nobody stops hammering on the exact tap that was enough.
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 20);
    if (await page.locator('#fight-screen button', { hasText: T('fight.play') }).isVisible()) fail('hammering past the end of a gesture paused the fight');
  }
  await page.waitForTimeout(60);
}

const SPAR = '[data-session=sparring]:not([disabled])';

/** What a player does about each thing that can be on screen, in the order it
 *  is looked for. `name` is what the screenshot and the report call it. */
const MOVES = [
  {
    // Impatient: twice, where the plans are about to be.
    on: '/fight', sees: '[data-walkout]', name: 'walkout',
    move: async ({ page, keys }) => {
      for (let i = 0; i < 2; i++) await (keys ? page.keyboard.press('Enter') : page.touchscreen.tap(180, 690));
    },
  },
  { on: '/fight', sees: '[data-sheet=plan]', name: 'plan', counts: 'fights', press: '[data-sheet=plan] button' },
  { on: '/fight', sees: '[data-sheet=corner]', name: 'corner', counts: 'corners', press: '[data-sheet=corner] [data-auto]' },
  { on: '/fight', sees: '[data-sheet=gesture]', name: 'gesture', counts: 'gestures', move: gesture },
  { on: '/fight', sees: '[data-sheet=prompt]', name: 'prompt', counts: 'decisions', press: '[data-sheet=prompt] [data-auto]', byHand: '[data-sheet=prompt] button' },
  { on: '/fight', sees: '[data-result]', name: 'result', press: '[data-result]' },
  { on: '/offers', sees: '[data-offer="1"] button:not([disabled])', name: 'offers', press: '[data-offer="1"] button' },
  { on: '/offers', sees: '[data-offer] button:not([disabled])', name: 'offers', press: '[data-offer] button:not([disabled])' },
  { on: '/offers', sees: '#offers-screen', name: 'no-offers', press: '#offers-screen a[href="#/camp"]' },
  { on: '/life', sees: '#life-screen button:not(header *):not([data-next])', name: 'life', counts: 'events', press: '#life-screen button:not(header *)' },
  { on: '/camp', sees: '#drill-screen [data-start]', name: 'drill', counts: 'drills', press: '[data-start]' },
  { on: '/camp', sees: '#drill-screen [data-gesture]', name: 'drill-gesture', move: gesture },
  { on: '/camp', sees: '[data-walk-out]', name: 'fight-week', press: '[data-walk-out]' },
  {
    on: '/camp', sees: '[data-coach]', name: 'camp', counts: 'weeks',
    move: async ({ press, sees }, { weeks }, handsOn) => {
      await press(handsOn && weeks % 4 === 1 && await sees(SPAR) ? SPAR : '[data-coach]');
      await press('[data-close-week]');
    },
  },
  { on: '/camp', sees: '[data-next]', name: 'week-report', press: '[data-next]' },
  { sees: '[data-next]', press: '[data-next]' },
];

/** Plays whatever comes up until `until` is true. By hand, it makes the calls
 *  itself and performs every gesture; otherwise it leaves them on automatic. */
async function play(player, until, { handsOn = false } = {}) {
  const { page, route, sees, press, look } = player;
  const count = { weeks: 0, fights: 0, decisions: 0, gestures: 0, corners: 0, drills: 0, events: 0 };
  const since = Date.now();
  while (!(await until(count))) {
    if (Date.now() - since > RUN_LIMIT_MS) throw new Error(`stuck on ${await route()} after ${JSON.stringify(count)}`);
    const at = await route();
    let moved = false;
    for (const { on = at, sees: selector, name = at, counts, press: button, byHand, move } of MOVES) {
      if (on !== at || !(await sees(selector))) continue;
      if (counts) count[counts]++;
      await look(name);
      if (move) await move(player, count, handsOn);
      else await press(handsOn && byHand ? byHand : button);
      moved = true;
      break;
    }
    await page.waitForTimeout(moved ? 20 : 60);
  }
  return count;
}

const settled = (player) => player.page.waitForTimeout(700);

async function dealtCareer(player) {
  await player.look('title');
  await player.press('#title-screen a[href="#/new"]');
  await player.page.waitForSelector('#new-run-screen');
  await player.look('new');
  await player.press('#new-run-screen [aria-pressed]');
  await player.press('[data-deal=random]');
  await player.page.waitForSelector('[data-begin]');
  await player.look('licence');
  await player.press('[data-begin]');
  await player.page.waitForFunction(() => location.hash === '#/hub');
}

const over = (player) => async () => (await player.route()) === '/card';

// --- the runs ---------------------------------------------------------------

const RUNS = {
  async touch() {
    const player = await sit('touch');
    const { page, press, look, fail } = player;
    await look('title');
    await press('#title-screen a[href="#/new"]');
    await page.waitForSelector('#new-run-screen');
    await page.getByText(T('newrun.length.short'), { exact: true }).tap();
    await press('a[href="#/chargen"]');
    await page.waitForSelector('#chargen-wrapper');
    await page.locator('#chargen-wrapper input').first().fill('Nome Qualquer');
    await look('create-who');
    await press('[data-next-step]');
    await look('create-look');
    await press('[data-next-step]');
    for (let i = 0; i < 6; i++) {
      await look('create-origin');
      await press('#chargen-wrapper button:not(header *)');
      await page.waitForTimeout(120);
    }
    await page.waitForSelector('[data-next-step]');
    await look('create-style');
    await press('[data-next-step]');
    await page.waitForSelector('[data-begin]');
    await look('licence');
    await press('[data-begin]');
    const count = await play(player, over(player), { handsOn: true });
    await look('card');
    await settled(player);
    const career = await player.career();
    const { wins, losses, draws } = career.player.record;
    if (!career.retired) fail('the career reached the card without ending');
    if (wins + losses + draws !== 8) fail(`a short career has 8 fights, not ${wins + losses + draws}`);
    if (count.fights !== 8) fail(`asked for a plan in ${count.fights} of 8 fights: a tap on the walkout chose the others`);
    if (!(await page.locator('h1').innerText()).toLowerCase().includes('nome qualquer')) fail('the typed name is not on the card');
    if (count.gestures === 0 || count.drills === 0) fail(`gestures ${count.gestures}, drills ${count.drills}: one was never played`);
    return { player, count };
  },

  async keys() {
    const player = await sit('keys', { keys: true, size: { width: 1000, height: 800 } });
    await dealtCareer(player);
    const count = await play(player, async () => (await player.route()) === '/aftermath', { handsOn: true });
    await player.look('aftermath');
    if (count.gestures === 0) player.fail('no gesture came up');
    return { player, count };
  },

  async calm() {
    const player = await sit('calm', { calm: true, settings: { textSize: 'larger', sound: 'off' } });
    await dealtCareer(player);
    const count = await play(player, over(player));
    await player.look('card');
    await player.page.reload();
    const sound = await player.page.evaluate(() => JSON.parse(localStorage.getItem('cage:settings')).sound);
    if (sound !== 'off') player.fail(`sound came back as "${sound}" after a reload`);
    return { player, count };
  },

  async reload() {
    const player = await sit('reload');
    const { page, career, fail } = player;
    await dealtCareer(player);
    const again = async () => { await settled(player); await page.reload(); await page.waitForTimeout(400); };
    await play(player, async ({ weeks }) => weeks >= 1);
    await settled(player);
    const before = await career();
    await again();
    const after = await career();
    if (after.week !== before.week || after.booking?.offer.opponent.id !== before.booking?.offer.opponent.id) fail('a reload in camp changed the week or the fight');
    await play(player, async () => player.sees('[data-sheet=prompt]'));
    const answers = async () => { const { prompts, autoPrompts } = (await career()).activeBout; return Object.keys(prompts).length + autoPrompts.length; };
    const asked = await answers();
    await again();
    await play(player, async () => player.sees('[data-sheet=prompt]'));
    if (await answers() !== asked) fail('a reload at a decision answered it');
    await player.press('[data-sheet=prompt] [data-auto]');
    await again();
    if (await answers() !== asked + 1) fail(`a reload after a decision lost it: ${await answers()} answers, expected ${asked + 1}`);
    const count = await play(player, async () => (await player.route()) === '/aftermath');
    return { player, count };
  },

  async unsaved() {
    const player = await sit('unsaved', { refuse: true });
    if (!(await player.page.getByText(T('title.unsaved')).isVisible())) player.fail('the title promises a save this browser cannot keep');
    await dealtCareer(player);
    const count = await play(player, async ({ weeks }) => weeks >= 2);
    return { player, count };
  },

  async wide() {
    const both = [];
    for (const size of [{ width: 768, height: 1024 }, { width: 1280, height: 800 }]) {
      const player = await sit(`wide${size.width}`, { size });
      await dealtCareer(player);
      for (const route of ['/hub', '/offers', '/scout/0', '/ladder', '/style', '/team', '/card', '/settings', '/camp', '/kit']) {
        await player.page.evaluate((to) => { location.hash = to; }, route);
        await player.page.waitForTimeout(350);
        await player.look(route);
      }
      await player.page.evaluate(() => { location.hash = '/hub'; });
      await play(player, async () => player.sees('[data-result]'));
      await player.look('result');
      both.push(player);
    }
    both[0].problems.push(...both[1].problems);
    return { player: both[0], count: {} };
  },
};

const wanted = process.argv.slice(2);
const names = Object.keys(RUNS).filter((name) => wanted.length === 0 || wanted.includes(name));
const results = await Promise.all(names.map(async (name) => {
  const since = Date.now();
  try {
    const { player, count } = await RUNS[name]();
    return { name, problems: player.problems, note: `${JSON.stringify(count)} in ${Math.round((Date.now() - since) / 1000)}s` };
  } catch (error) {
    return { name, problems: [String(error.stack ?? error).split('\n').slice(0, 4).join('\n      ')], note: 'did not finish' };
  }
}));
await browser.close();
server.close();

for (const { name, problems, note } of results) {
  console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name.padEnd(7)} ${note}`);
  for (const problem of problems) console.log(`      ${problem}`);
}
const failed = results.filter(({ problems }) => problems.length > 0).length;
console.log(`\n${failed === 0 ? `all ${results.length} runs pass` : `${failed} of ${results.length} runs failed`}; screenshots in ${SHOTS}`);
process.exit(failed === 0 ? 0 : 1);
