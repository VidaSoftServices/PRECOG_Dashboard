import type { TelemetryPoint } from '@/api/hooks/telemetry';

/** The anomaly level of a reading as the charts mark it: 0 none, 1 warning, 2 critical (a bidirectional reading has the Above / Below pair instead). */
export function anomalyLevelOf(point: TelemetryPoint): number {
  return point.anomaly ?? Math.max(point.anomalyAbove ?? 0, point.anomalyBelow ?? 0);
}

/** True when a chart of these readings shows at least one anomaly marker: a reading that is drawn (it has a value) and has an anomaly level. */
export function hasVisibleAnomaly(points: readonly TelemetryPoint[] | undefined): boolean {
  return (points ?? []).some((point) => point.actual !== null && point.actual !== undefined && anomalyLevelOf(point) > 0);
}
