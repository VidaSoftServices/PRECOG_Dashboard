import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrap } from '@/api/client';
import { fetchAndCacheTelemetryTrailingBatch, type TrailingBatchSensor } from '@/api/hooks/telemetry';

/** Most Sensors one call may name (the largest page of Live Monitoring). */
const MAX_SENSORS = 50;
/** How many of a level's newest values (and of the raw readings) a card's chart shows. */
export const CARD_VALUES = 20;

/** An aggregation level of a Sensor that has an anomaly among its newest values. */
export interface LevelAnomaly {
  sensorId: number;
  policyId: number;
}

/**
 * "Show only anomalies": looks for anomalies in EVERY Sensor of the filter, not only the page shown, because only the Sensors with an anomaly are listed. For
 * every 50 Sensors it reads the newest 20 raw readings (into the very query each card subscribes to, so a card has its data at once) and asks which of their
 * aggregation levels have an anomaly among the newest 20 buckets; the answer is the latter (the raw anomalies are judged from the readings themselves, with
 * the chart's own marker rule). Only while the switch is on; repeated every `refetchMs` while the page refreshes.
 */
export function useAnomalyScan(deviceId: number | undefined, sensors: readonly TrailingBatchSensor[], enabled: boolean, refetchMs: number | undefined) {
  const queryClient = useQueryClient();
  const sorted = [...sensors].sort((a, b) => a.id - b.id);
  return useQuery({
    queryKey: ['anomaly-scan', deviceId ?? -1, sorted.map((s) => `${s.id}:${s.family}`).join(',')] as const,
    enabled: enabled && deviceId !== undefined && sorted.length > 0,
    refetchInterval: refetchMs,
    queryFn: async ({ signal }): Promise<LevelAnomaly[]> => {
      const levels: LevelAnomaly[] = [];
      // One chunk after the other on purpose: never a burst of requests against the API rate limit.
      for (let from = 0; from < sorted.length; from += MAX_SENSORS) {
        const chunk = sorted.slice(from, from + MAX_SENSORS);
        await fetchAndCacheTelemetryTrailingBatch(queryClient, { deviceId: deviceId!, sensors: chunk, periods: CARD_VALUES }, signal);
        const rows = unwrap(
          await apiClient.GET('/api/Devices/{deviceId}/AggregationPolicies/RecentAnomalies', {
            params: { path: { deviceId: deviceId! }, query: { sensorIds: chunk.map((s) => s.id), buckets: CARD_VALUES } },
            signal,
          }),
        );
        levels.push(...rows.map((r) => ({ sensorId: r.sensorId!, policyId: r.policyId! })));
      }
      return levels;
    },
  });
}
