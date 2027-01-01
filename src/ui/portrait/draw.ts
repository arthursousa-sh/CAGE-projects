// draw.ts — M15 (spec §6): the portrait, rebuilt as a drawing instead of a stack
// of stickers. One pure function turns a face code and a state into shapes, so
// the same code and the same state always draw the same man, and a test can read
// what is on his face without a browser.
//
// Space is 200 x 300 units: head at the top, waistband at the bottom. The
// component picks the crop. Nothing here knows about React, CSS or the store.

import { HAIR_COLORS, INK, mix, SKIN_TONES } from './palette';
import type { FaceCode } from './faceCode';
import { NO_WEAR, type WearLayers } from './wear';

export const EXPRESSIONS = [
  'neutral', 'focused', 'confident', 'hurt', 'gassed', 'dazed', 'knockedOut', 'victorious',
] as const;
export type Expression = (typeof EXPRESSIONS)[number];

/** What tonight has done to him. Zero everywhere is a man who has not fought. */
export interface Damage {
  /** 0-3: one cheek, then an eye, then both. */
  swelling: 0 | 1 | 2 | 3;
  /** 0-3: the engine's cut level, drawn as the cut and what runs from it. */
  cut: 0 | 1 | 2 | 3;
  /** Bleeding from the nose. */
  nose: boolean;
  /** 0-2: sweat. */
  sweat: 0 | 1 | 2;
}

export const NO_DAMAGE: Damage = Object.freeze({ swelling: 0, cut: 0, nose: false, sweat: 0 });

export interface FigureState {
  expression: Expression;
  damage: Damage;
  wear: WearLayers;
  /** -1 looks to his right, 1 to his left, 0 at the camera. */
  turn: number;
  /** Shorts and gloves, as colours. */
  shorts: string;
  gloves: string;
  /** Somebody who is not fighting tonight: a shirt, and no gloves. */
  shirt?: string;
}

export interface Shape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  opacity?: number;
  /** What it is, for the tests and for anybody reading the DOM. */
  part: string;
}

export interface Figure {
  /** Behind the head: long hair, an afro, a hood. */
  back: Shape[];
  body: Shape[];
  head: Shape[];
  /** In front of everything: forearms and gloves. */
  front: Shape[];
  /** Degrees the head leans, around the neck. */
  tilt: number;
}

const n = (value: number) => Math.round(value * 10) / 10;
const CX = 100;

/** A path from numbers and letters, rounded, so equal inputs give equal strings. */
function path(...parts: (string | number)[]): string {
  return parts.map((part) => (typeof part === 'number' ? n(part) : part)).join(' ');
}

const ellipse = (x: number, y: number, rx: number, ry: number): string =>
  path('M', x - rx, y, 'a', rx, ry, 0, 1, 0, 2 * rx, 0, 'a', rx, ry, 0, 1, 0, -2 * rx, 0, 'Z');

interface HeadShape { top: number; temple: number; cheek: number; jaw: number; jawY: number; chin: number; chinY: number }

// Half-widths, and the heights that change with them: oval, square, long, round, tapered.
const HEADS: readonly HeadShape[] = [
  { top: 27, temple: 34, cheek: 34, jaw: 27.5, jawY: 106, chin: 12, chinY: 125 },
  { top: 28, temple: 34.5, cheek: 35.5, jaw: 33.5, jawY: 107, chin: 19, chinY: 123 },
  { top: 22, temple: 32.5, cheek: 32.5, jaw: 26, jawY: 110, chin: 12.5, chinY: 132 },
  { top: 29, temple: 36.5, cheek: 38, jaw: 32.5, jawY: 104, chin: 15, chinY: 122 },
  { top: 27, temple: 35.5, cheek: 33.5, jaw: 23.5, jawY: 106, chin: 8.5, chinY: 127 },
];

/** The right half of the skull from crown to chin, as curve segments. */
function halfHead(h: HeadShape, side: 1 | -1): string {
  const x = (half: number) => CX + side * half;
  return path(
    'C', x(h.temple * 0.62), h.top, x(h.temple), h.top + 13, x(h.temple), 62,
    'C', x(h.temple), 70, x(h.cheek), 76, x(h.cheek), 84,
    'C', x(h.cheek), 94, x(h.jaw + 2.5), h.jawY - 8, x(h.jaw), h.jawY,
    'C', x(h.jaw - 3), h.jawY + 10, x(h.chin + 7), h.chinY, x(h.chin), h.chinY,
  );
}

/** The same half backwards, chin to crown, to close an outline. */
function halfHeadBack(h: HeadShape, side: 1 | -1): string {
  const x = (half: number) => CX + side * half;
  return path(
    'C', x(h.chin + 7), h.chinY, x(h.jaw - 3), h.jawY + 10, x(h.jaw), h.jawY,
    'C', x(h.jaw + 2.5), h.jawY - 8, x(h.cheek), 94, x(h.cheek), 84,
    'C', x(h.cheek), 76, x(h.temple), 70, x(h.temple), 62,
    'C', x(h.temple), h.top + 13, x(h.temple * 0.62), h.top, CX, h.top,
  );
}

function skull(h: HeadShape): string {
  return `M ${CX} ${h.top} ${halfHead(h, 1)} ${path('L', CX - h.chin, h.chinY)} ${halfHeadBack(h, -1)} Z`;
}

// ---------------------------------------------------------------- expression

interface Pose {
  /** Brow: inner and outer end, down is positive. */
  inner: number;
  outer: number;
  /** One brow higher than the other. */
  cock: number;
  /** 0 closed, 1 as drawn. */
  open: number;
  mouth: 'own' | 'press' | 'smirk' | 'clench' | 'open' | 'slack' | 'shout';
  tilt: number;
  arms: 'guard' | 'low' | 'up' | 'down';
}

