import { useEffect, useRef, useState } from 'react';
import { Button, MessageBar, MessageBarActions, MessageBarBody, MessageBarTitle, ProgressBar, Text, makeStyles, tokens } from '@fluentui/react-components';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '@/components/states/ErrorState';
import { useAppToast } from '@/components/ToastProvider';
import { ACTIVE_RECALCULATION_PHASES, useCalculatedUpTo, useCancelRecalculation, useRecalculationStatus, type RecalculationStatusDto } from '@/api/hooks/recalculation';
import { aggregationProgress, type SensorLevels } from '@/lib/recalculation';
import { queryKeys } from '@/api/queryKeys';
import { formatDateTimeWithZone } from '@/lib/dateTime';
import { useT } from '@/lib/language';

const useStyles = makeStyles({
  box: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, marginBottom: tokens.spacingVerticalM },
});

/** A finished job is shown for this long after it ended (so a page opened later does not show an hours-old result for ever). */
const FINISHED_VISIBLE_MS = 10 * 60 * 1000;

const PHASE_TEXT: Record<string, string> = {
  Deleting: 'deleting the old results',
  ControlLimits: 'calculating the control limits',
  Analysing: 'evaluating the values in batches',
  Vacuum: 'freeing the space of the deleted rows (vacuum) - it does not shrink the files, the space is reused by new data',
};

/**
 * What the job does, from its Sensors' kinds (Recalculate | DeleteOnly | CatchUp | Rebaseline - a maintenance's kind changed): a catch-up (calculation switched on) calculates what was
 * not calculated yet, a delete-only run (Recalc with calculation off) only deletes. Mixed or unknown reads as a recalculation.
 */
function jobKind(data: RecalculationStatusDto): 'Recalculate' | 'DeleteOnly' | 'CatchUp' | 'Rebaseline' {
  const kinds = new Set((data.sensors ?? []).filter((s) => s.phase !== 'Skipped').map((s) => s.kind ?? 'Recalculate'));
  if (kinds.size === 1 && kinds.has('CatchUp')) return 'CatchUp';
  if (kinds.size === 1 && kinds.has('Rebaseline')) return 'Rebaseline';
  if (kinds.size === 1 && kinds.has('DeleteOnly')) return 'DeleteOnly';
  return 'Recalculate';
}

const RUNNING_TITLE = {
  Recalculate: 'Recalculating from the start',
  DeleteOnly: 'Deleting the calculated values',
  CatchUp: 'Calculating the values not calculated yet',
  Rebaseline: 'Recalculating with the changed baseline',
};
const FINISHED_TITLE = {
  Recalculate: 'Recalculation finished',
  DeleteOnly: 'Calculated values deleted',
  CatchUp: 'Calculation caught up',
  Rebaseline: 'Recalculated with the changed baseline',
};

/**
 * The percentage of the Device's recalculation (polled while it runs) with a Stop button for an Admin, and a short result when it ends.
 * When a run finishes while the page is open, everything it rewrote (the Sensor list, Issues, telemetry) is refetched.
 * While aggregation levels are still being calculated in the background (2026-11-29, the user's decision) the result is NOT shown as done:
 * a neutral (grey) bar says how many percent are calculated and how many levels are left. That bar comes from the stored state, so it is
 * also there without a recalculation job (dismissed, older than ten minutes, or forgotten by an API restart); with nothing pending and no
 * job, nothing is rendered.
 */
