import { useQuery, type QueryClient, useQueries } from '@tanstack/react-query';
import { apiClient, isAbort, unwrap } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { components } from '@/api/schema.generated';
import { toApiIso } from '@/lib/dateTime';
import { POLL_INTERVALS_MS } from '@/lib/pollIntervals';

export type TelemetryFamily = 'continuous' | 'periodic' | 'bidirectionalContinuous' | 'bidirectionalPeriodic';

/**
 * One normalized point shape for every telemetry family, used by the shared
 * chart components (see src/components/charts). Curve/BiCurve reads come
 * back as {sensorId, curvePeriod, outputData:[...]} wrapper arrays (one
 * curve run has many points); Signal/BiSignal reads come back flat, one
 * point per Period. Both are flattened into this one shape here, once, so
 * nothing downstream needs to know which family it's looking at.
 */
export interface TelemetryPoint {
  sensorId: number;
  curvePeriod?: number;
  period?: number;
  measured?: string;
  actual?: number | null;
  target?: number | null;
  tolerance?: number | null;
  targetAbove?: number | null;
  toleranceAbove?: number | null;
  targetBelow?: number | null;
  toleranceBelow?: number | null;
  upperControlLimit3S?: number | null;
  upperControlLimit2S?: number | null;
  lowerControlLimit2S?: number | null;
  lowerControlLimit3S?: number | null;
  analysed?: boolean;
  anomaly?: number | null;
  anomalyAbove?: number | null;
  anomalyBelow?: number | null;
}

export function isBidirectionalFamily(family: TelemetryFamily): boolean {
  return family === 'bidirectionalContinuous' || family === 'bidirectionalPeriodic';
}

export function isCurveFamily(family: TelemetryFamily): boolean {
  return family === 'periodic' || family === 'bidirectionalPeriodic';
}

function normalizeFlat(
  sensorId: number,
  rows: (components['schemas']['SignalOutputData'] | components['schemas']['BiSignalOutputData'])[],
): TelemetryPoint[] {
  return rows.map((row) => ({ ...row, sensorId, period: row.period ?? undefined }));
}

/**
 * The trailing readings of one Sensor, OLDEST first. The API returns them newest first; Live Monitoring's card takes the last element
 * as "the latest reading" and a chart draws left to right, so they are put in time order here, once.
 */
function normalizeTrailing(
  sensorId: number,
  rows: (components['schemas']['SignalOutputData'] | components['schemas']['BiSignalOutputData'])[],
): TelemetryPoint[] {
  return normalizeFlat(sensorId, rows).sort((a, b) => Date.parse(a.measured ?? '') - Date.parse(b.measured ?? ''));
}

function normalizeCurve(
  rows: (components['schemas']['CurveOutputData'] | components['schemas']['BiCurveOutputData'])[],
): TelemetryPoint[] {
  return rows.flatMap((run) =>
    (run.outputData ?? []).map((point) => ({
      ...point,
      sensorId: run.sensorId!,
      curvePeriod: run.curvePeriod ?? undefined,
      period: point.period ?? undefined,
    })),
  );
}

interface TrailingArgs {
  family: TelemetryFamily;
  deviceId: number | undefined;
  sensorId: number | undefined;
  periods: number;
}

/**
 * The actual GET call, extracted from the hook below so Live Monitoring's
 * own orchestrator (`useLiveMonitoringSchedule.ts`) can trigger exactly the
 * same fetch imperatively via `queryClient.fetchQuery` - never a second,
 * divergent copy of this request-building logic, and never a raw `fetch`
 * (AGENTS.md: all API access goes through `apiClient`).
 *
 * `endDate` is deliberately not a caller-supplied argument - "trailing
 * periods" always means ending *now*, computed fresh at the moment this
 * actually runs, and is intentionally NOT part of the cache key (see
 * `queryKeys.ts`'s `telemetryTrailing` comment): a real bug this rewrite
 * fixed had it in both the request and the key, so every render produced a
 * logically "new" query the cache had never seen before, each one eligible
 * to auto-fetch on its own.
 */