const POSES: Readonly<Record<Expression, Pose>> = Object.freeze({
  neutral: { inner: 0, outer: 0, cock: 0, open: 1, mouth: 'own', tilt: 0, arms: 'low' },
  focused: { inner: 3, outer: -1, cock: 0, open: 0.72, mouth: 'press', tilt: 0, arms: 'guard' },
  confident: { inner: 0, outer: -1, cock: 3.5, open: 0.85, mouth: 'smirk', tilt: 2.5, arms: 'low' },
  hurt: { inner: -2.5, outer: 2, cock: 0, open: 0.45, mouth: 'clench', tilt: -5, arms: 'guard' },
  gassed: { inner: -3, outer: 1, cock: 0, open: 0.6, mouth: 'open', tilt: -3, arms: 'down' },
  dazed: { inner: -2, outer: 2, cock: 3, open: 0.55, mouth: 'slack', tilt: 9, arms: 'down' },
  knockedOut: { inner: -1, outer: 2, cock: 0, open: 0, mouth: 'slack', tilt: -16, arms: 'down' },
  victorious: { inner: 1, outer: -3, cock: 0, open: 0.8, mouth: 'shout', tilt: 0, arms: 'up' },
});

// ---------------------------------------------------------------------- face

function eyeShapes(code: FaceCode, pose: Pose, side: 1 | -1, dx: number, line: string, shade: string, swollen: boolean): Shape[] {
  const x = CX + side * 15 + dx;
  const y = 80;
  // width, upper lid, lower lid, how far the outer corner drops
  const [w, up, low, drop] = ([
    [7.6, 5.4, 3.2, 0], [7.8, 3.3, 2.2, 0], [8.2, 7.2, 4.2, 0], [7.8, 4.8, 3, 2.4], [7.6, 2.6, 2.6, 0.6], [6.6, 4.6, 2.8, 0],
  ] as const)[code.eyes];
  const open = swollen ? 0.12 : pose.open;
  const inner = x - side * w;
  const outer = x + side * w;
  const oy = y + drop;
  const shapes: Shape[] = [];
  if (code.eyes === 5) shapes.push({ part: 'eye-socket', d: ellipse(x, y - 0.5, w + 4, 8.5), fill: shade, opacity: 0.5 });
  if (open <= 0.15) {
    shapes.push({ part: 'eye-closed', d: path('M', inner, y + 1, 'Q', x, y + 5, outer, oy + 1), stroke: line, width: 2.6 });
    return shapes;
  }
  const lid = path('M', inner, y + 0.8, 'Q', x, y - up * 2 * open + 0.8, outer, oy);
  shapes.push(
    { part: 'eye-white', d: `${lid} ${path('Q', x, y + low * 1.7 * Math.max(0.55, open), inner, y + 0.8, 'Z')}`, fill: '#F2E9DA' },
    { part: 'iris', d: ellipse(x + dx * 0.25, y - (up * open) / 3.4 + 0.9, 3, Math.min(3.1, up * open * 0.95)), fill: '#21140D' },
    { part: 'eye-lid', d: lid, stroke: line, width: 2.7 },
  );
  return shapes;
}

function browShape(code: FaceCode, pose: Pose, side: 1 | -1, dx: number, colour: string): Shape {
  const x = CX + side * 15.5 + dx;
  const [inner, arch, outer, width] = ([
    [68.5, 66, 68.5, 4.2], [70.5, 66.5, 66, 4], [69, 62.5, 69, 3.6], [68.5, 65.5, 68.5, 6.6], [66, 64, 69.5, 4],
  ] as const)[code.brow];
  const lift = side === 1 ? -pose.cock : 0;
  return {
    part: 'brow',
    d: path('M', x - side * 9, inner + pose.inner + lift, 'Q', x + side * 1, arch + (pose.inner + pose.outer) / 2 + lift, x + side * 10, outer + pose.outer + lift),
    stroke: colour,
    width,
  };
}

function noseShapes(code: FaceCode, wear: WearLayers, turn: number, dx: number, line: string, shade: string): Shape[] {
  // half-width of the base, where the base sits, bend of the bridge
  const [half, base, bend] = ([[6.6, 97, 0], [9, 97, 0], [6.6, 99, 2.6], [7, 94, 0], [8.4, 98, 1]] as const)[code.nose];
  const x = CX + dx * 1.5;
  const side = turn < 0 ? -1 : 1;
  const kink = wear.noseBreak ? 3.2 : 0;
  return [
    {
      part: 'nose-shade', fill: shade, opacity: 0.75,
      d: path('M', x + side * 2.5, 76, 'Q', x + side * (4 + bend) + kink, 87, x + side * (half - 1) + kink * 0.5, base - 1, 'L', x + side, base + 1, 'Q', x + side * 1.2 + kink, 87, x + side * 1, 77, 'Z'),
    },
    {
      part: 'nose', stroke: line, width: 2.5,
      d: path('M', x - half, base - 2, 'Q', x - half + 1, base + 2.2, x - 2.4, base + 1, 'Q', x, base + 3, x + 2.4, base + 1, 'Q', x + half - 1, base + 2.2, x + half, base - 2),
    },
  ];
}

const TEETH = '#F4EEE2';
const INSIDE = '#4A1216';
const GUARD = '#3E74B8';

