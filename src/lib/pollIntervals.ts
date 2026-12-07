/**
 * Central, single source of truth for every polling cadence in the app -
 * approved defaults (decision #9). Change here, not at call sites.
 */
export const POLL_INTERVALS_MS = {
  /**
   * Live Monitoring's refresh cycle: ONE request every 5 seconds that reads the newest readings of EVERY Sensor on screen at once
   * (`GET /api/Continuous/MeasuredTrailingPeriodsBatch`), however many that are (10, 25 or 50). 12 requests a minute against the API's
   * `LargeTelemetryRead` limit (240 requests/120s per client IP, i.e. 120/min on average, shared across every dashboard page and
   * browser tab on that network): a tenth of it. See `useLiveMonitoringSchedule.ts` and CLAUDE.md's "Live Monitoring" section. Named
   * `liveMonitoringCycle`, not `liveSensorValue`/`liveCompactChart` (both retired) - there is exactly one polling concept for this
   * page, not a per-card interval.
   */
  liveMonitoringCycle: 5_000,
  /**
   * The takeover section of the Servers page (counter, stood-down state, what the server last learned of its pair). One small request, only while the
   * section is shown - that is, only in an installation that has a standby. The API itself looks at the other server every 5 seconds.
   */
  installation: 15_000,
  /** Overview page's operational summary tiles. */
  overviewSummary: 30_000,
  /**
   * The progress of a running "recalculate from the start" (the Device page's overall bar and every Sensor's own percentage): re-read every 5 seconds
   * while the job is Queued or Running. One small request per poll (`GET /api/Devices/{deviceId}/Recalculation`, no named rate-limit policy), only while
   * a job is active - the query stops at a terminal status.
   */
  recalculationProgress: 5_000,
  /**
   * "Calculated up to" of every Sensor on the Device page. One request per Device; the API reads it from the database at most every 30 seconds
   * (a few index look-ups per Sensor, about 1.6 s for 326 Sensors on production), so polling faster than that would only ask the cache.
   */
  calculatedUpTo: 30_000,
  /** TrainingRequest or Ollama job while in an active (non-terminal) state. */
  activeJob: 5_000,
  /**
   * Device detail page, so its "Last heartbeat" stays truthful while the page
   * is open. A Device reports liveness every 30 s, so matching that cadence is
   * enough - anything faster only adds requests without adding information.
   *
   * Needed because the global query defaults are `staleTime: 15_000` with
   * `refetchOnWindowFocus: false`: without an interval the page would hold its
   * first response for as long as it stays mounted, and a healthy, actively
   * reporting Device would appear to age ("12 minutes ago") indefinitely -
   * which reads as a dead Device, and is worse than the "never" it replaced.
   *
   * `GET /api/Devices/{deviceId}` carries no named rate-limit policy (only the
   * global per-address limiter), so this does not consume the
   * `LargeTelemetryRead` budget that Live Monitoring depends on.
   */
  deviceDetail: 30_000,
} as const;