export function RecalculationProgress({ deviceId, isAdmin }: { deviceId: number; isAdmin: boolean }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const status = useRecalculationStatus(deviceId);
  const cancel = useCancelRecalculation(deviceId);
  const upTo = useCalculatedUpTo(deviceId);
  const [dismissedJobId, setDismissedJobId] = useState<string | null>(null);
  const wasActive = useRef(false);

  const data = status.data;
  const active = data?.active === true;

  useEffect(() => {
    if (wasActive.current && data && !data.active) {
      queryClient.invalidateQueries({ queryKey: queryKeys.sensors(deviceId) });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['telemetry'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calculatedUpTo(deviceId) });
      if (data.status === 'Completed') toast.success(`${t(FINISHED_TITLE[jobKind(data)])}.`);
      else if (data.status === 'Cancelled') toast.info(t('Recalculation stopped.'));
      else toast.error(t('Recalculation ended with errors; see the Device page.'));
    }
    wasActive.current = active;
  }, [active, data, deviceId, queryClient, toast]);

  const levels = aggregationProgress(upTo.data?.sensors ?? []);
  const background =
    levels.pending > 0 ? (
      <div className={styles.box} role="status" aria-live="polite">
        <MessageBar intent="info">
          <MessageBarBody>
            <MessageBarTitle>{t('Calculating the aggregation levels: {0} %', levels.percent)}</MessageBarTitle>
            {t('{0} of {1} aggregation level(s) are still to be calculated.', levels.pending, levels.total)}
          </MessageBarBody>
        </MessageBar>
        <ProgressBar value={levels.percent / 100} aria-label={t('Aggregation progress')} />
      </div>
    ) : null;

  if (!data?.exists) return background;

  if (active) {
    const percent = Math.max(0, Math.min(100, data.percent ?? 0));
    const phase = data.currentPhase ? (PHASE_TEXT[data.currentPhase] ? t(PHASE_TEXT[data.currentPhase]!) : data.currentPhase) : t('waiting');
    return (
      <div className={styles.box} role="status" aria-live="polite">
        <MessageBar intent="info">
          <MessageBarBody>
            <MessageBarTitle>
              {t(RUNNING_TITLE[jobKind(data)])}: {percent.toFixed(1)} %
            </MessageBarTitle>
            {jobKind(data) === 'DeleteOnly'
              ? t('{0} of {1} Sensor(s) deleted', (data.sensorsFinished ?? 0).toLocaleString(), (data.sensorsTotal ?? 0).toLocaleString())
              : t('{0} of {1} values', (data.doneReadings ?? 0).toLocaleString(), (data.totalReadings ?? 0).toLocaleString())}
            {data.currentSensorName ? ` — ${data.currentSensorName}: ${phase}` : ''}
            {data.currentPhase === 'Vacuum' ? ` — ${phase}` : ''}
            {t(' ({0} of {1} Sensor(s) finished)', data.sensorsFinished ?? 0, data.sensorsTotal ?? 0)}
          </MessageBarBody>
          {isAdmin && (
            <MessageBarActions>
              <Button size="small" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
                {t('Stop')}</Button>
            </MessageBarActions>
          )}
        </MessageBar>
        <ProgressBar value={percent / 100} aria-label={t('Recalculation progress')} />
        {cancel.isError && <ErrorState error={cancel.error} />}
      </div>
    );
  }

  const finishedAt = data.finishedAt ? new Date(data.finishedAt).getTime() : 0;
  if (!data.jobId || data.jobId === dismissedJobId || Date.now() - finishedAt > FINISHED_VISIBLE_MS) return background;

  const failed = (data.sensors ?? []).filter((s) => s.phase === 'Failed');
  const skipped = (data.sensors ?? []).filter((s) => s.phase === 'Skipped');
  const deletedIssues = (data.sensors ?? []).reduce((n, s) => n + (s.issuesDeleted ?? 0), 0);
  const keptIssues = (data.sensors ?? []).reduce((n, s) => n + (s.reviewedIssuesKept ?? 0), 0);
  const levelsReset = (data.sensors ?? []).reduce((n, s) => n + (s.aggregationLevelsReset ?? 0), 0);
  const deleteOnly = (data.sensors ?? []).filter((s) => s.kind === 'DeleteOnly' && s.phase === 'Done').length;
  const kind = jobKind(data);
  // The level figures are cached for up to 30 s: until they are newer than the run, they say nothing about the levels it started over.
  const unknown = levelsReset > 0 && (upTo.data?.asOf ? new Date(upTo.data.asOf).getTime() : 0) < finishedAt;
  const calculating = unknown || levels.pending > 0;
  let intent: 'success' | 'info' | 'warning' = 'warning';
  let title = t('Recalculation ended with errors');
  if (data.status === 'Completed') {
    intent = calculating ? 'info' : 'success';
    title = t(FINISHED_TITLE[kind]);
    if (calculating) title = unknown ? t('Calculating the aggregation levels') : t('Calculating the aggregation levels: {0} %', levels.percent);
  } else if (data.status === 'Cancelled') title = t('Recalculation stopped');
  return (
    <div className={styles.box}>
      <MessageBar intent={intent}>
        <MessageBarBody>
          <MessageBarTitle>{title}</MessageBarTitle>
          {kind === 'DeleteOnly'
            ? t('{0} unreviewed Issue(s) deleted, {1} reviewed Issue(s) kept; no raw value was calculated (the raw calculation is switched off).', deletedIssues, keptIssues)
            : t('{0} of {1} values evaluated; {2} unreviewed Issue(s) replaced, {3} reviewed Issue(s) kept.', (data.doneReadings ?? 0).toLocaleString(), (data.totalReadings ?? 0).toLocaleString(), deletedIssues, keptIssues)}
          {kind === 'Recalculate' && deleteOnly > 0 && t(' {0} Sensor(s) with the raw calculation off were only deleted from.', deleteOnly)}
          {unknown && t(' The aggregation levels are starting over.')}
          {!unknown && levels.pending > 0 && <Text block>{t('{0} of {1} aggregation level(s) are still to be calculated.', levels.pending, levels.total)}</Text>}
          {!calculating && levelsReset > 0 && t(' The aggregation levels are calculated.')}
          {skipped.length > 0 && <Text block>{t('Left out:')}{' '}{skipped.map((s) => `${s.name} (${s.note})`).join('; ')}</Text>}
          {failed.length > 0 && <Text block>{t('Not finished:')}{' '}{failed.map((s) => `${s.name} (${s.note})`).join('; ')}</Text>}
          {data.error && <Text block>{data.error}</Text>}
        </MessageBarBody>
        <MessageBarActions>
          <Button size="small" onClick={() => setDismissedJobId(data.jobId ?? null)}>
            {t('Dismiss')}</Button>
        </MessageBarActions>
      </MessageBar>
      {!unknown && levels.pending > 0 && <ProgressBar value={levels.percent / 100} aria-label={t('Aggregation progress')} />}
    </div>
  );
}

