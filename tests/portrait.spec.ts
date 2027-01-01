// portrait.spec.ts — M15: the drawn fighter, checked without a browser.
//
// draw.ts is one pure function from a face code and a state to a list of shapes,
// so almost everything worth promising about a portrait can be read off that
// list: that it is the same man every time, that every slot of the code shows,
// that a beating shows, and that what the career did to him is kept apart from
// what he was born with and from what tonight did.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mulberry32 } from '../src/engine/rng';
import { damageFor, expressionFor, type SideReading } from '../src/ui/portrait/condition';
import { t } from '../src/i18n';
import { drawFigure, EXPRESSIONS, type Damage, type Figure, type FigureState, type Shape } from '../src/ui/portrait/draw';
import { faceFromSeed, parseFaceCode, serializeFaceCode, SLOT_COUNTS, SLOT_ORDER, type FaceCode } from '../src/ui/portrait/faceCode';
import { FEATURE_LABELS } from '../src/ui/portrait/labels';
import { HAIR_COLORS, mix, SKIN_TONES } from '../src/ui/portrait/palette';
import { NO_WEAR, type WearLayers } from '../src/ui/portrait/wear';

const PORTRAIT = readFileSync('src/ui/portrait/Portrait.tsx', 'utf8');
const PORTRAIT_CSS = readFileSync('src/ui/portrait/Portrait.module.css', 'utf8');

const PLAIN = parseFaceCode('320000000000');
const shapesOf = (figure: Figure): Shape[] => [...figure.back, ...figure.body, ...figure.head, ...figure.front];
const draw = (code: FaceCode, state: Partial<FigureState> = {}) => shapesOf(drawFigure(code, state));
const parts = (code: FaceCode, state: Partial<FigureState> = {}) => draw(code, state).map((shape) => shape.part);
const markup = (code: FaceCode, state: Partial<FigureState> = {}) => JSON.stringify(drawFigure(code, state));
const damage = (over: Partial<Damage>): Damage => ({ swelling: 0, cut: 0, nose: false, sweat: 0, ...over });
const wear = (over: Partial<WearLayers>): WearLayers => ({ ...NO_WEAR, ...over });

describe('the twelve-slot code (§16.4)', () => {
  it('keeps its slots and their sizes, so a saved face is still the same face', () => {
    expect(SLOT_ORDER).toHaveLength(12);
    expect(SLOT_COUNTS).toEqual({
      skin: 6, build: 5, head: 5, hair: 10, hairColor: 6, brow: 5, eyes: 6, nose: 5, mouth: 5, facialHair: 8, marks: 12, gear: 8,
    });
    expect(SKIN_TONES).toHaveLength(SLOT_COUNTS.skin);
    expect(HAIR_COLORS).toHaveLength(SLOT_COUNTS.hairColor);
  });

  it('round-trips any in-range string a save could hold', () => {
    const rng = mulberry32(31);
    for (let i = 0; i < 1000; i++) {
      const raw = SLOT_ORDER.map((slot) => Math.floor(rng.next() * SLOT_COUNTS[slot]).toString(36)).join('');
      expect(serializeFaceCode(parseFaceCode(raw))).toBe(raw);
    }
  });

  it('a nine-character code from before Loop 7.7 still draws', () => {
    expect(draw(parseFaceCode('402042201')).length).toBeGreaterThan(20);
  });

  it('names every variant, and no name contains a digit', () => {
    for (const slot of SLOT_ORDER) {
      expect(FEATURE_LABELS[slot], slot).toHaveLength(SLOT_COUNTS[slot]);
      for (const key of FEATURE_LABELS[slot]) expect(t(key), key).not.toMatch(/\d/);
    }
  });
});