function mouthShapes(code: FaceCode, pose: Pose, chinY: number, dx: number, line: string, lip: string, guard: boolean): Shape[] {
  const x = CX + dx * 1.25;
  const y = 109 + (chinY - 125) * 0.4;
  const teeth = guard ? GUARD : TEETH;
  switch (pose.mouth) {
    case 'press':
      return [{ part: 'mouth', d: path('M', x - 9, y + 0.6, 'L', x + 9, y + 0.6), stroke: line, width: 2.9 }];
    case 'smirk':
      return [{ part: 'mouth', d: path('M', x - 9, y + 1.6, 'Q', x + 2, y + 2.6, x + 11, y - 3), stroke: line, width: 2.8 }];
    case 'clench':
      return [
        { part: 'mouth', d: path('M', x - 10, y - 3, 'Q', x, y - 5.5, x + 10, y - 3, 'L', x + 9, y + 4, 'Q', x, y + 6, x - 9, y + 4, 'Z'), fill: teeth, stroke: line, width: 2.4 },
        { part: 'teeth', d: path('M', x - 9.4, y + 0.4, 'L', x + 9.4, y + 0.4, 'M', x - 4, y - 4, 'V', y + 5, 'M', x + 4, y - 4, 'V', y + 5), stroke: line, width: 1.1, opacity: 0.6 },
      ];
    case 'open':
      return [
        { part: 'mouth', d: ellipse(x, y + 1.5, 7, 6.4), fill: INSIDE, stroke: line, width: 2.4 },
        { part: 'teeth', d: path('M', x - 5, y - 2.6, 'Q', x, y - 4.2, x + 5, y - 2.6, 'L', x + 4.4, y - 0.6, 'Q', x, y - 1.8, x - 4.4, y - 0.6, 'Z'), fill: teeth },
      ];
    case 'slack':
      return [{ part: 'mouth', d: path('M', x - 8, y, 'Q', x, y - 2.4, x + 8, y + 1.6, 'Q', x + 1, y + 8, x - 8, y, 'Z'), fill: INSIDE, stroke: line, width: 2.3 }];
    case 'shout':
      return [
        { part: 'mouth', d: path('M', x - 12, y - 4, 'Q', x, y - 8, x + 12, y - 4, 'Q', x + 10, y + 9, x, y + 9.5, 'Q', x - 10, y + 9, x - 12, y - 4, 'Z'), fill: INSIDE, stroke: line, width: 2.5 },
        { part: 'teeth', d: path('M', x - 9.6, y - 3.6, 'Q', x, y - 6.6, x + 9.6, y - 3.6, 'L', x + 8.6, y + 0.4, 'Q', x, y - 1.8, x - 8.6, y + 0.4, 'Z'), fill: teeth },
      ];
    default: {
      // straight, firm, serious, full, thin
      const [w, curve, full] = ([[9, 0.6, 0], [9.5, -1.6, 0], [9, 2.4, 0], [9, 0.6, 1], [7.4, 0.4, 0]] as const)[code.mouth];
      const shapes: Shape[] = [];
      if (full) {
        shapes.push({
          part: 'lips', fill: lip, opacity: 0.8,
          d: path('M', x - w, y, 'Q', x - 4, y - 4.2, x, y - 2.6, 'Q', x + 4, y - 4.2, x + w, y, 'Q', x, y + 6.6, x - w, y, 'Z'),
        });
      }
      shapes.push({ part: 'mouth', d: path('M', x - w, y + curve, 'Q', x, y - curve, x + w, y + curve), stroke: line, width: code.mouth === 4 ? 2.1 : 2.7 });
      if (guard) shapes.push({ part: 'mouthguard', d: path('M', x - w + 3, y + 1.9, 'Q', x, y + 2.6 - curve, x + w - 3, y + 1.9), stroke: GUARD, width: 2.2 });
      if (!full) shapes.push({ part: 'lip-shade', d: path('M', x - 4, y + 5.6, 'Q', x, y + 7, x + 4, y + 5.6), stroke: line, width: 1.5, opacity: 0.45 });
      return shapes;
    }
  }
}

// ---------------------------------------------------------------------- hair

function hairShapes(code: FaceCode, h: HeadShape, colour: string, gloss: string, shade: string): { back: Shape[]; front: Shape[] } {
  const back: Shape[] = [];
  const front: Shape[] = [];
  const w = h.temple + 1.4;
  const top = h.top - 2;
  /** The cap over the skull: outside edge fixed, hairline from the numbers. */
  const cap = (rise: number, line: string, sideY = 66): string => path(
    'M', CX - w, sideY, 'C', CX - w - 0.5, top + 14 - rise * 0.5, CX - w * 0.66, top - rise, CX, top - rise,
    'C', CX + w * 0.66, top - rise, CX + w + 0.5, top + 14 - rise * 0.5, CX + w, sideY,
  ) + ` ${line} Z`;
  const fringe = (y: number, corner: number) => path(
    'L', CX + w - 4, sideBurn, 'L', CX + w - 5.5, corner, 'Q', CX + w - 12, y + 1, CX, y, 'Q', CX - w + 12, y + 1, CX - w + 5.5, corner, 'L', CX - w + 4, sideBurn,
  );
  const sideBurn = 74;
  switch (code.hair) {
    case 0:
      front.push({ part: 'hair', d: cap(0, fringe(46, 54)), fill: colour, opacity: 0.2 });
      break;
    case 1:
      front.push({ part: 'hair', d: cap(0.5, fringe(45, 55), 72), fill: colour, opacity: 0.88 });
      break;
    case 2:
      front.push(
        { part: 'hair', d: cap(5, path('L', CX + w - 4, 74, 'L', CX + w - 6, 54, 'L', CX + 19, 49, 'L', CX + 13, 52.5, 'L', CX + 5, 47.5, 'L', CX - 2, 52, 'L', CX - 10, 47, 'L', CX - 17, 51.5, 'L', CX - w + 7, 54, 'L', CX - w + 4, 74), 72), fill: colour },
        { part: 'hair-gloss', d: path('M', CX - 20, 38, 'Q', CX - 6, 28, CX + 10, 30), stroke: gloss, width: 3, opacity: 0.55 },
      );
      break;
    case 3:
      front.push(
        { part: 'hair', d: path('M', CX - w, 72, 'L', CX - w + 1, 30, 'Q', CX - w + 2, top - 13, CX - w + 10, top - 14, 'L', CX + w - 10, top - 14, 'Q', CX + w - 2, top - 13, CX + w - 1, 30, 'L', CX + w, 72, 'L', CX + w - 4, 74, 'L', CX + w - 5.5, 52, 'L', CX + w - 9, 47, 'L', CX - w + 9, 47, 'L', CX - w + 5.5, 52, 'L', CX - w + 4, 74, 'Z'), fill: colour },
        { part: 'hair-fade', d: path('M', CX - w, 72, 'L', CX - w + 0.5, 50, 'L', CX - w + 5, 52, 'L', CX - w + 4, 74, 'Z', 'M', CX + w, 72, 'L', CX + w - 0.5, 50, 'L', CX + w - 5, 52, 'L', CX + w - 4, 74, 'Z'), fill: shade, opacity: 0.55 },
        { part: 'hair-gloss', d: path('M', CX - 18, top - 8, 'H', CX + 14), stroke: gloss, width: 3, opacity: 0.5 },
      );
      break;
    case 4:
      front.push(
        { part: 'hair', d: cap(8, path('L', CX + w - 4, 70, 'Q', CX + w - 6, 50, CX + 20, 45, 'Q', CX, 38.5, CX - 20, 45, 'Q', CX - w + 6, 50, CX - w + 4, 70), 68), fill: colour },
        { part: 'hair-gloss', d: path('M', CX - 17, 42, 'Q', CX - 15, 28, CX - 8, 22, 'M', CX - 5, 40, 'Q', CX - 3, 28, CX + 2, 21, 'M', CX + 9, 41, 'Q', CX + 10, 30, CX + 13, 24), stroke: gloss, width: 2.2, opacity: 0.6 },
      );
      break;
    case 5:
      back.push({ part: 'hair', d: ellipse(CX, 48, 49, 41), fill: colour });
      front.push(
        { part: 'hair', d: cap(6, fringe(46, 54), 72), fill: colour },
        { part: 'hair-gloss', d: path('M', CX - 30, 27, 'Q', CX - 14, 12, CX + 8, 13), stroke: gloss, width: 3.4, opacity: 0.5 },
      );
      break;
    case 6:
      back.push({ part: 'hair', d: path('M', CX - w - 3, 50, 'C', CX - w - 9, 90, CX - w - 11, 128, CX - w - 5, 158, 'L', CX + w + 5, 158, 'C', CX + w + 11, 128, CX + w + 9, 90, CX + w + 3, 50, 'Q', CX, 4, CX - w - 3, 50, 'Z'), fill: colour });
      front.push(
        { part: 'hair', d: cap(5, path('L', CX + w + 1, 96, 'Q', CX + w - 8, 62, CX + 4, 41, 'Q', CX - w + 8, 60, CX - w - 1, 96), 90), fill: colour },
        { part: 'hair-gloss', d: path('M', CX + 7, 34, 'Q', CX + 24, 42, CX + 29, 60, 'M', CX - 2, 34, 'Q', CX - 20, 40, CX - 27, 58), stroke: gloss, width: 2.3, opacity: 0.55 },
      );
      break;
    case 7:
      back.push({ part: 'hair', d: ellipse(CX + 3, top - 6, 13, 11), fill: colour });
      front.push(
        { part: 'hair', d: cap(3, fringe(44, 55), 70), fill: colour },
        { part: 'hair-tie', d: path('M', CX - 5, top + 0.5, 'Q', CX + 3, top + 4, CX + 11, top + 0.5), stroke: gloss, width: 3 },
      );
      break;
    case 8:
      front.push(
        { part: 'hair-fade', d: cap(0, fringe(46, 54)), fill: colour, opacity: 0.26 },
        { part: 'hair', d: path('M', CX - 10, 50, 'C', CX - 13, 34, CX - 13, top - 12, CX - 6, top - 17, 'Q', CX, top - 20, CX + 6, top - 17, 'C', CX + 13, top - 12, CX + 13, 34, CX + 10, 50, 'Q', CX, 44, CX - 10, 50, 'Z'), fill: colour },
        { part: 'hair-gloss', d: path('M', CX - 3, top - 10, 'Q', CX - 6, 26, CX - 4, 40), stroke: gloss, width: 2.6, opacity: 0.55 },
      );
      break;
    default:
      front.push({ part: 'hair', d: cap(1.5, path('L', CX + w - 4, 74, 'L', CX + w - 5, 52, 'Q', CX + 24, 37, CX + 15, 36, 'Q', CX + 9, 47, CX, 47, 'Q', CX - 9, 47, CX - 15, 36, 'Q', CX - 24, 37, CX - w + 5, 52, 'L', CX - w + 4, 74), 72), fill: colour, opacity: 0.94 });
  }
  return { back, front };
}