async function fetchTelemetryTrailingPeriods(
  { family, deviceId, sensorId, periods }: TrailingArgs,
  signal?: AbortSignal,
): Promise<TelemetryPoint[]> {
  const endDate = toApiIso(new Date());
  if (isBidirectionalFamily(family)) {
    const data = unwrap(
      await apiClient.GET('/api/BiDirectionalContinuous/MeasuredTrailingPeriods', {
        params: { query: { deviceId, sensorId, endDate, periods } },
        signal,
      }),
    );
    return normalizeTrailing(sensorId!, data);
  }
  const data = unwrap(
    await apiClient.GET('/api/Continuous/MeasuredTrailingPeriods', {
      params: { query: { deviceId, sensorId, endDate, periods } },
      signal,
    }),
  );
  return normalizeTrailing(sensorId!, data);
}

/** A Sensor of the Device and the telemetry family it is read as (see `familyFor`). */
export interface TrailingBatchSensor {
  id: number;
  family: TelemetryFamily;
}

/**
 * ONE request for the newest readings of several Signal Sensors of one Device: `GET /api/Continuous/MeasuredTrailingPeriodsBatch`
 * (the API reads them in one request whatever their number). Returns the readings per requested Sensor id, oldest first;
 * a Sensor without data maps to an empty list. `endDate` is "now", as for the single read.
 */
async function fetchTelemetryTrailingBatchRows(
  deviceId: number,
  sensorIds: number[],
  periods: number,
  signal?: AbortSignal,
): Promise<Map<number, TelemetryPoint[]>> {
  const data = unwrap(
    await apiClient.GET('/api/Continuous/MeasuredTrailingPeriodsBatch', {
      params: { query: { deviceId, sensorIds, endDate: toApiIso(new Date()), periods } },
      signal,
    }),
  );
  const bySensor = new Map<number, typeof data>(sensorIds.map((id) => [id, []]));
  for (const row of data) {
    if (row.sensorId != null) bySensor.get(row.sensorId)?.push(row);
  }
  return new Map([...bySensor].map(([id, rows]) => [id, normalizeTrailing(id, rows)]));
}

/**
 * The one supported "bounded latest value" mechanism (decision #8):
 * MeasuredTrailingPeriods with a small `periods` count. There is no
 * dedicated single-reading endpoint - periods=1 is the efficient path,
 * confirmed adequate rather than a missing capability. Only meaningful for
 * the two continuous families - Periodic Devices have no trailing-periods
 * concept (curve runs aren't a regular clock tick), so Live Monitoring for a
 * Periodic Device instead shows its most recent curve run (see
 * useTelemetryPeriodRange with the family's Last(Analysed)CurvePeriod).
 *
 * Deliberately PASSIVE - never triggers its own fetch
 * (`enabled`/`refetchInterval`/`refetchOnWindowFocus`/`refetchOnReconnect`/
 * `retry` are all off/false unconditionally). Every real Live Monitoring
 * telemetry request is dispatched by exactly one place,
 * `useLiveMonitoringSchedule.ts`'s orchestrator, as ONE batched request for
 * every Sensor on screen (`fetchAndCacheTelemetryTrailingBatch`) - this hook
 * only *subscribes* to whatever that orchestrator last wrote into the cache
 * for this Sensor's query key, so `SensorLiveCard` keeps its familiar
 * `data`/`isLoading`/`isFetching`/`error` shape without 50 independent
 * components each deciding for themselves when to hit the network. See
 * CLAUDE.md's "Live Monitoring" section for the rate-limit math.
 */
