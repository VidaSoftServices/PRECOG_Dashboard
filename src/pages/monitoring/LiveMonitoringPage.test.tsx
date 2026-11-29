import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { LiveMonitoringPage } from './LiveMonitoringPage';
import { SelectedDeviceProvider } from '@/app/SelectedDeviceProvider';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { fetchMock } from '@/test/mockFetch';

// jsdom has no canvas: the chart's drawing is replaced by a stub that records the datasets it was given.
const drawn = vi.hoisted(() => ({ labels: [] as string[][], legends: [] as (boolean | undefined)[] }));
vi.mock('react-chartjs-2', () => ({
  Line: (props: { data: { datasets: { label?: string }[] } }) => {
    drawn.labels.push(props.data.datasets.map((d) => d.label ?? ''));
    drawn.legends.push((props as { options?: { plugins?: { legend?: { display?: boolean } } } }).options?.plugins?.legend?.display);
    return <canvas data-testid="chart-canvas" />;
  },
}));

/** What the platform has calculated for the readings the mock returns: everything, only the setpoint's target, or nothing. */
let reference: 'full' | 'targetOnly' | 'none' = 'full';
/** The newest reading the mock returns for every Sensor. */
let newestValue = 1.8;
/** Extra fields of a Sensor's newest raw reading (its anomaly marker), per Sensor id. */
const newestExtra = new Map<number, Record<string, unknown>>();

const DEVICE = { id: 4, deviceName: 'Fan 1', externalDeviceId: 'fan1', applicationMode: 'continuous', enabled: true };
const sensor = (id: number, name: string, visible?: boolean) => ({
  id, name, externalSensorId: `s${id}`, direction: 'lowerisbetter', enabled: true, processingEnabled: true, maintenanceMode: false, visible,
});

/** Every request the page made to the API: its path and its query string, in order. */
const requests: { path: string; search: URLSearchParams }[] = [];

function mockApi(sensors: unknown[], policies: unknown[] = [], anomalies: unknown[] = []) {
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const url = new URL((input as Request).url);
    const path = url.pathname;
    requests.push({ path, search: url.searchParams });
    // Two readings with a target, a tolerance and the server's control limits, for the card and for the enlarged chart. The API returns
    // them NEWEST FIRST (the older reading reads 1.7, the newest 1.8).
    // The control limits are NOT stored and the batched read does not calculate them (the API leaves them out unless asked); only the single
    // Sensor read - the enlarged chart's own - carries them.
    const reading = (sensorId: number, period: number, measured: string, actual: number, withLimits: boolean) => ({
      sensorId, period, measured, actual,
      ...(reference === 'none' ? {} : { target: 2, tolerance: 0.05 }),
      ...(reference === 'full' && withLimits ? { upperControlLimit3S: 1.99, upperControlLimit2S: 1.9, lowerControlLimit2S: 1.55, lowerControlLimit3S: 1.47 } : {}),
    });
    const newestFirst = (sensorId: number, withLimits = false) => [{ ...reading(sensorId, 2, '2026-10-21T10:00:05Z', newestValue, withLimits), ...newestExtra.get(sensorId) }, reading(sensorId, 1, '2026-10-21T10:00:00Z', 1.7, withLimits)];
    const body =
      path === '/api/Devices' ? [DEVICE]
      : path === '/api/Devices/4' ? DEVICE
      : path === '/api/Devices/4/Sensors' ? sensors
      : path === '/api/Devices/4/AggregationPolicies' ? policies
      : path === '/api/Devices/4/AggregationPolicies/RecentAnomalies' ? anomalies
      : path.endsWith('/Values') ? [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 4.2, sampleCount: 10, calculatedAt: '2026-10-21T10:00:00Z' }]
      // ONE request for every Sensor on screen: a flat list, every row carries its sensorId.
      : path === '/api/Continuous/MeasuredTrailingPeriodsBatch' ? url.searchParams.getAll('sensorIds').flatMap((id) => newestFirst(Number(id)))
      // the enlarged chart's own read of ONE Sensor, with its calculated control limits
      : path === '/api/Continuous/MeasuredTrailingPeriods' ? newestFirst(Number(url.searchParams.get('sensorId')), true)
      : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  });
}