function beardShapes(code: FaceCode, h: HeadShape, dx: number, colour: string): Shape[] {
  const x = CX + dx * 1.2;
  const y = 109 + (h.chinY - 125) * 0.4;
  const moustache = path('M', x - 12, y - 3.4, 'Q', x - 6, y - 9.4, x, y - 6.6, 'Q', x + 6, y - 9.4, x + 12, y - 3.4, 'Q', x + 6, y - 4.6, x, y - 3.6, 'Q', x - 6, y - 4.6, x - 12, y - 3.4, 'Z');
  const drop = (extra: number) => ({ ...h, chinY: h.chinY + extra, jaw: h.jaw + 0.6, cheek: h.cheek + 0.6, chin: h.chin + 1 });
  /** Along the jaw from ear to ear; `inner` is how high the cheek edge comes in. */
  const jawline = (extra: number, inner: number, lip: number): string => {
    const b = drop(extra);
    return path(
      'M', CX + b.cheek, 84, 'C', CX + b.cheek, 94, CX + b.jaw + 2.5, b.jawY - 8, CX + b.jaw, b.jawY,
      'C', CX + b.jaw - 3, b.jawY + 10, CX + b.chin + 7, b.chinY, CX + b.chin, b.chinY, 'L', CX - b.chin, b.chinY,
      'C', CX - b.chin - 7, b.chinY, CX - b.jaw + 3, b.jawY + 10, CX - b.jaw, b.jawY,
      'C', CX - b.jaw - 2.5, b.jawY - 8, CX - b.cheek, 94, CX - b.cheek, 84,
      'L', CX - b.cheek + 4.5, 84, 'Q', CX - b.jaw + inner, 103, x - 14, lip,
      'Q', x, lip + 11, x + 14, lip, 'Q', CX + b.jaw - inner, 103, CX + b.cheek - 4.5, 84, 'Z',
    );
  };
  switch (code.facialHair) {
    case 1: return [{ part: 'beard', d: path('M', x - 9, y + 4.5, 'Q', x, y + 9, x + 9, y + 4.5, 'L', x + h.chin * 0.6 + 4, h.chinY + 2.5, 'Q', x, h.chinY + 6, x - h.chin * 0.6 - 4, h.chinY + 2.5, 'Z'), fill: colour }, { part: 'moustache', d: moustache, fill: colour }];
    case 2: return [{ part: 'beard', d: jawline(7, 7, y - 4.5), fill: colour }, { part: 'moustache', d: moustache, fill: colour }];
    case 3: return [{ part: 'moustache', d: moustache, fill: colour }];
    case 4: return [{ part: 'beard', d: jawline(1.5, 2.4, y + 5.5), fill: colour, opacity: 0.92 }];
    case 5: return [{ part: 'beard', d: jawline(12, 9, y - 5.5), fill: colour }, { part: 'moustache', d: moustache, fill: colour }];
    case 6: return [{ part: 'beard', d: path('M', x - 3.4, y + 4.4, 'H', x + 3.4, 'L', x + 2, y + 11.5, 'H', x - 2, 'Z'), fill: colour }];
    case 7: return [{ part: 'stubble', d: jawline(0.5, 6, y - 5), fill: colour, opacity: 0.3 }, { part: 'stubble', d: moustache, fill: colour, opacity: 0.3 }];
    default: return [];
  }
}

