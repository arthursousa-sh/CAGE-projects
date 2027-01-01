// M10/M13 — the weight cut across a camp: weight cards fill one bar, fight week
// reads it once, and how much is enough depends on the division.

import { describe, expect, it } from 'vitest';
import { cutThreshold, divisionIndex, DIVISIONS } from '../src/career/divisions';
import { cutLabel, cutQualityOf } from '../src/career/weightcut';
import { resolveWeek } from '../src/career/week';
import { balance } from '../src/content';
import { resolveCutPenalty } from '../src/engine/weightcut';
import type { CareerState } from '../src/state/store';
import { onFightWeek, prospect } from './support/autoplay';

const ready = onFightWeek(prospect('CUTSEED001'));
const camp: CareerState = {
  ...ready, homeDivision: 'welterweight',
  player: { ...ready.player!, weightClass: 'welterweight' },
  booking: { ...ready.booking!, weeksLeft: 4 },
};
const inDivision = (weightClass: string): CareerState => ({ ...camp, player: { ...camp.player!, weightClass } });

describe('weight cards decide the cut', () => {
  it('a camp that never touches the scale botches it', () => {
    let career = camp;
    for (let week = 0; week < 4; week++) career = resolveWeek(career, ['striking', 'striking']).career;
    expect(cutQualityOf(career)).toBe('botched');
    expect(resolveCutPenalty(cutQualityOf(career), balance)).toBeLessThan(1);
  });

  it('two weight cards make a clean cut at the natural weight, wherever they fall', () => {
    const early = resolveWeek(camp, ['weight', 'weight']).career;
    const split = resolveWeek(resolveWeek(camp, ['weight']).career, ['weight']).career;
    for (const career of [early, split]) {
      expect(cutQualityOf(career)).toBe('clean');
      expect(resolveCutPenalty(cutQualityOf(career), balance)).toBe(1);
    }
  });

  it('reads the bar at the threshold, inclusive', () => {
    expect(cutQualityOf({ ...camp, weightCutProgress: cutThreshold(camp) })).toBe('clean');
    expect(cutQualityOf({ ...camp, weightCutProgress: cutThreshold(camp) - 1 })).toBe('botched');
  });
});

describe('a division away from home changes what the scale asks', () => {
  it('asks more one division down and less one division up', () => {
    const at = divisionIndex('welterweight');
    const down = cutThreshold(inDivision(DIVISIONS[at - 1].id));
    const up = cutThreshold(inDivision(DIVISIONS[at + 1].id));
    expect(down).toBeGreaterThan(cutThreshold(camp));
    expect(up).toBeLessThan(cutThreshold(camp));
    expect(up).toBeGreaterThanOrEqual(0);
    // Hard, never impossible: a full bar always makes weight.
    for (const { id } of DIVISIONS) expect(cutThreshold(inDivision(id))).toBeLessThanOrEqual(100);
  });
});

it('names both results', () => {
  expect(cutLabel('clean')).not.toBe(cutLabel('botched'));
});