/**
 * Under a Sensor's name: the measurement time of its newest ANALYSED value ("Analysed up to ..." - the anomaly analysis; the control limits are not stored, they are
 * calculated when read, so they play no part), so for a Sensor whose calculation is switched off the Admin sees where it stopped, and after a Recalc where the
 * recalculation has got. A Sensor without a setpoint is never analysed ("Not analysed"). It is where the analysis STANDS, not a completeness percentage (a gap in the
 * middle is invisible; counting readings is too expensive on the real database). Nothing is shown until the first answer.
 */
export function CalculatedUpToNote({ calculatedUpTo, loaded }: { calculatedUpTo: string | null | undefined; loaded: boolean }) {
  const t = useT();
  if (!loaded) return null;
  return (
    <Text size={200} block style={{ color: tokens.colorNeutralForeground3 }}>
      {calculatedUpTo ? t('Analysed up to: {0}', formatDateTimeWithZone(calculatedUpTo)) : t('Not analysed')}
    </Text>
  );
}

/**
 * Under a Sensor's name while some of its aggregation levels are still to be calculated in the background (new, switched on again, started over by a
 * Recalc, or still working through their history), with the percentage of the Sensor's levels already calculated. It comes from the stored state
 * (`CalculatedUpTo`), so it stays after the recalculation run has ended and after an API restart, and disappears when nothing is left.
 */
export function PendingLevelsNote({ levels }: { levels: SensorLevels | undefined }) {
  const t = useT();
  const { pending, percent } = aggregationProgress([levels]);
  if (!pending) return null;
  return (
    <div style={{ marginTop: tokens.spacingVerticalXXS, maxWidth: '260px' }}>
      <Text size={200} block style={{ color: tokens.colorNeutralForeground3 }}>
        {t('Still to be calculated: {0} aggregation level(s) – {1} % done', pending, percent)}
      </Text>
      <ProgressBar value={percent / 100} thickness="medium" aria-label={t('Aggregation progress')} />
    </div>
  );
}

/** A finished run's skipped / failed Sensors are marked this long after it ended (like the summary bar), then the rows go quiet again. */
const RECALC_RESULT_VISIBLE_MS = 10 * 60 * 1000;

/**
 * THIS Sensor's own recalculation progress, under its name: a percentage (readings evaluated / its readings) with a small bar - 0 % while it waits for its
 * turn, the live percentage while it is worked on (re-read every 5 seconds), or why it was skipped / failed. A FINISHED Sensor shows nothing any more
 * (2026-11-29, the user's decision: where the work is done the note disappears; what is still to be calculated in the background is `PendingLevelsNote`).
 * A Sensor that is not part of the run shows nothing either.
 */
export function SensorRecalculationNote({ status, sensorId }: { status: RecalculationStatusDto | undefined; sensorId: number | undefined }) {
  const t = useT();
  if (!status?.exists || sensorId === undefined) return null;
  const finishedAt = status.finishedAt ? new Date(status.finishedAt).getTime() : 0;
  if (!status.active && Date.now() - finishedAt > RECALC_RESULT_VISIBLE_MS) return null;
  const entry = (status.sensors ?? []).find((s) => s.sensorId === sensorId);
  if (!entry || entry.phase === 'Done') return null;
  if (entry.phase === 'Skipped' || entry.phase === 'Failed') {
    return (
      <Text size={200} block style={{ color: tokens.colorPaletteRedForeground1 }}>
        {entry.phase === 'Skipped' ? t('Not recalculated') : t('Recalculation not finished')}
        {entry.note ? `: ${entry.note}` : ''}
      </Text>
    );
  }
  const total = entry.totalReadings ?? 0;
  const done = Math.min(entry.doneReadings ?? 0, total);
  const percent = total > 0 ? Math.floor((100 * done) / total) : 0;
  const working = ACTIVE_RECALCULATION_PHASES.includes(entry.phase ?? '');
  const catchUp = entry.kind === 'CatchUp';
  let text = t('Waiting for its turn: 0 %');
  if (working && entry.kind === 'DeleteOnly') text = t('Deleting the calculated values');
  else if (working) text = `${catchUp ? t('Catching up') : t('Recalculating')}: ${percent} % (${done.toLocaleString()} / ${total.toLocaleString()})`;
  return (
    <div style={{ marginTop: tokens.spacingVerticalXXS, maxWidth: '260px' }}>
      <Text size={200} block style={{ color: tokens.colorBrandForeground1 }}>
        {text}
      </Text>
      <ProgressBar value={percent / 100} thickness="medium" aria-label={t('Recalculation progress of {0}', entry.name ?? 'the Sensor')} />
    </div>
  );
}