// ------------------------------------------------------------ ink, wear, harm

/** Scars and tattoos on the face, and the ink that goes with them on the body. */
function markShapes(code: FaceCode, h: HeadShape, dx: number, pale: string, shoulder: number): { face: Shape[]; body: Shape[] } {
  const scar = (d: string): Shape => ({ part: 'mark', d, stroke: pale, width: 2.6, opacity: 0.85 });
  const ink = (d: string, width = 2.6): Shape => ({ part: 'mark', d, stroke: INK, width, opacity: 0.62 });
  const body = (d: string, width = 4): Shape => ({ part: 'tattoo', d, stroke: INK, width, opacity: 0.55 });
  const arm = shoulder - 8;
  switch (code.marks) {
    case 1: return { face: [scar(path('M', 76 + dx, 91, 'L', 88 + dx, 99, 'M', 80 + dx, 97, 'L', 84 + dx, 93))], body: [] };
    case 2: return { face: [scar(path('M', 117 + dx, 90, 'L', 127 + dx, 97))], body: [] };
    case 3: return { face: [scar(path('M', 120 + dx, 62, 'L', 116 + dx, 73))], body: [] };
    case 4: return { face: [], body: [body(path('M', 86, 139, 'L', 92, 146, 'L', 98, 139, 'M', 102, 139, 'L', 108, 146, 'L', 114, 139), 3), body(path('M', 70, 171, 'Q', 100, 182, 130, 171, 'M', 76, 178, 'Q', 100, 188, 124, 178), 3.4)] };
    case 5: return { face: [ink(path('M', CX + h.temple - 9, 60, 'Q', CX + h.temple - 15, 68, CX + h.temple - 8, 77))], body: [body(path('M', CX + arm - 12, 158, 'Q', CX + arm + 8, 168, CX + arm - 4, 186, 'M', CX + arm - 2, 156, 'Q', CX + arm + 16, 170, CX + arm + 6, 190))] };
    case 6: return { face: [ink(path('M', 124 + dx, 91, 'h', 0.1, 'M', 129 + dx, 94, 'h', 0.1, 'M', 125 + dx, 97, 'h', 0.1), 4)], body: [body(path('M', 70, 160, 'h', 0.1, 'M', 80, 164, 'h', 0.1, 'M', 90, 167, 'h', 0.1, 'M', 110, 167, 'h', 0.1, 'M', 120, 164, 'h', 0.1, 'M', 130, 160, 'h', 0.1), 5)] };
    case 7: return { face: [ink(path('M', 72, 103, 'L', 80, 107, 'L', 75, 114))], body: [body(path('M', CX - arm - 6, 166, 'L', CX - arm + 6, 174, 'L', CX - arm - 6, 182, 'M', CX - arm - 5, 178, 'L', CX - arm + 7, 186, 'L', CX - arm - 5, 194))] };
    case 8: return { face: [ink(path('M', 114, 115, 'L', 124, 107, 'M', 117, 118, 'L', 127, 110), 2.4)], body: [body(path('M', CX + arm - 10, 186, 'L', CX + arm + 18, 190, 'M', CX + arm - 10, 194, 'L', CX + arm + 18, 198), 4.4)] };
    case 9: return { face: [ink(path('M', 88 + dx, 55, 'H', 112 + dx), 2.8)], body: [body(path('M', 100, 160, 'V', 192, 'M', 90, 170, 'H', 110), 4)] };
    case 10: return { face: [ink(path('M', CX - h.temple + 7, 62, 'V', 76, 'M', CX - h.temple + 12, 64, 'V', 74))], body: [body(path('M', CX - arm - 14, 184, 'L', CX - arm + 10, 180, 'M', CX - arm - 15, 192, 'L', CX - arm + 9, 188, 'M', CX - arm - 16, 200, 'L', CX - arm + 8, 196), 4)] };
    case 11: return { face: [ink(path('M', 126 + dx, 88, 'Q', 133 + dx, 94, 125 + dx, 99))], body: [body(path('M', 74, 166, 'Q', 66, 182, 84, 186, 'Q', 96, 186, 90, 174), 3.6)] };
    default: return { face: [], body: [] };
  }
}

function wearShapes(wear: WearLayers, h: HeadShape, dx: number, line: string, pale: string, shade: string): Shape[] {
  const shapes: Shape[] = [];
  if (wear.weathering > 0) {
    shapes.push({ part: 'wear-years', d: path('M', 78 + dx, 88, 'Q', 85 + dx, 91, 91 + dx, 88, 'M', 109 + dx, 88, 'Q', 115 + dx, 91, 122 + dx, 88), stroke: line, width: 1.6, opacity: 0.22 + wear.weathering * 0.13 });
    if (wear.weathering > 1) shapes.push({ part: 'wear-years', d: path('M', 84 + dx, 55, 'Q', 100 + dx, 52, 116 + dx, 55), stroke: line, width: 1.6, opacity: 0.45 });
    if (wear.weathering > 2) shapes.push({ part: 'wear-years', d: path('M', 88 + dx, 60, 'Q', 100 + dx, 57.5, 112 + dx, 60, 'M', 84 + dx, 97, 'Q', 80 + dx, 103, 82 + dx, 109, 'M', 116 + dx, 97, 'Q', 120 + dx, 103, 118 + dx, 109), stroke: line, width: 1.6, opacity: 0.45 });
  }
  if (wear.browScarring > 0) shapes.push({ part: 'wear-brow', d: path('M', 79 + dx, 62, 'L', 83 + dx, 72), stroke: pale, width: 2.6 });
  if (wear.browScarring > 1) shapes.push({ part: 'wear-brow', d: path('M', 75.5 + dx, 64, 'L', 78 + dx, 71), stroke: pale, width: 2.2 });
  if (wear.browScarring > 2) shapes.push({ part: 'wear-brow', d: path('M', 122 + dx, 62, 'L', 118 + dx, 72), stroke: pale, width: 2.6 });
  for (let ear = 0; ear < wear.cauliflowerEar; ear++) {
    const side = ear === 0 ? 1 : -1;
    const x = CX + side * (h.cheek + 4);
    shapes.push({ part: 'wear-ear', d: path('M', x, 72, 'Q', x + side * 6, 76, x + side * 2, 82, 'Q', x + side * 5, 88, x - side, 91), stroke: shade, width: 4.4 });
  }
  return shapes;
}