export function useTelemetryTrailingPeriods({ family, deviceId, sensorId, periods }: TrailingArgs) {
  return useQuery({
    queryKey: queryKeys.telemetryTrailing(family, deviceId ?? -1, sensorId ?? -1, periods),
    queryFn: ({ signal }) => fetchTelemetryTrailingPeriods({ family, deviceId, sensorId, periods }, signal),
    enabled: false,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

/**
 * The readings the cards of several Sensors hold (the same queries as `useTelemetryTrailingPeriods`): subscribes only, never fetches. One entry per Sensor,
 * in the given order; undefined = nothing read yet.
 */
export function useTelemetryTrailingCaches(deviceId: number | undefined, sensors: readonly TrailingBatchSensor[], periods: number): (TelemetryPoint[] | undefined)[] {
  return useQueries({
    queries: sensors.map((s) => ({
      queryKey: queryKeys.telemetryTrailing(s.family, deviceId ?? -1, s.id, periods),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTelemetryTrailingPeriods({ family: s.family, deviceId, sensorId: s.id, periods }, signal),
      enabled: false,
      refetchInterval: false as const,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: false,
    })),
    combine: (results) => results.map((r) => r.data),
  });
}

/**
 * The newest readings of ONE Sensor WITH its control limits, for the enlarged Live Monitoring chart. The control limits are not stored any more: the API
 * calculates them when it reads (from the Sensor's own earlier readings, up to 9,999 of them), and the batched read the cards use leaves them out
 * (`includeControlLimits` is false there - 50 Sensors x 9,999 readings every few seconds would be 500,000 rows). So the enlarged chart reads its Sensor
 * itself, with the single `MeasuredTrailingPeriods` read, which includes them. Polled every `liveMonitoringCycle` only while `enabled` (the window is
 * open) and not paused by `paused` (a rate-limit cooldown); a background tab pauses it like every interval query.
 */
export function useTelemetryTrailingWithLimits({
  family,
  deviceId,
  sensorId,
  periods,
  enabled,
  paused,
}: TrailingArgs & { enabled: boolean; paused: boolean }) {
  return useQuery({
    queryKey: queryKeys.telemetryTrailingLimits(family, deviceId ?? -1, sensorId ?? -1, periods),
    queryFn: ({ signal }) => fetchTelemetryTrailingPeriods({ family, deviceId, sensorId, periods }, signal),
    enabled: enabled && !paused,
    refetchInterval: enabled && !paused ? POLL_INTERVALS_MS.liveMonitoringCycle : false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 0,
  });
}

/**
 * Imperative counterpart used only by `useLiveMonitoringSchedule.ts`'s
 * orchestrator: fetches (and, on success, caches under the exact same key
 * `useTelemetryTrailingPeriods` reads) one Sensor's trailing periods right
 * now. Throws the normalized `ApiError` on failure - including a 429, which
 * the orchestrator inspects directly for `Retry-After`-driven cooldown.
 *
 * `retry: false` here is load-bearing, not a stylistic default override -
 * `queryClient.fetchQuery` otherwise inherits `queryClient.ts`'s global
 * `shouldRetry`/`retryDelay` defaults (retry-once-after-Retry-After on a
 * 429), which would silently retry *inside* this call, on its own timer,
 * before the orchestrator's own catch block ever runs. That is a second,
 * uncoordinated per-Sensor retry racing the orchestrator's single shared
 * cooldown - confirmed empirically (a mocked-browser rate-limit run showed
 * a duplicate real request for the *same* Sensor a moment after its first
 * 429, which the rotation logic itself never does - it always advances to
 * the next Sensor).
 *
 * `staleTime: 0` is equally load-bearing. `fetchQuery` otherwise inherits
 * the global `staleTime: 15_000` (`queryClient.ts`) and, per TanStack
 * Query's own documented `fetchQuery` behavior, silently returns the
 * existing cached value *without calling queryFn at all* whenever that
 * cache is still fresh - no network request, and `dataUpdatedAt` stays at
 * the original fetch time. The orchestrator's rotation restarts at index 0
 * every time its effect (re)mounts (pause/resume, route away/back, Device
 * switch), so without this override, resuming or returning to the page
 * within 15s of Sensor 1's last real fetch produced a "successful" tick
 * that never actually touched the network - confirmed empirically (a
 * mocked-browser pass showed 0 requests on resume and rotation appearing
 * "stuck" after navigating away and back). The orchestrator is the sole
 * authority over when a fetch happens for this polling path (CLAUDE.md's
 * "Live Monitoring" section - the 3-second cadence is meaningless if a
 * "tick" can silently no-op); every other `useQuery` in the app keeps the
 * sensible global staleTime.
 */
export function fetchAndCacheTelemetryTrailingPeriods(
  queryClient: QueryClient,
  args: TrailingArgs,
  signal?: AbortSignal,
) {
  return queryClient.fetchQuery({
    queryKey: queryKeys.telemetryTrailing(args.family, args.deviceId ?? -1, args.sensorId ?? -1, args.periods),
    queryFn: () => fetchTelemetryTrailingPeriods(args, signal),
    retry: false,
    staleTime: 0,
  });
}

/**
 * Live Monitoring's one refresh of every Sensor on screen: ONE batched request for all the Signal Sensors (the cards of the others,
 * bidirectional Sensors, are read one by one as before - there are normally none), written into the very query each card subscribes to
 * (`useTelemetryTrailingPeriods`' key), so a card keeps its familiar data / loading / error state. Every Sensor's query shares the one
 * request, so a failure (or a 429) reaches all of them and this function throws the first error for the orchestrator to inspect.
 * `retry: false` and `staleTime: 0` are load-bearing for the same reasons as in `fetchAndCacheTelemetryTrailingPeriods`.
 */
export async function fetchAndCacheTelemetryTrailingBatch(
  queryClient: QueryClient,
  { deviceId, sensors, periods }: { deviceId: number; sensors: TrailingBatchSensor[]; periods: number },
  signal?: AbortSignal,
): Promise<void> {
  const signalSensors = sensors.filter((s) => !isBidirectionalFamily(s.family) && !isCurveFamily(s.family));
  const bidirectional = sensors.filter((s) => isBidirectionalFamily(s.family) && !isCurveFamily(s.family));
  const failures: unknown[] = [];

  if (signalSensors.length > 0) {
    let rows: Map<number, TelemetryPoint[]> | undefined;
    let failure: unknown;
    try {
      rows = await fetchTelemetryTrailingBatchRows(deviceId, signalSensors.map((s) => s.id), periods, signal);
    } catch (err) {
      // A request the caller cancelled (the schedule restarting, a page / filter / Device switch, an unmount - React StrictMode does it on
      // every mount in development) is not a failure: rethrow it WITHOUT touching any query, or every card would store the AbortError as
      // its own error ("signal is aborted without reason") instead of keeping what it showed.
      if (isAbort(err) || signal?.aborted) throw err;
      failure = err;
    }
    const keyOf = (s: TrailingBatchSensor) => queryKeys.telemetryTrailing(s.family, deviceId, s.id, periods);
    if (rows) {
      for (const s of signalSensors) queryClient.setQueryData(keyOf(s), rows.get(s.id) ?? []);
    } else {
      // A real failure (a 429, a 500, the network) lands on every Sensor's own query, so each card shows it.
      await Promise.allSettled(
        signalSensors.map((s) =>
          queryClient.fetchQuery({ queryKey: keyOf(s), queryFn: () => Promise.reject(failure), retry: false, staleTime: 0 }),
        ),
      );
      failures.push(failure);
    }
  }

  for (const sensor of bidirectional) {
    if (signal?.aborted) break;
    try {
      await fetchAndCacheTelemetryTrailingPeriods(queryClient, { family: sensor.family, deviceId, sensorId: sensor.id, periods }, signal);
    } catch (err) {
      failures.push(err);
    }
  }

  if (failures.length > 0) throw failures[0];
}

interface PeriodRangeArgs {
  family: TelemetryFamily;
  deviceId: number | undefined;
  sensorId: number | undefined;
  periodFrom: number;
  periodTo: number;
  skip?: number;
  take?: number;
  /** False = do not read (the Issue page draws an aggregation level's buckets instead of the raw readings). Default true. */
  enabled?: boolean;
}

export function useTelemetryPeriodRange({ family, deviceId, sensorId, periodFrom, periodTo, skip, take, enabled = true }: PeriodRangeArgs) {
  return useQuery({
    queryKey: queryKeys.telemetryPeriodRange(family, deviceId ?? -1, sensorId ?? -1, periodFrom, periodTo),
    queryFn: async ({ signal }): Promise<TelemetryPoint[]> => {
      switch (family) {
        case 'continuous':
          return normalizeFlat(
            sensorId!,
            unwrap(
              await apiClient.GET('/api/Continuous/PeriodRange', {
                params: { query: { deviceId, sensorId, periodFrom, periodTo, skip, take } },
                signal,
              }),
            ),
          );
        case 'bidirectionalContinuous':
          return normalizeFlat(
            sensorId!,
            unwrap(
              await apiClient.GET('/api/BiDirectionalContinuous/PeriodRange', {
                params: { query: { deviceId, sensorId, periodFrom, periodTo, skip, take } },
                signal,
              }),
            ),
          );
        case 'periodic':
          return normalizeCurve(
            unwrap(
              await apiClient.GET('/api/Periodic/CurvePeriodRange', {
                params: {
                  query: { deviceId, sensorId, curvePeriodFrom: periodFrom, curvePeriodTo: periodTo, skip, take },
                },
                signal,
              }),
            ),
          );
        case 'bidirectionalPeriodic':
          return normalizeCurve(
            unwrap(
              await apiClient.GET('/api/BiDirectionalPeriodic/CurvePeriodRange', {
                params: {
                  query: { deviceId, sensorId, curvePeriodFrom: periodFrom, curvePeriodTo: periodTo, skip, take },
                },
                signal,
              }),
            ),
          );
      }
    },
    enabled: enabled && deviceId !== undefined && sensorId !== undefined,
  });
}

interface DateRangeArgs {
  family: TelemetryFamily;
  deviceId: number | undefined;
  sensorId: number | undefined;
  startDate: string;
  endDate: string;
  /** False = do not read (Smart Analytics shows aggregated buckets instead of the raw readings). Default true. */
  enabled?: boolean;
  skip?: number;
  take?: number;
  /**
   * Read the range page by page (newest first) until this many points are loaded or the range is exhausted, instead of one request
   * of `take` points. The cap keeps the read bounded; when it is reached the OLDEST points of the range are left out. Only the
   * continuous families (Signal, BiSignal) are paged; a curve read stays one request.
   */
  maxPoints?: number;
  /** Points requested per page when `maxPoints` is set (default {@link TELEMETRY_PAGE_SIZE}); the server clamps it to its own page limit. */
  pageSize?: number;
}

/** Points per request when a range is read in pages; the API's documented `MaxPageSize` clamp is 5000. */
export const TELEMETRY_PAGE_SIZE = 5000;

/**
 * Reads a range page after page: `skip` is the number of points already loaded (the API pages over distinct periods and returns one
 * row each), and a page with no row ends the range - so a server that clamps `take` below `pageSize` still gives every point instead
 * of stopping at the first short page. Stops at `maxPoints` at the latest.
 */
export async function readAllPages(
  readPage: (skip: number, take: number) => Promise<TelemetryPoint[]>,
  maxPoints: number,
  pageSize: number = TELEMETRY_PAGE_SIZE,
): Promise<TelemetryPoint[]> {
  const all: TelemetryPoint[] = [];
  while (all.length < maxPoints) {
    const page = await readPage(all.length, Math.min(pageSize, maxPoints - all.length));
    if (page.length === 0) break;
    all.push(...page);
  }
  return all;
}

/** The primary read for Smart Analytics - a human-picked wall-clock time range, not period numbers. Server clamps the span (documented MaxQueryRangeDays); a 400 here surfaces as a normal ErrorState, not a special case. */
export function useTelemetryDateRange({ family, deviceId, sensorId, startDate, endDate, skip, take, maxPoints, pageSize, enabled = true }: DateRangeArgs) {
  return useQuery({
    queryKey: queryKeys.telemetryDateRange(family, deviceId ?? -1, sensorId ?? -1, startDate, endDate),
    queryFn: async ({ signal }): Promise<TelemetryPoint[]> => {
      switch (family) {
        case 'continuous': {
          const readPage = async (s?: number, t?: number) =>
            normalizeFlat(
              sensorId!,
              unwrap(
                await apiClient.GET('/api/Continuous/MeasuredDateRange', {
                  params: { query: { deviceId, sensorId, startDate, endDate, skip: s, take: t } },
                  signal,
                }),
              ),
            );
          return maxPoints ? readAllPages(readPage, maxPoints, pageSize) : readPage(skip, take);
        }
        case 'bidirectionalContinuous': {
          const readPage = async (s?: number, t?: number) =>
            normalizeFlat(
              sensorId!,
              unwrap(
                await apiClient.GET('/api/BiDirectionalContinuous/MeasuredDateRange', {
                  params: { query: { deviceId, sensorId, startDate, endDate, skip: s, take: t } },
                  signal,
                }),
              ),
            );
          return maxPoints ? readAllPages(readPage, maxPoints, pageSize) : readPage(skip, take);
        }
        case 'periodic':
          return normalizeCurve(
            unwrap(
              await apiClient.GET('/api/Periodic/CurveMeasuredDateRange', {
                params: { query: { deviceId, sensorId, startDate, endDate, skip, take } },
                signal,
              }),
            ),
          );
        case 'bidirectionalPeriodic':
          return normalizeCurve(
            unwrap(
              await apiClient.GET('/api/BiDirectionalPeriodic/CurveMeasuredDateRange', {
                params: { query: { deviceId, sensorId, startDate, endDate, skip, take } },
                signal,
              }),
            ),
          );
      }
    },
    enabled: enabled && deviceId !== undefined && sensorId !== undefined,
  });
}

export function useLastPeriod(family: TelemetryFamily, deviceId: number | undefined, sensorId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.telemetryLastPeriod(family, deviceId ?? -1, sensorId ?? -1),
    queryFn: async ({ signal }): Promise<number | null> => {
      switch (family) {
        case 'continuous':
          return unwrap(await apiClient.GET('/api/Continuous/LastPeriod', { params: { query: { deviceId, sensorId } }, signal }));
        case 'bidirectionalContinuous':
          return unwrap(
            await apiClient.GET('/api/BiDirectionalContinuous/LastPeriod', { params: { query: { deviceId, sensorId } }, signal }),
          );
        case 'periodic':
          return unwrap(
            await apiClient.GET('/api/Periodic/LastCurvePeriod', { params: { query: { deviceId, sensorId } }, signal }),
          );
        case 'bidirectionalPeriodic':
          return unwrap(
            await apiClient.GET('/api/BiDirectionalPeriodic/LastCurvePeriod', {
              params: { query: { deviceId, sensorId } },
              signal,
            }),
          );
      }
    },
    enabled: deviceId !== undefined && sensorId !== undefined,
  });
}

/** Direction now lives on the Sensor, never the Device - see the modernization audit's migration matrix. */
export function familyFor(applicationMode: 'continuous' | 'periodic', direction: string | undefined | null): TelemetryFamily {
  const bidirectional = direction === 'bidirectional';
  if (applicationMode === 'continuous') return bidirectional ? 'bidirectionalContinuous' : 'continuous';
  return bidirectional ? 'bidirectionalPeriodic' : 'periodic';
}