describe('the drawing', () => {
  it('is a function: the same code and state give the same man', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const code = faceFromSeed(rng);
      const state = { expression: EXPRESSIONS[i % EXPRESSIONS.length], turn: (i % 3) - 1 };
      expect(markup(code, state)).toBe(markup(code, state));
    }
  });

  it('shows every variant of every slot: no two of them draw alike', () => {
    for (const slot of SLOT_ORDER) {
      const drawn = Array.from({ length: SLOT_COUNTS[slot] }, (_, value) => markup({ ...PLAIN, hair: 2, [slot]: value }));
      expect(new Set(drawn).size, slot).toBe(SLOT_COUNTS[slot]);
    }
  });

  it('never emits a path a browser cannot draw', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 300; i++) {
      const figure = drawFigure(faceFromSeed(rng), {
        expression: EXPRESSIONS[i % EXPRESSIONS.length],
        damage: damage({ swelling: (i % 4) as Damage['swelling'], cut: ((i >> 2) % 4) as Damage['cut'], nose: i % 2 === 0, sweat: (i % 3) as Damage['sweat'] }),
        wear: wear({ cauliflowerEar: (i % 3) as 0 | 1 | 2, browScarring: (i % 4) as 0 | 1 | 2 | 3, noseBreak: i % 5 === 0, weathering: (i % 4) as 0 | 1 | 2 | 3 }),
        turn: (i % 3) - 1,
      });
      for (const shape of shapesOf(figure)) {
        expect(shape.d, shape.part).not.toMatch(/NaN|undefined|Infinity/);
        expect(shape.d, shape.part).toMatch(/^M/);
        expect(shape.fill ?? shape.stroke, `${shape.part} is invisible`).toBeTruthy();
      }
    }
  });

  it('stays small enough to put fifteen of them on the ladder', () => {
    const rng = mulberry32(5);
    for (let i = 0; i < 100; i++) {
      const figure = drawFigure(faceFromSeed(rng), { expression: 'victorious', damage: damage({ swelling: 3, cut: 3, nose: true, sweat: 2 }) });
      // The head crop is what a list shows: no gloves, no shorts.
      const head = [...figure.back.filter((s) => s.part.startsWith('hair')), ...figure.body.filter((s) => !s.part.startsWith('shorts')), ...figure.head];
      expect(head.length).toBeLessThan(60);
      expect(shapesOf(figure).length).toBeLessThan(90);
    }
  });

  it('wears the shorts and gloves it is given', () => {
    const colours = draw(PLAIN, { shorts: '#C2352B', gloves: '#285797' }).map((shape) => `${shape.part} ${shape.fill}`);
    expect(colours).toContain('shorts #C2352B');
    expect(colours).toContain('glove #285797');
  });

  it('puts a shirt on the people who are not fighting, and takes their gloves', () => {
    const dressed = parts(PLAIN, { shirt: '#2B3A55' });
    expect(dressed).toContain('shirt');
    expect(dressed).not.toContain('glove');
    expect(parts(PLAIN)).not.toContain('shirt');
  });
});

describe('stance is a prop, never a slot (§16.4)', () => {
  it('has nowhere in the code to disagree with the tale of the tape', () => {
    expect(SLOT_ORDER).not.toContain('stance');
    expect(PORTRAIT).not.toMatch(/code\.stance/);
  });

  it('a southpaw is a real flip, readable from the DOM', () => {
    expect(PORTRAIT).toContain("stance === 'southpaw'");
    expect(PORTRAIT).toContain('data-stance={stance}');
    expect(PORTRAIT_CSS).toMatch(/\.southpaw\s*\{[^}]*scaleX\(-1\)/);
  });
});

