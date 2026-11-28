import { describe, it, expect } from 'vitest';
import { newestWithValues } from './aggregatedPoints';
import type { TelemetryPoint } from './telemetry';

const points = (values: (number | null)[]): TelemetryPoint[] => values.map((actual, i) => ({ sensorId: 1, measured: `t${i}`, actual }));

describe('newestWithValues', () => {
  it('keeps the newest buckets that have a value, with the gaps between them', () => {
    expect(newestWithValues(points([1, 2, null, 3, null, 4]), 3).map((p) => p.actual)).toEqual([2, null, 3, null, 4]);
    expect(newestWithValues(points([5, 6, 7]), 2).map((p) => p.actual)).toEqual([6, 7]);
  });

  it('keeps everything when there are not that many', () => {
    expect(newestWithValues(points([null, 1]), 20)).toHaveLength(2);
    expect(newestWithValues([], 20)).toEqual([]);
  });
});
