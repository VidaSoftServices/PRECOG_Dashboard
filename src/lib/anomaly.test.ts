import { describe, it, expect } from 'vitest';
import { hasVisibleAnomaly } from './anomaly';
import type { TelemetryPoint } from '@/api/hooks/telemetry';

const point = (fields: Partial<TelemetryPoint>): TelemetryPoint => ({ sensorId: 1, measured: 't', actual: 1, ...fields });

describe('hasVisibleAnomaly', () => {
  it('is true only for a reading the chart draws with an anomaly marker', () => {
    expect(hasVisibleAnomaly([point({}), point({ anomaly: 1 })])).toBe(true);
    expect(hasVisibleAnomaly([point({ anomalyBelow: 2 })])).toBe(true); // bidirectional readings have the Above / Below pair
    expect(hasVisibleAnomaly([point({ anomaly: 0, anomalyAbove: 2 })])).toBe(false);
    expect(hasVisibleAnomaly([point({ anomaly: 2, actual: null })])).toBe(false);
    expect(hasVisibleAnomaly([point({ anomaly: null })])).toBe(false);
    expect(hasVisibleAnomaly([])).toBe(false);
    expect(hasVisibleAnomaly(undefined)).toBe(false);
  });
});