describe('what the night does to him', () => {
  it('every expression is a different face', () => {
    expect(new Set(EXPRESSIONS.map((expression) => markup(PLAIN, { expression }))).size).toBe(EXPRESSIONS.length);
  });

  it('closes the eyes of a man who is out, and only his', () => {
    expect(parts(PLAIN, { expression: 'knockedOut' }).filter((part) => part === 'eye-closed')).toHaveLength(2);
    expect(parts(PLAIN, { expression: 'focused' })).not.toContain('eye-closed');
  });

  it('swells one eye, then both cheeks', () => {
    expect(parts(PLAIN, { damage: damage({ swelling: 1 }) })).toContain('bruise');
    expect(parts(PLAIN, { damage: damage({ swelling: 1 }) })).not.toContain('swollen-eye');
    const shut = parts(PLAIN, { damage: damage({ swelling: 2 }) });
    expect(shut).toContain('swollen-eye');
    expect(shut.filter((part) => part === 'eye-closed')).toHaveLength(1);
  });

  it('bleeds more the worse the cut is, and not at all without one', () => {
    const blood = (cut: Damage['cut']) => parts(PLAIN, { damage: damage({ cut }) }).filter((part) => part === 'blood').length;
    expect([blood(0), blood(1), blood(2), blood(3)]).toEqual([0, 1, 2, 3]);
  });

  it('reads the damage off the same bars the HUD shows', () => {
    const fresh: SideReading = { health: 100, stamina: 100, cut: 0, rocked: false };
    expect(damageFor(fresh)).toEqual(damage({}));
    let last = 0;
    for (let health = 100; health >= 0; health--) {
      const { swelling } = damageFor({ ...fresh, health });
      expect(swelling).toBeGreaterThanOrEqual(last);
      last = swelling;
    }
    expect(last).toBe(3);
    expect(damageFor({ ...fresh, stamina: 20 }).sweat).toBe(2);
  });

  it('gives a winner, a loser and a tired man their own faces', () => {
    const own: SideReading = { health: 80, stamina: 80, cut: 0, rocked: false };
    expect(expressionFor(own, own, 'won')).toBe('victorious');
    expect(expressionFor(own, own, 'stopped')).toBe('knockedOut');
    expect(expressionFor({ ...own, rocked: true }, own, null)).toBe('dazed');
    expect(expressionFor({ ...own, stamina: 20 }, own, null)).toBe('gassed');
    expect(expressionFor(own, { ...own, health: 30 }, null)).toBe('confident');
  });
});

describe('what a career does to him (§15.4)', () => {
  it('adds an ear, a brow, a nose and the years, one at a time', () => {
    const clean = new Set(parts(PLAIN));
    for (const [layer, part] of [
      [{ cauliflowerEar: 1 }, 'wear-ear'], [{ browScarring: 2 }, 'wear-brow'], [{ weathering: 2 }, 'wear-years'],
    ] as const) {
      expect(clean.has(part), part).toBe(false);
      expect(parts(PLAIN, { wear: wear(layer) }), part).toContain(part);
    }
    expect(markup(PLAIN, { wear: wear({ noseBreak: true }) })).not.toBe(markup(PLAIN));
  });

  it('keeps wear, tattoos and tonight\'s damage under three different names', () => {
    const all = parts({ ...PLAIN, marks: 5 }, {
      wear: wear({ cauliflowerEar: 2, browScarring: 3, weathering: 3 }), damage: damage({ swelling: 3, cut: 3, nose: true }),
    });
    for (const family of [/^wear-/, /^(mark|tattoo)$/, /^(bruise|swollen-eye|cut|blood)$/]) {
      expect(all.some((part) => family.test(part)), String(family)).toBe(true);
    }
  });

  it('faceWear has no idea tattoos exist', () => {
    const source = readFileSync('src/ui/portrait/wear.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(source).not.toMatch(/\bmarks\b/);
  });

  it('carries the last fight\'s swelling in under tonight\'s, whichever is worse', () => {
    expect(markup(PLAIN, { wear: wear({ swelling: 2 }) })).toBe(markup(PLAIN, { wear: wear({ swelling: 2 }), damage: damage({ swelling: 1 }) }));
  });
});

describe('the palette', () => {
  it('blends between its two ends and nowhere else', () => {
    expect(mix('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mix('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mix('#000000', '#FFFFFF', 0.5)).toMatch(/^#(7F|80)(7F|80)(7F|80)$/);
  });

  it('deals visibly different men: 24 seeds, no two alike', () => {
    const grid = Array.from({ length: 24 }, (_, i) => markup(faceFromSeed(mulberry32(1000 + i))));
    expect(new Set(grid).size).toBe(24);
  });
});