const BLOOD = '#A11218';
const BRUISE = '#6B2140';

function damageShapes(damage: Damage, h: HeadShape, dx: number, chinY: number): Shape[] {
  const shapes: Shape[] = [];
  if (damage.swelling > 0) {
    shapes.push({ part: 'bruise', d: ellipse(120 + dx, 92, 9.5, 6.4), fill: BRUISE, opacity: 0.3 + damage.swelling * 0.07 });
  }
  if (damage.swelling > 1) shapes.push({ part: 'swollen-eye', d: ellipse(115 + dx, 79.5, 12.5, 9), fill: BRUISE, opacity: 0.44 });
  if (damage.swelling > 2) {
    shapes.push(
      { part: 'bruise', d: ellipse(81 + dx, 93, 9, 6), fill: BRUISE, opacity: 0.42 },
      { part: 'bruise', d: ellipse(85 + dx, 86, 9, 3.4), fill: BRUISE, opacity: 0.4 },
    );
  }
  if (damage.cut > 0) {
    shapes.push({ part: 'cut', d: path('M', 75 + dx, 64, 'Q', 81 + dx, 63, 87 + dx, 67), stroke: BLOOD, width: 2.6 });
    shapes.push({ part: 'blood', d: path('M', 76 + dx, 64.5, 'C', 73 + dx, 70, 73 + dx, 75, 74.5 + dx, 80 + damage.cut * 2), stroke: BLOOD, width: 1.9 });
  }
  if (damage.cut > 1) shapes.push({ part: 'blood', d: path('M', 74.5 + dx, 82, 'C', 73 + dx, 91, 77 + dx, 97, 76 + dx, 105, 'M', 79 + dx, 65, 'C', 79 + dx, 69, 77.5 + dx, 71, 78 + dx, 74), stroke: BLOOD, width: 2.1 });
  if (damage.cut > 2) shapes.push({ part: 'blood', d: path('M', 76 + dx, 104, 'C', 78 + dx, 111, 82 + dx, 115, 85 + dx, chinY - 3, 'M', 73 + dx, 84, 'C', 69 + dx, 90, CX - h.cheek + 5, 97, CX - h.jaw + 1, h.jawY - 4), stroke: BLOOD, width: 2.3 });
  if (damage.nose) shapes.push({ part: 'blood', d: path('M', 97 + dx, 99, 'Q', 95.5 + dx, 103, 96.5 + dx, 106), stroke: BLOOD, width: 2 });
  return shapes;
}

function sweatShapes(amount: number): Shape[] {
  if (amount === 0) return [];
  const drops = amount === 1 ? [[76, 52], [127, 70]] : [[76, 50], [127, 68], [70, 88], [113, 48], [131, 98]];
  return drops.map(([x, y]) => ({
    part: 'sweat', fill: '#CFE4F2', opacity: 0.8,
    d: path('M', x, y, 'q', 3.4, 5, 0, 7, 'q', -3.4, -2, 0, -7, 'Z'),
  }));
}

// ---------------------------------------------------------------------- body

const BUILDS = [
  { shoulder: 56, neck: 18, waist: 33, arm: 19 }, { shoulder: 61, neck: 20, waist: 36, arm: 21.5 },
  { shoulder: 66, neck: 22, waist: 40, arm: 24 }, { shoulder: 72, neck: 24.5, waist: 45, arm: 27 },
  { shoulder: 77, neck: 27, waist: 52, arm: 30 },
] as const;

/** A limb: two strokes, the lower one the outline. */
function limb(part: string, d: string, width: number, skin: string, line: string): Shape[] {
  return [
    { part: `${part}-line`, d, stroke: line, width: width + 3 },
    { part, d, stroke: skin, width },
  ];
}

function gloveShapes(x: number, y: number, side: 1 | -1, lean: number, colour: string): Shape[] {
  const dark = mix(colour, '#000000', 0.34);
  const light = mix(colour, '#FFFFFF', 0.22);
  // Local space: fist up, thumb towards the middle of the body.
  const at = (px: number, py: number): [number, number] => {
    const a = (lean * side * Math.PI) / 180;
    const lx = px * side;
    return [x + lx * Math.cos(a) - py * Math.sin(a), y + lx * Math.sin(a) + py * Math.cos(a)];
  };
  const p = (px: number, py: number) => at(px, py).map(n).join(' ');
  return [
    { part: 'glove', fill: colour, stroke: dark, width: 2, d: `M ${p(-14, 10)} C ${p(-18, -2)} ${p(-17, -15)} ${p(-6, -17)} C ${p(2, -19)} ${p(14, -17)} ${p(16, -7)} C ${p(18, 2)} ${p(15, 10)} ${p(13, 14)} L ${p(-11, 14)} Z` },
    { part: 'glove-thumb', fill: light, stroke: dark, width: 1.6, d: `M ${p(-13, 6)} C ${p(-20, 2)} ${p(-20, -9)} ${p(-13, -10)} C ${p(-7, -10)} ${p(-5, -2)} ${p(-6, 4)} Z` },
    { part: 'glove-seam', stroke: dark, width: 1.6, opacity: 0.8, d: `M ${p(-3, -17)} L ${p(-2, -6)} M ${p(4, -17.5)} L ${p(4.5, -6)} M ${p(11, -15)} L ${p(11, -5)}` },
    { part: 'glove-strap', fill: light, stroke: dark, width: 1.4, d: `M ${p(-12, 13)} L ${p(13.5, 13)} L ${p(12.5, 22)} L ${p(-11, 22)} Z` },
  ];
}

// ------------------------------------------------------------------ the whole