function renderPage() {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <MemoryRouter initialEntries={['/monitoring?deviceId=4']}>
            <SelectedDeviceProvider>
              <LiveMonitoringPage />
            </SelectedDeviceProvider>
          </MemoryRouter>
        </AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

describe('LiveMonitoringPage and hidden Sensors', { timeout: 30_000 }, () => {
  beforeEach(() => {
    authStore.clearSession();
    drawn.labels = [];
    drawn.legends = [];
    requests.length = 0;
    reference = 'full';
    // jsdom has no matchMedia (the page's breakpoint and chart hooks use it).
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  it('shows a card only for the Sensors that are not hidden, and says how many are hidden', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B (hidden)', false), sensor(3, 'RMS C')]);
    renderPage();

    expect((await screen.findAllByText('RMS A')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('RMS C')).length).toBeGreaterThan(0); // no flag at all = shown
    expect(screen.queryByText('RMS B (hidden)')).not.toBeInTheDocument();
    const status = screen.getByText(/Showing 1–2 of 2 Sensors/);
    expect(status).toHaveTextContent('1 hidden Sensor(s) not listed');
    // The refresh controls exist only for the Sensors that are listed.
    expect(screen.queryByRole('button', { name: 'Refresh RMS B (hidden)' })).not.toBeInTheDocument();
  });

  const DAILY = { id: 31, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'days', aggregationFunction: 'avg', enabled: true, calculationEnabled: true };
  const HOURLY_OFF = { id: 30, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'hours', aggregationFunction: 'avg', enabled: true, calculationEnabled: false };

  it('shows the first CALCULATED level of a Sensor whose raw values are not calculated, and the raw readings when the switch is turned off', async () => {
    mockApi([{ ...sensor(1, 'RMS A', true), processingEnabled: false }], [HOURLY_OFF, DAILY]);
    const user = userEvent.setup();
    renderPage();

    // the hourly level is not calculated, so the daily one is shown (read from its own policy), and the card says which level it is
    expect(await screen.findByText('1 day · Average')).toBeInTheDocument();
    await waitFor(() => expect(requests.some((r) => r.path === '/api/Devices/4/Sensors/1/AggregationPolicies/31/Values')).toBe(true));
    expect(requests.some((r) => r.path.includes('/AggregationPolicies/30/Values'))).toBe(false);
    expect(screen.queryByText('Calculation off')).not.toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Show calculated level' }));
    expect(await screen.findByText('Calculation off')).toBeInTheDocument();
    expect(screen.queryByText('1 day · Average')).not.toBeInTheDocument();
  });

  it('"Show only anomalies" is off by default; turned on it shows the first level that has an anomaly, in one request for the page', async () => {
    const HOURLY = { ...HOURLY_OFF, calculationEnabled: true };
    // only the daily level (31) has an anomaly among its newest values
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS C', true)], [HOURLY, DAILY], [{ sensorId: 1, policyId: 31, newestAnomalousBucketStart: '2026-10-20T22:00:00Z' }]);
    const user = userEvent.setup();
    renderPage();
    expect((await screen.findAllByText('RMS A')).length).toBeGreaterThan(0);
    expect(requests.some((r) => r.path.endsWith('/RecentAnomalies'))).toBe(false);

    await user.click(screen.getByRole('switch', { name: 'Show only anomalies' }));
    expect(await screen.findByText('1 day · Average')).toBeInTheDocument(); // the card shows the level with the anomaly
    const asked = requests.filter((r) => r.path.endsWith('/RecentAnomalies'));
    expect(asked[0]!.search.getAll('sensorIds')).toEqual(['1', '2']);
    expect(requests.some((r) => r.path === '/api/Devices/4/Sensors/1/AggregationPolicies/31/Values')).toBe(true);
    expect(screen.getAllByText('1 day · Average')).toHaveLength(1);   // the Sensor without an anomaly is not listed
    expect(screen.queryByText(/Anomaly:/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Show only anomalies' }));
    await waitFor(() => expect(screen.queryByText('1 day · Average')).not.toBeInTheDocument());
  });

  it('keeps the raw readings of a Sensor whose raw values are calculated', async () => {
    mockApi([sensor(1, 'RMS A', true)], [DAILY]);
    renderPage();
    expect((await screen.findAllByText('RMS A')).length).toBeGreaterThan(0);
    expect(screen.queryByText('1 day · Average')).not.toBeInTheDocument();
    expect(requests.some((r) => r.path.endsWith('/Values'))).toBe(false);
  });

  it('marks a Sensor with nothing calculated with the "Calculation off" text; a calculating Sensor is not marked', async () => {
    mockApi([{ ...sensor(1, 'RMS A', true), processingEnabled: false }, sensor(2, 'RMS C', true)]);
    renderPage();

    expect((await screen.findAllByText('RMS A')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Calculation off')).toHaveLength(1);
  });

  it('the enlarged chart draws Target, Tolerance and UCL3 / UCL2 / LCL2 / LCL3 like the original app - the small card keeps its plain chart', async () => {
    mockApi([sensor(1, 'RMS A', true)]); // lower is better
    const user = userEvent.setup();
    renderPage();

    // The card's own chart: only the target and the measured line (no tolerance, no 2-sigma limits, no bands).
    await waitFor(() => expect(drawn.labels.some((l) => l.join() === 'RMS A Target,RMS A')).toBe(true));

    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));

    await waitFor(() =>
      expect(drawn.labels[drawn.labels.length - 1]).toEqual([
        'RMS A Target', 'RMS A Tolerance', 'RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3',
      ]),
    );
  });

  it('in the large window the Down / Up arrow keys move to the next / previous Sensor of the page, and stop at the ends', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)]);
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));
    const dialog = await screen.findByRole('dialog', { hidden: true });
    expect(within(dialog).getByRole('heading', { name: 'RMS A', hidden: true })).toBeInTheDocument();

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS B', hidden: true })).toBeInTheDocument());
    await user.keyboard('{ArrowDown}'); // already the last one
    expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS B', hidden: true })).toBeInTheDocument();

    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS A', hidden: true })).toBeInTheDocument());
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1); // one window at a time
  });

  it('the "Target and tolerance" switch at the top right of the large window hides those lines, stays while the arrow keys move between Sensors, and the arrows do not press it; the cards are not affected', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)]);
    const user = userEvent.setup();
    // The chart of the large window: the last drawn one with more than a target line and the readings (the small cards draw at most two lines).
    const modalDrawn = () => [...drawn.labels].reverse().find((labels) => labels.length > 2);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));
    const dialog = await screen.findByRole('dialog', { hidden: true });
    const toggle = () => within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: 'Target and tolerance', hidden: true });
    expect(toggle()).toHaveAttribute('aria-pressed', 'true'); // on by default
    expect(dialog.querySelector('.fui-DialogTitle__action')).toContainElement(toggle()); // the title row's action slot (top right), with the close button
    await waitFor(() => expect(modalDrawn()).toContain('RMS A Target'));
    // The leftmost of the top right corner: before the refresh button and the close button.
    for (const name of [/^Refresh RMS A$/, 'Close']) {
      const other = within(dialog).getAllByRole('button', { name, hidden: true }).at(0)!;
      expect(toggle().compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(modalDrawn()).toEqual(['RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']));
    expect(drawn.labels.some((l) => l.join() === 'RMS B Target,RMS B')).toBe(true); // the small cards still draw their target

    // Down moves to the next Sensor with the switch focused; the switch stays off there. Left / Right / Up do not press it.
    toggle().focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS B', hidden: true })).toBeInTheDocument());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(modalDrawn()).toEqual(['RMS B', 'RMS B UCL3', 'RMS B UCL2', 'RMS B LCL2', 'RMS B LCL3']));

    toggle().focus();
    await user.keyboard('{ArrowLeft}{ArrowRight}');
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS B', hidden: true })).toBeInTheDocument();
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(within(screen.getByRole('dialog', { hidden: true })).getByRole('heading', { name: 'RMS A', hidden: true })).toBeInTheDocument());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');

    // Switched on again with Space (a Tab stop that a keyboard user can press).
    toggle().focus();
    await user.keyboard(' ');
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(modalDrawn()).toContain('RMS A Target'));
  });

  it('in the large window Left / Right change the aggregation - also with the Target and tolerance switch focused, which they never press; Down keeps the choice on the next Sensor', async () => {
    const HOURLY = { ...HOURLY_OFF, calculationEnabled: true };
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)], [HOURLY, DAILY, { ...HOURLY, id: 40, sensorId: 2 }]);
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));
    await screen.findByRole('dialog', { hidden: true });
    const dialog = () => screen.getByRole('dialog', { hidden: true });
    const select = () => within(dialog()).getByRole('combobox', { name: 'Aggregation', hidden: true });
    const toggle = () => within(dialog()).getByRole('button', { name: 'Target and tolerance', hidden: true });
    await waitFor(() => expect(select()).toHaveDisplayValue('Raw readings'));

    toggle().focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 day · Average'));
    await user.keyboard('{ArrowRight}'); // the last one: stays
    expect(select()).toHaveDisplayValue('1 day · Average');
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');

    // B has only the hourly level: with "1 hour" chosen it is kept on the next Sensor.
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(within(dialog()).getByRole('heading', { name: 'RMS B', hidden: true })).toBeInTheDocument());
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
  });

  it('writes the current value with at most 3 decimals, on the card and in the large window', async () => {
    newestValue = 1.8243280025474584;
    try {
      mockApi([sensor(1, 'RMS A', true)]);
      const user = userEvent.setup();
      renderPage();

      const onCard = await screen.findByText('1.824'); // the card
      expect(onCard).toHaveAttribute('title', '1.8243280025474584'); // hovering it shows the whole number
      await user.click(screen.getByRole('button', { name: 'Enlarge chart of RMS A' }));
      const dialog = await screen.findByRole('dialog', { hidden: true });
      await waitFor(() => expect(within(dialog).getByText('1.824')).toHaveAttribute('title', '1.8243280025474584'));
      expect(document.body.textContent).toContain('latest 1.824'); // the text line under the large chart
      expect(document.body.textContent).not.toContain('1.8243280025474584');
    } finally {
      newestValue = 1.8;
    }
  });

  it('shows a small value with up to 5 decimals instead of 0, and the whole number on hover', async () => {
    newestValue = 0.000412345;
    try {
      mockApi([sensor(1, 'RMS A', true)]);
      renderPage();

      expect(await screen.findByText('0.00041')).toHaveAttribute('title', '0.000412345');
    } finally {
      newestValue = 1.8;
    }
  });

  const switchOn = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('switch', { name: 'Show only anomalies' }));
  };
  const listedCards = () => screen.queryAllByRole('button', { name: /^Enlarge chart of / }).map((b) => b.getAttribute('aria-label')!.replace('Enlarge chart of ', ''));

  it('"Show only anomalies" lists only the Sensors whose chart shows an anomaly marker - from the raw readings or from an aggregation level', async () => {
    newestExtra.set(1, { anomaly: 1 });
    newestExtra.set(4, { anomaly: 0, anomalyAbove: 2 }); // the chart marks a reading by "anomaly" when it has one: no marker
    newestExtra.set(5, { anomaly: 2, actual: null }); // a reading without a value is not drawn: no marker
    try {
      mockApi(
        [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true), sensor(3, 'RMS C', true), sensor(4, 'RMS D', true), sensor(5, 'RMS E', true)],
        [{ ...DAILY, id: 40, sensorId: 2 }],
        [{ sensorId: 2, policyId: 40, newestAnomalousBucketStart: '2026-10-20T22:00:00Z' }],
      );
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(listedCards()).toEqual(['RMS A', 'RMS B', 'RMS C', 'RMS D', 'RMS E']));

      await switchOn(user);
      await waitFor(() => expect(listedCards()).toEqual(['RMS A', 'RMS B']));
      expect(screen.getByRole('status')).toHaveTextContent('Showing 1–2 of 2 Sensors with an anomaly (out of 5)');
      expect(await screen.findByText('1 day · Average')).toBeInTheDocument(); // B shows its level
      expect(screen.queryByText(/Anomaly:/)).not.toBeInTheDocument();

      await switchOn(user); // off again: every Sensor
      await waitFor(() => expect(listedCards()).toEqual(['RMS A', 'RMS B', 'RMS C', 'RMS D', 'RMS E']));
    } finally {
      newestExtra.clear();
    }
  });

  it('"Show only anomalies" searches every Sensor of the filter, not only the page shown', async () => {
    newestExtra.set(12, { anomaly: 2 });
    try {
      mockApi(Array.from({ length: 12 }, (_, i) => sensor(i + 1, `S${String(i + 1).padStart(2, '0')}`, true)));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(listedCards()).toHaveLength(10)); // the first page
      expect(listedCards()).not.toContain('S12');

      await switchOn(user);
      await waitFor(() => expect(listedCards()).toEqual(['S12']));
      expect(screen.getByRole('status')).toHaveTextContent('Showing 1–1 of 1 Sensors with an anomaly (out of 12)');
    } finally {
      newestExtra.clear();
    }
  });

  it('"Show only anomalies" says so when no Sensor has one, and a card leaves the list when its marker leaves the chart', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)]);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(listedCards()).toHaveLength(2));
    await switchOn(user);
    expect(await screen.findByText('No Sensor shows an anomaly right now')).toBeInTheDocument();
    expect(listedCards()).toEqual([]);

    // an anomaly appears: "Refresh shown" looks again
    newestExtra.set(2, { anomaly: 1 });
    try {
      await user.click(screen.getByRole('button', { name: 'Refresh shown' }));
      await waitFor(() => expect(listedCards()).toEqual(['RMS B']));
      newestExtra.clear(); // ... and leaves the newest readings again
      await user.click(screen.getByRole('button', { name: 'Refresh shown' }));
      await waitFor(() => expect(listedCards()).toEqual([]));
      expect(screen.getByText('No Sensor shows an anomaly right now')).toBeInTheDocument();
    } finally {
      newestExtra.clear();
    }
  });

  it('a card has no chart legend (the large window keeps it), shows its aggregation where the age was, and the age is the tooltip of the freshness pill', async () => {
    mockApi([{ ...sensor(1, 'RMS A', true), processingEnabled: false }], [DAILY]);
    const user = userEvent.setup();
    renderPage();
    const badge = await screen.findByText('1 day · Average');
    // the level badge stands in the row of the big value (where "bucket from ... ago" was), not over the chart
    const value = await screen.findByText('4.2');
    expect(value.parentElement).toContainElement(badge);
    expect(value.parentElement).not.toHaveTextContent('ago');
    // the pill carries the age: hovering shows it
    const tip = screen.getByText(/^(Fresh|Aging|Stale|Unknown)$/).closest('[title]')!;
    expect(tip.getAttribute('title')).toMatch(/^bucket from .*ago$/);
    await waitFor(() => expect(drawn.legends.length).toBeGreaterThan(0));
    expect(drawn.legends.every((display) => display === false)).toBe(true); // no legend on the card

    drawn.legends.length = 0;
    await user.click(screen.getByRole('button', { name: 'Enlarge chart of RMS A' }));
    await waitFor(() => expect(drawn.legends).toContain(true)); // the large window keeps its legend
  });

  it('a card of raw readings has its age in the pill too, and no badge', async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    renderPage();
    const value = await screen.findByText('1.8');
    expect(value.parentElement!.textContent).toBe('1.8');
    expect(screen.getByText(/^(Fresh|Aging|Stale|Unknown)$/).closest('[title]')!.getAttribute('title')).toMatch(/ago$/);
  });

  it('with "Show only anomalies" the badge names the level only: no "Anomaly:" text, and none at all for raw readings', async () => {
    newestExtra.set(2, { anomaly: 2 });
    try {
      mockApi([{ ...sensor(1, 'RMS A', true), processingEnabled: false }, sensor(2, 'RMS B', true)], [DAILY], [{ sensorId: 1, policyId: 31, newestAnomalousBucketStart: '2026-10-20T22:00:00Z' }]);
      const user = userEvent.setup();
      renderPage();
      const plain = (await screen.findByText('1 day · Average')).className;

      await user.click(screen.getByRole('switch', { name: 'Show only anomalies' }));
      await waitFor(() => expect(listedCards()).toEqual(['RMS A', 'RMS B']));
      expect((await screen.findByText('1 day · Average')).className).toBe(plain); // the same blue badge as without the switch
      expect(screen.queryByText(/Anomaly:/)).not.toBeInTheDocument();
      expect(screen.queryByText('Raw readings')).not.toBeInTheDocument(); // RMS B: raw readings, no badge
    } finally {
      newestExtra.clear();
    }
  });

  async function openEnlarged() {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));
  }

  it('the enlarged chart always lists the four limit lines in its legend, draws only the values the API has, and shows no explanatory notice', async () => {
    reference = 'none';
    mockApi([sensor(1, 'RMS A', true)]);
    await openEnlarged();

    // No target, no tolerance, no limit value: the readings, and the limit lines named in the legend (nothing is drawn for them).
    await waitFor(() => expect(drawn.labels[drawn.labels.length - 1]).toEqual(['RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']));
    expect(screen.queryByText(/No control limits yet|No Target|setpoint/)).not.toBeInTheDocument();
  });

  it('draws Target and Tolerance but no limit values when the API has stored no control limits, again without a notice (the legend still names them)', async () => {
    reference = 'targetOnly';
    mockApi([sensor(1, 'RMS A', true)]);
    await openEnlarged();

    await waitFor(() =>
      expect(drawn.labels[drawn.labels.length - 1]).toEqual(['RMS A Target', 'RMS A Tolerance', 'RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']),
    );
    expect(screen.queryByText(/No control limits yet|No Target|setpoint/)).not.toBeInTheDocument();
  });

  it('draws UCL3, UCL2, LCL2 and LCL3 as soon as the API returns them', async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    await openEnlarged();

    await waitFor(() =>
      expect(drawn.labels[drawn.labels.length - 1]).toEqual(['RMS A Target', 'RMS A Tolerance', 'RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']),
    );
  });

  it('the control limits are calculated by the API on read: the batched card read never asks for them, the enlarged chart reads its own Sensor (only while open)', async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => expect(requests.some((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')).toBe(true));
    expect(requests.find((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')!.search.get('includeControlLimits')).toBeNull(); // off by default on the API
    expect(requests.some((r) => r.path === '/api/Continuous/MeasuredTrailingPeriods')).toBe(false); // nothing while the window is closed

    await user.click(await screen.findByRole('button', { name: 'Enlarge chart of RMS A' }));

    await waitFor(() => expect(requests.some((r) => r.path === '/api/Continuous/MeasuredTrailingPeriods')).toBe(true));
    const single = requests.find((r) => r.path === '/api/Continuous/MeasuredTrailingPeriods')!;
    expect([single.search.get('sensorId'), single.search.get('periods')]).toEqual(['1', '20']);
    expect(single.search.get('includeControlLimits')).toBeNull(); // the API's default is to include them
  });

  it('says so when every Sensor of the Device is hidden, instead of showing an empty page', async () => {
    mockApi([sensor(1, 'RMS A', false), sensor(2, 'RMS B', false)]);
    renderPage();

    expect(await screen.findByText('All Sensors of this Device are hidden')).toBeInTheDocument();
    expect(screen.getByText(/show them again with the Visible switch/)).toBeInTheDocument();
    expect(screen.queryByText('RMS A')).not.toBeInTheDocument();
    expect(screen.queryByText('No sensors on this Device')).not.toBeInTheDocument();
  });

  it('still reports a Device without any Sensor as having none', async () => {
    mockApi([]);
    renderPage();

    expect(await screen.findByText('No sensors on this Device')).toBeInTheDocument();
  });

  it('does not show the page title on screen, but keeps it as the page heading for assistive technology', async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    const { container } = renderPage();

    await screen.findByText(/Current operational state/); // the description and the rest of the page are there
    expect(container.querySelector('.fui-Title2')).toBeNull(); // no visible title
    expect(screen.getByRole('heading', { level: 1, name: 'Live Monitoring' })).toBeInTheDocument(); // still the h1
  });

  it('refreshes EVERY Sensor on screen with ONE batched request (the Sensors as a parameter), never one request per Sensor', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true), sensor(3, 'RMS C', true)]);
    renderPage();

    await waitFor(() => expect(requests.filter((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')).toHaveLength(1));
    const batch = requests.find((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')!;
    expect(batch.search.getAll('sensorIds')).toEqual(['1', '2', '3']);
    expect(batch.search.get('deviceId')).toBe('4');
    expect(batch.search.get('periods')).toBe('20');
    expect(requests.some((r) => r.path === '/api/Continuous/MeasuredTrailingPeriods')).toBe(false); // no per-Sensor request
  });

  it("a card shows the NEWEST reading as its latest one (the API returns the readings newest first)", async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    renderPage();

    expect(await screen.findByText('1.8')).toBeInTheDocument(); // not 1.7, the older of the two
    expect(screen.queryByText('1.7')).not.toBeInTheDocument();
  });

  it('the switch says the Sensors refresh every 5 seconds, and the note explains the one request', async () => {
    mockApi([sensor(1, 'RMS A', true)]);
    renderPage();

    expect(await screen.findByRole('switch', { name: 'Refresh every 5 seconds' })).toBeChecked();
    expect(screen.getByText(/all of them together, in one request every 5 s/)).toBeInTheDocument();
  });

  it('the circular arrow of a card refreshes just that Sensor with one request for it', async () => {
    mockApi([sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)]);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')).toHaveLength(1));
    requests.length = 0;

    await user.click(await screen.findByRole('button', { name: 'Refresh RMS B' }));

    await waitFor(() => expect(requests.filter((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')).toHaveLength(1));
    expect(requests.find((r) => r.path === '/api/Continuous/MeasuredTrailingPeriodsBatch')!.search.getAll('sensorIds')).toEqual(['2']);
  });
});
