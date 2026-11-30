import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { CalculatedUpToNote, PendingLevelsNote, RecalculationProgress, SensorRecalculationNote } from './RecalculationProgress';
import type { RecalculationStatusDto } from '@/api/hooks/recalculation';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { fetchMock } from '@/test/mockFetch';

function renderProgress(isAdmin = true) {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <RecalculationProgress deviceId={4} isAdmin={isAdmin} />
        </AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Answers the level figures (`.../CalculatedUpTo`) apart from the recalculation status. */
const answer = (status: unknown, upTo: unknown) => async (input: RequestInfo | URL) =>
  json(new URL((input as Request).url).pathname.endsWith('/CalculatedUpTo') ? upTo : status);
const figures = (sensors: object[], asOf = new Date(Date.now() + 5_000)) => ({ asOf: asOf.toISOString(), sensors });
const levelsLeft = [
  { sensorId: 1, pendingLevels: 3, totalLevels: 4, levelsDone: 1.8 },
  { sensorId: 2, pendingLevels: 0, totalLevels: 2, levelsDone: 2 },
];
const finishedWithLevels = () => ({
  deviceId: 4,
  exists: true,
  active: false,
  jobId: 'j9',
  status: 'Completed',
  finishedAt: new Date().toISOString(),
  sensors: [{ sensorId: 1, name: 'S1', kind: 'DeleteOnly', phase: 'Done', aggregationLevelsReset: 3 }],
});

const running = {
  deviceId: 4,
  exists: true,
  active: true,
  jobId: 'j1',
  status: 'Running',
  totalReadings: 33210,
  doneReadings: 12345,
  percent: 37.2,
  sensorsTotal: 12,
  sensorsFinished: 3,
  currentSensorId: 7,
  currentSensorName: 'Acceleration RMS X',
  currentPhase: 'Analysing',
  sensors: [],
};

describe('RecalculationProgress', { timeout: 20_000 }, () => {
  beforeEach(() => authStore.clearSession());

  it('shows nothing when no recalculation exists', async () => {
    fetchMock().mockImplementation(async () => json({ deviceId: 4, exists: false, active: false }));
    const { container } = renderProgress();
    await waitFor(() => expect(fetchMock()).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('shows the percentage, the values done, the current Sensor and phase, and a Stop button for an Admin that sends DELETE', async () => {
    const calls: { method: string; path: string }[] = [];
    fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
      const request = input as Request;
      calls.push({ method: request.method, path: new URL(request.url).pathname });
      return request.method === 'DELETE' ? new Response(null, { status: 204 }) : json(running);
    });
    const user = userEvent.setup();
    renderProgress(true);

    expect(await screen.findByText(/Recalculating from the start: 37\.2 %/)).toBeInTheDocument();
    expect(screen.getByText(/12,345 of 33,210 values/)).toBeInTheDocument();
    expect(screen.getByText(/Acceleration RMS X: evaluating the values in batches/)).toBeInTheDocument();
    expect(screen.getByText(/3 of 12 Sensor\(s\) finished/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Recalculation progress' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'DELETE', path: '/api/Devices/4/Recalculation' }));
  });

  it('a Reader sees the progress but no Stop button', async () => {
    fetchMock().mockImplementation(async () => json(running));
    renderProgress(false);

    expect(await screen.findByText(/Recalculating from the start/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  it('a recently finished run is summarised (Issues replaced / kept, Sensors left out) and can be dismissed', async () => {
    fetchMock().mockImplementation(
      answer(
        {
          deviceId: 4,
          exists: true,
          active: false,
          jobId: 'j1',
          status: 'Completed',
          finishedAt: new Date().toISOString(),
          totalReadings: 100,
          doneReadings: 100,
          percent: 100,
          sensors: [
            { sensorId: 1, name: 'S1', phase: 'Done', issuesDeleted: 3, reviewedIssuesKept: 1, aggregationLevelsReset: 2 },
            { sensorId: 2, name: 'S2', phase: 'Skipped', note: 'Calculation is switched off for this Sensor.' },
          ],
        },
        figures([{ sensorId: 1, pendingLevels: 0, totalLevels: 2, levelsDone: 2 }]),
      ),
    );
    const user = userEvent.setup();
    renderProgress();

    expect(await screen.findByText('Recalculation finished')).toBeInTheDocument();
    expect(screen.getByText(/100 of 100 values evaluated; 3 unreviewed Issue\(s\) replaced, 1 reviewed Issue\(s\) kept\. The aggregation levels are calculated\./)).toBeInTheDocument();
    expect(screen.getByText(/Left out: S2 \(Calculation is switched off for this Sensor\.\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Recalculation finished')).not.toBeInTheDocument();
  });

  it('a catch-up (calculation switched on) and a delete-only run (Recalc with calculation off) are named for what they do', async () => {
    fetchMock().mockImplementation(async () =>
      json({ ...running, sensors: [{ sensorId: 7, name: 'Acceleration RMS X', kind: 'CatchUp', phase: 'Analysing', totalReadings: 10, doneReadings: 3 }] }),
    );
    const first = renderProgress();
    expect(await screen.findByText(/Calculating the values not calculated yet: 37\.2 %/)).toBeInTheDocument();
    first.unmount();

    fetchMock().mockImplementation(async () =>
      json({
        ...running,
        totalReadings: 326_000,
        doneReadings: 12_000,
        percent: 3.7,
        sensorsTotal: 326,
        sensorsFinished: 12,
        currentPhase: 'Deleting',
        sensors: [{ sensorId: 7, name: 'Acceleration RMS X', kind: 'DeleteOnly', phase: 'Deleting', totalReadings: 1, doneReadings: 0 }],
      }),
    );
    const running2 = renderProgress();
    expect(await screen.findByText(/Deleting the calculated values: 3\.7 %/)).toBeInTheDocument();
    expect(screen.getByText(/12 of 326 Sensor\(s\) deleted/)).toBeInTheDocument(); // the Sensor is the unit of a delete-only run
    running2.unmount();

    // all Sensors deleted, the vacuum that frees the space is running
    fetchMock().mockImplementation(async () =>
      json({ ...running, currentSensorId: undefined, currentSensorName: undefined, currentPhase: 'Vacuum', percent: 100, sensorsTotal: 326, sensorsFinished: 326, sensors: [{ sensorId: 7, name: 'A', kind: 'DeleteOnly', phase: 'Done' }] }),
    );
    const vacuum = renderProgress();
    expect(await screen.findByText(/freeing the space of the deleted rows \(vacuum\)/)).toBeInTheDocument();
    vacuum.unmount();

    fetchMock().mockImplementation(async () =>
      json({
        deviceId: 4,
        exists: true,
        active: false,
        jobId: 'j2',
        status: 'Completed',
        finishedAt: new Date().toISOString(),
        sensors: [{ sensorId: 2, name: 'S2', kind: 'DeleteOnly', phase: 'Done', issuesDeleted: 4, reviewedIssuesKept: 1 }],
      }),
    );
    renderProgress();
    expect(await screen.findByText('Calculated values deleted')).toBeInTheDocument();
    expect(screen.getByText(/4 unreviewed Issue\(s\) deleted, 1 reviewed Issue\(s\) kept; no raw value was calculated/)).toBeInTheDocument();
  });

  it('is not shown as done while aggregation levels are pending: a neutral bar with the percentage and what is left', async () => {
    fetchMock().mockImplementation(answer(finishedWithLevels(), figures(levelsLeft)));
    renderProgress();

    expect(await screen.findByText('Calculating the aggregation levels: 63 %')).toBeInTheDocument();
    expect(screen.getByText('3 of 6 aggregation level(s) are still to be calculated.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Aggregation progress' })).toBeInTheDocument();
    expect(screen.queryByText('Calculated values deleted')).not.toBeInTheDocument();
  });

  it('says the levels are starting over while the level figures are older than the run', async () => {
    fetchMock().mockImplementation(answer(finishedWithLevels(), figures([], new Date(Date.now() - 60_000))));
    renderProgress();

    expect(await screen.findByText('Calculating the aggregation levels')).toBeInTheDocument();
    expect(screen.getByText(/The aggregation levels are starting over\./)).toBeInTheDocument();
    expect(screen.queryByText('Calculated values deleted')).not.toBeInTheDocument();
  });

  it('shows the aggregation progress also without a recalculation job (dismissed, expired or forgotten by a restart)', async () => {
    fetchMock().mockImplementation(answer({ deviceId: 4, exists: false, active: false }, figures(levelsLeft)));
    renderProgress();

    expect(await screen.findByText('Calculating the aggregation levels: 63 %')).toBeInTheDocument();
    expect(screen.getByText('3 of 6 aggregation level(s) are still to be calculated.')).toBeInTheDocument();
  });

  it('an old finished run is not shown again when the page is opened later', async () => {
    fetchMock().mockImplementation(async () =>
      json({ deviceId: 4, exists: true, active: false, jobId: 'j1', status: 'Completed', finishedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(), sensors: [] }),
    );
    const { container } = renderProgress();
    await waitFor(() => expect(fetchMock()).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toBe(''));
  });
});

describe('CalculatedUpToNote', () => {
  const show = (loaded: boolean, value: string | null | undefined) =>
    render(
      <FluentProvider theme={webLightTheme}>
        <CalculatedUpToNote loaded={loaded} calculatedUpTo={value} />
      </FluentProvider>,
    );

  it('shows where the calculation stands, says when nothing is calculated, and nothing before the first answer', () => {
    const waiting = show(false, undefined);
    expect(waiting.container.textContent).toBe('');
    waiting.unmount();

    const none = show(true, null);
    expect(screen.getByText('Not analysed')).toBeInTheDocument();
    none.unmount();

    show(true, '2026-11-10T14:03:12Z');
    expect(screen.getByText(/^Analysed up to: .*2026/)).toBeInTheDocument();
  });
});

describe('SensorRecalculationNote', () => {
  const status = (sensors: object[], extra: object = {}) =>
    ({ deviceId: 4, exists: true, active: true, jobId: 'j1', status: 'Running', sensors, ...extra }) as RecalculationStatusDto;

  const show = (s: RecalculationStatusDto, sensorId: number) =>
    render(
      <FluentProvider theme={webLightTheme}>
        <SensorRecalculationNote status={s} sensorId={sensorId} />
      </FluentProvider>,
    );

  it('shows each Sensor of the run with its OWN percentage: waiting 0 %, working N % with the counts, nothing once it is done', () => {
    const s = status([
      { sensorId: 1, name: 'A', phase: 'Done', totalReadings: 100, doneReadings: 100 },
      { sensorId: 2, name: 'B', phase: 'Analysing', totalReadings: 200, doneReadings: 50 },
      { sensorId: 3, name: 'C', phase: 'Waiting', totalReadings: 300, doneReadings: 0 },
    ]);
    const first = show(s, 1);
    expect(first.container.textContent).toBe('');
    first.unmount();
    const second = show(s, 2);
    expect(screen.getByText('Recalculating: 25 % (50 / 200)')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Recalculation progress of B' })).toBeInTheDocument();
    second.unmount();
    show(s, 3);
    expect(screen.getByText('Waiting for its turn: 0 %')).toBeInTheDocument();
  });

  it('a catch-up Sensor reads "Catching up"; a finished catch-up or delete-only Sensor shows nothing', () => {
    const s = status([
      { sensorId: 1, name: 'A', kind: 'CatchUp', phase: 'Analysing', totalReadings: 200, doneReadings: 100 },
      { sensorId: 2, name: 'B', kind: 'CatchUp', phase: 'Done', totalReadings: 5, doneReadings: 5 },
      { sensorId: 3, name: 'C', kind: 'DeleteOnly', phase: 'Done' },
    ]);
    const a = show(s, 1);
    expect(screen.getByText('Catching up: 50 % (100 / 200)')).toBeInTheDocument();
    a.unmount();
    const b = show(s, 2);
    expect(b.container.textContent).toBe('');
    b.unmount();
    expect(show(s, 3).container.textContent).toBe('');
  });

  it('says how many aggregation levels of a Sensor are still to be calculated, and nothing when none is', () => {
    const note = (levels: object | undefined) =>
      render(
        <FluentProvider theme={webLightTheme}>
          <PendingLevelsNote levels={levels} />
        </FluentProvider>,
      );
    const two = note({ pendingLevels: 2, totalLevels: 4, levelsDone: 2.5 });
    expect(screen.getByText('Still to be calculated: 2 aggregation level(s) – 62 % done')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Aggregation progress' })).toBeInTheDocument();
    two.unmount();
    expect(note({ pendingLevels: 0, totalLevels: 4, levelsDone: 4 }).container.textContent).toBe('');
    expect(note(undefined).container.textContent).toBe('');
  });

  it('says why a Sensor was left out, shows nothing for a Sensor that is not in the run, and goes quiet a while after the run ended', () => {
    const skipped = show(status([{ sensorId: 4, name: 'D', phase: 'Skipped', note: 'Calculation is switched off for this Sensor.' }]), 4);
    expect(screen.getByText(/Not recalculated: Calculation is switched off/)).toBeInTheDocument();
    skipped.unmount();

    const other = show(status([{ sensorId: 1, name: 'A', phase: 'Analysing', totalReadings: 10, doneReadings: 1 }]), 9);
    expect(other.container.textContent).toBe('');
    other.unmount();

    const old = show(
      status([{ sensorId: 1, name: 'A', phase: 'Done', totalReadings: 10, doneReadings: 10 }], {
        active: false,
        status: 'Completed',
        finishedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
      }),
      1,
    );
    expect(old.container.textContent).toBe('');
  });
});