/** Everything, back to front. Pure: same code and state, same shapes. */
export function drawFigure(code: FaceCode, state: Partial<FigureState> = {}): Figure {
  const s: FigureState = {
    expression: 'neutral', damage: NO_DAMAGE, wear: NO_WEAR, turn: 0, shorts: '#22222A', gloves: '#1B1B20', ...state,
  };
  const pose = POSES[s.expression];
  const h = HEADS[code.head];
  const b = BUILDS[code.build];
  const skin = SKIN_TONES[code.skin];
  const shade = mix(skin, '#2A0F0A', 0.26);
  const light = mix(skin, '#FFF1DC', 0.2);
  const line = mix(skin, '#1C0A06', 0.66);
  const pale = mix(skin, '#FFE9D2', 0.5);
  const hair = HAIR_COLORS[code.hairColor];
  const gloss = mix(hair, '#FFFFFF', 0.28);
  const dx = s.turn * 7;
  const S = b.shoulder;
  const N = b.neck;
  const { back, front: hairFront } = hairShapes(code, h, hair, gloss, skin);
  const ink = markShapes(code, h, dx, pale, S);

  // --- body
  const body: Shape[] = [];
  if (code.gear === 7) body.push({ part: 'hood', d: path('M', CX - S * 0.7, 156, 'Q', CX - 44, 108, CX - 36, 104, 'H', CX + 36, 'Q', CX + 44, 108, CX + S * 0.7, 156, 'Z'), fill: '#3A3F4A' });
  const torso = (side: 1 | -1) => path(
    'L', CX + side * N, 134, 'C', CX + side * (N + 4), 145, CX + side * S * 0.6, 147, CX + side * (S - 7), 153,
    'C', CX + side * (S + 4), 157, CX + side * (S + 3), 176, CX + side * (S - 9), 192,
    'C', CX + side * (S - 14), 220, CX + side * (b.waist + 4), 236, CX + side * b.waist, 268,
  );
  const outline = `M ${CX} 108 ${torso(1)} ${path('L', CX - b.waist, 268)} ${path(
    'C', CX - b.waist - 4, 236, CX - S + 14, 220, CX - S + 9, 192, 'C', CX - S - 3, 176, CX - S - 4, 157, CX - S + 7, 153,
    'C', CX - S * 0.6, 147, CX - N - 4, 145, CX - N, 134, 'L', CX, 108, 'Z',
  )}`;
  body.push(
    { part: 'torso', d: outline, fill: skin, stroke: line, width: 2.6 },
    { part: 'torso-shade', d: path('M', CX + N * 0.3, 128, 'L', CX + N, 134, 'C', CX + N + 4, 145, CX + S * 0.6, 147, CX + S - 7, 153, 'C', CX + S + 4, 157, CX + S + 3, 176, CX + S - 9, 192, 'C', CX + S - 14, 220, CX + b.waist + 4, 236, CX + b.waist, 268, 'H', CX + b.waist * 0.42, 'C', CX + b.waist * 0.5, 226, CX + S * 0.5, 190, CX + S * 0.34, 164, 'Z'), fill: shade, opacity: 0.45 },
    { part: 'neck-shade', d: path('M', CX - N, 122, 'Q', CX, h.chinY + 21, CX + N, 122, 'L', CX + N, 134, 'Q', CX, h.chinY + 27, CX - N, 134, 'Z'), fill: shade, opacity: 0.85 },
    { part: 'collar', d: path('M', CX - 9, 154, 'Q', CX - S * 0.35, 149, CX - S * 0.62, 153, 'M', CX + 9, 154, 'Q', CX + S * 0.35, 149, CX + S * 0.62, 153), stroke: line, width: 2, opacity: 0.55 },
    { part: 'chest', d: path('M', CX - S * 0.74, 184, 'Q', CX - S * 0.38, 203, CX - 3, 190, 'M', CX + S * 0.74, 184, 'Q', CX + S * 0.38, 203, CX + 3, 190, 'M', CX, 168, 'V', 246), stroke: line, width: 2.1, opacity: 0.5 },
    { part: 'abs', d: path('M', CX - 15, 212, 'Q', CX, 216, CX + 15, 212, 'M', CX - 15, 229, 'Q', CX, 233, CX + 15, 229), stroke: line, width: 1.8, opacity: code.build > 3 ? 0.16 : 0.36 },
    ...ink.body,
  );
  if (s.shirt) {
    body.push(
      { part: 'shirt', d: `${path('M', CX - N - 2, 142, 'Q', CX, 170, CX + N + 2, 142)} ${path('C', CX + N + 8, 146, CX + S * 0.6, 147, CX + S - 6, 152, 'C', CX + S + 7, 157, CX + S + 8, 180, CX + S + 2, 202, 'L', CX + b.waist + 8, 268, 'H', CX - b.waist - 8, 'L', CX - S - 2, 202, 'C', CX - S - 8, 180, CX - S - 7, 157, CX - S + 6, 152, 'C', CX - S * 0.6, 147, CX - N - 8, 146, CX - N - 2, 142, 'Z')}`, fill: s.shirt, stroke: mix(s.shirt, '#000000', 0.45), width: 2.6 },
      { part: 'shirt-collar', d: path('M', CX - N - 2, 142, 'Q', CX, 170, CX + N + 2, 142), stroke: mix(s.shirt, '#FFFFFF', 0.35), width: 3.4 },
      { part: 'shirt-fold', d: path('M', CX - S + 10, 196, 'L', CX - S + 15, 232, 'M', CX + S - 10, 196, 'L', CX + S - 15, 232), stroke: mix(s.shirt, '#000000', 0.45), width: 2, opacity: 0.6 },
    );
  }
  const trim = mix(s.shorts, '#FFFFFF', 0.3);
  body.push(
    { part: 'shorts', d: path('M', CX - b.waist - 3, 260, 'H', CX + b.waist + 3, 'L', CX + b.waist + 14, 302, 'H', CX - b.waist - 14, 'Z'), fill: s.shorts, stroke: mix(s.shorts, '#000000', 0.4), width: 2 },
    { part: 'shorts-band', d: path('M', CX - b.waist - 3, 260, 'H', CX + b.waist + 3, 'L', CX + b.waist + 4.5, 271, 'H', CX - b.waist - 4.5, 'Z'), fill: trim },
  );
  if (code.gear === 4) body.push({ part: 'chain', d: path('M', CX - N - 2, 138, 'Q', CX - 12, 166, CX, 169, 'Q', CX + 12, 166, CX + N + 2, 138), stroke: '#D9A93B', width: 3.2 }, { part: 'chain', d: ellipse(CX, 173, 4, 4.6), fill: '#D9A93B' });
  if (code.gear === 3) body.push({ part: 'towel', d: path('M', CX - N - 9, 132, 'Q', CX - N - 21, 150, CX - N - 17, 196, 'H', CX - N + 3, 'Q', CX - N - 3, 158, CX - 3, 150, 'Q', CX + N + 3, 158, CX + N - 3, 196, 'H', CX + N + 17, 'Q', CX + N + 21, 150, CX + N + 9, 132, 'Q', CX, 158, CX - N - 9, 132, 'Z'), fill: '#E9E4D6', stroke: '#B9B09A', width: 1.8 });
  if (code.gear === 7) body.push({ part: 'cord', d: path('M', CX - 12, 150, 'V', 186, 'M', CX + 12, 150, 'V', 180), stroke: '#E9E4D6', width: 2.6 });

  // --- arms: upper arm, forearm, glove, by pose
  const front: Shape[] = [];
  const reach = {
    guard: { elbow: [S + 3, 232], hand: [25, 176], lean: 8 },
    low: { elbow: [S + 7, 232], hand: [31, 212], lean: 24 },
    up: { elbow: [S + 15, 128], hand: [S + 6, 66], lean: -6 },
    down: { elbow: [S + 8, 236], hand: [S + 4, 300], lean: 180 },
  }[pose.arms];
  for (const side of s.shirt ? [] : [-1, 1] as const) {
    const shoulder = [CX + side * (S - 7), 168];
    const elbow = [CX + side * reach.elbow[0], reach.elbow[1]];
    const hand = [CX + side * reach.hand[0], reach.hand[1]];
    const wrist = [hand[0] + (elbow[0] - hand[0]) * 0.24, hand[1] + (elbow[1] - hand[1]) * 0.24];
    const tone = side === 1 ? mix(skin, shade, 0.55) : skin;
    const upper = limb('upper-arm', path('M', shoulder[0], shoulder[1], 'L', elbow[0], elbow[1]), b.arm, tone, line);
    const fore = limb('forearm', path('M', elbow[0], elbow[1], 'L', wrist[0], wrist[1]), b.arm * 0.84, side === 1 ? mix(skin, shade, 0.3) : mix(skin, light, 0.5), line);
    const target = pose.arms === 'up' ? back : front;
    target.push(...upper, ...fore, ...gloveShapes(hand[0], hand[1], side, reach.lean, s.gloves));
  }

  // --- head
  const head: Shape[] = [];
  for (const side of [-1, 1] as const) {
    // Turning away hides the far ear.
    if (s.turn * side > 0.5) continue;
    const x = CX + side * (h.cheek + 2);
    head.push(
      { part: 'ear', d: ellipse(x, 82, 6.4, 11), fill: side === 1 ? shade : skin, stroke: line, width: 2.2 },
      { part: 'ear-fold', d: path('M', x + side * 1, 76, 'Q', x + side * 3.6, 82, x, 87), stroke: line, width: 1.6, opacity: 0.6 },
    );
    if (code.gear === 2) head.push({ part: 'tape', d: path('M', x - side * 4, 76, 'L', x + side * 6, 73.5, 'L', x + side * 7, 78.5, 'L', x - side * 3, 81, 'Z', 'M', x - side * 4, 85, 'L', x + side * 6, 84.5, 'L', x + side * 5, 89.5, 'L', x - side * 4, 90, 'Z'), fill: '#E9E4D6', stroke: '#A89F89', width: 1 });
  }
  head.push(
    { part: 'skull', d: skull(h), fill: skin, stroke: line, width: 2.6 },
    { part: 'face-shade', d: `M ${n(CX + h.temple * 0.62)} ${n(h.top + 9)} ${path('C', CX + h.temple * 0.9, h.top + 14, CX + h.temple, h.top + 22, CX + h.temple, 62, 'C', CX + h.temple, 70, CX + h.cheek, 76, CX + h.cheek, 84, 'C', CX + h.cheek, 94, CX + h.jaw + 2.5, h.jawY - 8, CX + h.jaw, h.jawY, 'C', CX + h.jaw - 3, h.jawY + 10, CX + h.chin + 7, h.chinY, CX + h.chin, h.chinY, 'H', CX - h.chin * 0.5, 'C', CX + h.jaw * 0.5, h.chinY - 6, CX + h.jaw * 0.66, 104, CX + h.cheek * 0.68, 92, 'C', CX + h.cheek * 0.8, 78, CX + h.temple * 0.84, 62, CX + h.temple * 0.62, h.top + 9, 'Z')}`, fill: shade, opacity: 0.5 },
    { part: 'face-light', d: path('M', CX - h.temple * 0.72, 56, 'Q', CX - h.temple * 0.5, 47, CX - 6, 47, 'Q', CX - h.temple * 0.5, 52, CX - h.temple * 0.6, 62, 'Z'), fill: light, opacity: 0.55 },
  );
  head.push(...ink.face.filter((shape) => shape.stroke === INK));
  for (const side of [-1, 1] as const) {
    head.push(...eyeShapes(code, pose, side, dx, line, shade, side === 1 && s.damage.swelling > 1));
  }
  head.push(...noseShapes(code, s.wear, s.turn, dx, line, shade));
  head.push(...beardShapes(code, h, dx, hair));
  head.push(...mouthShapes(code, pose, h.chinY, dx, line, mix(skin, '#8E2F2A', 0.45), code.gear === 1));
  const browColour = mix(hair, line, code.hairColor === 5 ? 0.35 : 0.18);
  for (const side of [-1, 1] as const) head.push(browShape(code, pose, side, dx, browColour));
  head.push(...ink.face.filter((shape) => shape.stroke !== INK));
  head.push(...hairFront);
  if (code.gear === 5) head.push({ part: 'headband', d: path('M', CX - h.temple - 1.6, 51, 'Q', CX, 41, CX + h.temple + 1.6, 51, 'V', 60, 'Q', CX, 50, CX - h.temple - 1.6, 60, 'Z'), fill: '#C93A2E', stroke: '#7C1B14', width: 1.5 });
  if (code.gear === 6) head.push({ part: 'plug', d: path('M', 97.5 + dx, 99, 'h', 4.6, 'v', 5.5, 'h', -4.6, 'Z'), fill: '#F0EADC', stroke: '#B9B09A', width: 1.2 });
  head.push(...wearShapes(s.wear, h, dx, line, pale, shade));
  // Swelling a career carried in from its last fight, under tonight's.
  const swelling = Math.max(s.damage.swelling, s.wear.swelling) as Damage['swelling'];
  head.push(...damageShapes({ ...s.damage, swelling }, h, dx, h.chinY));
  head.push(...sweatShapes(s.damage.sweat));

  return { back, body, head, front, tilt: pose.tilt };
}
