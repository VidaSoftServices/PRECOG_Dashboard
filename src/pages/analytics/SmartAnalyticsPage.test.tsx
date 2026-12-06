import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { SmartAnalyticsPage } from './SmartAnalyticsPage';
import { SelectedDeviceProvider } from '@/app/SelectedDeviceProvider';
import { AuthProvider } from '@/auth/AuthContext';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { fetchMock } from '@/test/mockFetch';

// jsdom has no canvas: the chart's drawing is replaced by a stub that records the datasets it was given; the page's own text
// (title, summary, notices) is what is asserted.
const drawn = vi.hoisted(() => ({ labels: [] as string[][] }));
vi.mock('react-chartjs-2', () => ({
  Line: (props: { data: { datasets: { label?: string }[] } }) => {
    drawn.labels.push(props.data.datasets.map((d) => d.label ?? ''));
    return <canvas data-testid="chart-canvas" />;
  },
}));
const lastDrawn = () => drawn.labels[drawn.labels.length - 1] ?? [];

const DEVICES = [
  { id: 4, deviceName: 'Fan 1', externalDeviceId: 'fan1', applicationMode: 'continuous', enabled: true },
  { id: 5, deviceName: 'Fan 2', externalDeviceId: 'fan2', applicationMode: 'continuous', enabled: true },
];
const sensor = (id: number, name: string, visible?: boolean) => ({
  id, name, externalSensorId: `s${id}`, direction: 'lowerisbetter', enabled: true, processingEnabled: true, maintenanceMode: false, visible,
});

const rangeRequests: { deviceId: string | null; startDate: string | null; endDate: string | null; skip: string | null; take: string | null }[] = [];
/** When set, this Device (id as a string) returns full pages of readings, so a series reaches the load cap. */
let bulkFor: string | null = null;

/** The aggregation levels of Device 4 and the buckets of every policy; null = the Device has none (the default). */
let aggregation: { policies: unknown[]; values: unknown[] } | null = null;
const valueRequests: string[] = [];

function mockApi(sensorsByDevice: Record<number, unknown[]>, compatibility: unknown = { fullyCompatible: false, streams: [] }) {
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const path = new URL((input as Request).url).pathname;
    const device = path.match(/^\/api\/Devices\/(\d+)$/);
    const sensors = path.match(/^\/api\/Devices\/(\d+)\/Sensors$/);
    let body: unknown = [];
    if (path === '/api/Devices') body = DEVICES;
    else if (device) body = DEVICES.find((d) => d.id === Number(device[1]));
    else if (sensors) body = sensorsByDevice[Number(sensors[1])] ?? [];
    else if (path === '/api/User/GetUserDetails') body = { isCompanyAdmin: true, hasAuthorizedCompany: true, userName: 'admin' };
    else if (path === '/api/KnowledgeSharing/Compatibility') body = compatibility;
    else if (/^\/api\/Devices\/\d+\/AggregationPolicies$/.test(path)) body = aggregation?.policies ?? [];
    else if (/\/AggregationPolicies\/\d+\/Values$/.test(path)) {
      valueRequests.push(path + new URL((input as Request).url).search);
      body = aggregation?.values ?? [];
    }
    else if (path === '/api/Continuous/MeasuredDateRange') {
      // One reading per Device so each series has something to summarise: Device 4 reads 1.5 (with control limits), Device 5 reads 2.5.
      // Ranges are read in pages (skip/take): only the first page holds the reading, the next one is empty and ends the read.
      const query = new URL((input as Request).url).searchParams;
      rangeRequests.push({ deviceId: query.get('deviceId'), startDate: query.get('startDate'), endDate: query.get('endDate'), skip: query.get('skip'), take: query.get('take') });
      const deviceFour = query.get('deviceId') === '4';
      const skip = Number(query.get('skip') ?? 0);
      const take = Number(query.get('take') ?? 0);
      body = bulkFor === query.get('deviceId')
        ? Array.from({ length: take }, (_, i) => ({ sensorId: 1, period: skip + i, measured: new Date(Date.UTC(2026, 9, 21, 0, 0, 0) + (skip + i) * 1000).toISOString(), actual: 1 }))
        : skip > 0
          ? []
          : [{ sensorId: Number(query.get('sensorId')), period: 1, measured: '2026-10-21T10:00:00Z', actual: deviceFour ? 1.5 : 2.5, ...(deviceFour ? { target: 2, tolerance: 0.5, upperControlLimit3S: 4, upperControlLimit2S: 3, lowerControlLimit2S: 0, lowerControlLimit3S: -1 } : {}) }];
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  });
}

function renderPage(url: string) {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppToastProvider>
            <MemoryRouter initialEntries={[url]}>
              <SelectedDeviceProvider>
                <SmartAnalyticsPage />
              </SelectedDeviceProvider>
            </MemoryRouter>
          </AppToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

describe('SmartAnalyticsPage and hidden Sensors', { timeout: 40_000 }, () => {
  beforeEach(() => {
    authStore.clearSession();
    drawn.labels = [];
    rangeRequests.length = 0;
    bulkFor = null;
    aggregation = null;
    valueRequests.length = 0;
    // jsdom has no matchMedia (the page's breakpoint and chart hooks use it).
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  it('single Sensor (the default): offers only the Sensors that are not hidden, and says how many are hidden', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B (hidden)', false), sensor(3, 'RMS C')] });
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByRole('radio', { name: /RMS A/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /RMS C/ })).toBeInTheDocument(); // no flag at all = shown
    expect(screen.queryByRole('radio', { name: /RMS B \(hidden\)/ })).not.toBeInTheDocument();
    expect(screen.getByText(/2 Sensors/)).toHaveTextContent('(1 hidden on the Device page)');
  });

  it('does not mark a Sensor with the raw calculation off in the Sensor list', async () => {
    mockApi({ 4: [{ ...sensor(1, 'RMS A', true), processingEnabled: false }, sensor(2, 'RMS C', true)] });
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByRole('radio', { name: /RMS A/ })).not.toHaveAccessibleName(/calculation off/i);
    expect(screen.getByRole('radio', { name: /RMS C/ })).not.toHaveAccessibleName(/calculation off/i);
  });

  it('single Sensor: never starts with a hidden Sensor selected, even when it is the first one', async () => {
    mockApi({ 4: [sensor(1, 'Hidden first', false), sensor(2, 'RMS B', true)] });
    renderPage('/analytics?deviceId=4');

    const shown = await screen.findByRole('radio', { name: /RMS B/ });
    expect(shown).toBeChecked(); // the default selection is the first SHOWN Sensor
    expect(screen.queryByRole('radio', { name: /Hidden first/ })).not.toBeInTheDocument();
  });

  it('opens in Single Sensor mode: one Sensor is chosen with a radio, a checkbox list does not exist, and picking another Sensor replaces the first', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByRole('radio', { name: 'Single Sensor' })).toBeChecked();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(await screen.findByRole('radio', { name: /RMS A/ })).toBeChecked();
    await waitFor(() => expect(lastDrawn()).toContain('RMS A'));

    await user.click(screen.getByRole('radio', { name: /RMS B/ }));

    expect(screen.getByRole('radio', { name: /RMS B/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /RMS A/ })).not.toBeChecked(); // exactly one
    await waitFor(() => expect(lastDrawn().every((label) => label.startsWith('RMS B'))).toBe(true)); // only the chosen Sensor is drawn
  });

  it('in the large chart window the Down / Up arrow keys choose the next / previous Sensor and the window stays open', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.click(await screen.findByRole('button', { name: /Enlarge chart: RMS A/ }));
    const dialog = await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    // Where a real browser has put the focus: inside the window (the dialog traps it).
    within(dialog).getAllByRole('button', { name: 'Close', hidden: true })[0]!.focus();

    await user.keyboard('{ArrowDown}');

    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS B/, hidden: true })).toBeChecked(), { timeout: 8000 });
    await waitFor(() => expect(screen.getByRole('dialog', { hidden: true })).toBeInTheDocument(), { timeout: 8000 });
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS A/, hidden: true })).toBeChecked(), { timeout: 8000 });
  });

  it('puts the chart above the Sensor list (the KPIs), in Single Sensor and in Multi Sensor mode', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    const isBefore = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

    expect(isBefore(await screen.findByTestId('chart-canvas'), await screen.findByRole('radio', { name: /RMS A/ }))).toBe(true);
    await user.click(screen.getByRole('radio', { name: 'Multi Sensor' }));
    expect(isBefore(await screen.findByTestId('chart-canvas'), await screen.findByRole('checkbox', { name: /RMS A/ }))).toBe(true);
  });

  it('Multi Sensor mode: a checkbox list, up to 4 Sensors overlaid; the Sensor chosen before stays checked, and back in Single Sensor mode the first stays', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true), sensor(3, 'RMS C', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.click(await screen.findByRole('radio', { name: /RMS B/ })); // choose B in Single Sensor mode

    await user.click(screen.getByRole('radio', { name: 'Multi Sensor' }));

    expect(await screen.findByRole('checkbox', { name: /RMS B/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /RMS A/ })).not.toBeChecked();
    expect(screen.queryByRole('radio', { name: /RMS A/ })).not.toBeInTheDocument(); // no sensor radios any more
    await user.click(screen.getByRole('checkbox', { name: /RMS C/ }));
    await waitFor(() => expect(lastDrawn()).toEqual(['RMS B', 'RMS C'])); // an overlay, no limit lines

    await user.click(screen.getByRole('radio', { name: 'Single Sensor' }));
    expect(await screen.findByRole('radio', { name: /RMS B/ })).toBeChecked(); // the first of the chosen ones stays
    await waitFor(() => expect(lastDrawn().every((label) => label.startsWith('RMS B'))).toBe(true));
  });

  it('single Device: says so when every Sensor is hidden, instead of claiming the Device has none', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', false), sensor(2, 'RMS B', false)] });
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByText('All Sensors of this Device are hidden')).toBeInTheDocument();
    expect(screen.queryByText('This Device has no Sensors yet')).not.toBeInTheDocument();
  });

  it('single Device: a Device without any Sensor still reports having none', async () => {
    mockApi({ 4: [] });
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByText('This Device has no Sensors yet')).toBeInTheDocument();
  });

  it('two-Device comparison: neither Sensor picker offers a hidden Sensor', async () => {
    mockApi({
      4: [sensor(1, 'A visible', true), sensor(2, 'A hidden', false)],
      5: [sensor(11, 'B hidden', false), sensor(12, 'B visible')],
    });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4&compareDeviceId=5');
    await user.click(await screen.findByRole('radio', { name: 'Compare Devices' }));

    const pickerA = await screen.findByRole('combobox', { name: 'Device A Sensor' });
    const pickerB = await screen.findByRole('combobox', { name: 'Device B Sensor' });
    expect(Array.from((pickerA as HTMLSelectElement).options).map((o) => o.textContent)).toEqual(['A visible']);
    expect(Array.from((pickerB as HTMLSelectElement).options).map((o) => o.textContent)).toEqual(['B visible']);
    expect((pickerB as HTMLSelectElement).value).toBe('12'); // the default is the first SHOWN Sensor of Device B, not its first Sensor
  });

  async function openComparison() {
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4&compareDeviceId=5');
    await user.click(await screen.findByRole('radio', { name: 'Compare Devices' }));
  }

  it('offers only the aggregation levels the chosen Sensor has: a Sensor with just daily and weekly levels has no hourly one in the list', async () => {
    aggregation = {
      policies: [
        { id: 7, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Hours', aggregationFunction: 'AVG', enabled: true },
        { id: 8, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'P95', enabled: true },
        { id: 9, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Weeks', aggregationFunction: 'P95', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z' }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');

    const levels = async () => within(await screen.findByRole('combobox', { name: 'Aggregation' })).getAllByRole('option').map((o) => o.textContent);
    expect(await levels()).toEqual(['Raw readings', '1 hour · Average']); // Sensor A (the first one)
    await user.click(screen.getByRole('radio', { name: /RMS B/ }));
    await waitFor(async () => expect(await levels()).toEqual(['Raw readings', '1 day · 95th percentile', '1 week · 95th percentile']));
  });

  it('Multi Sensor: the list offers the levels of the chosen Sensors, and one that lacks the chosen level is drawn with its closest and the page says so', async () => {
    aggregation = {
      policies: [
        { id: 7, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Hours', aggregationFunction: 'AVG', enabled: true },
        { id: 8, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'P95', enabled: true },
        { id: 9, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Weeks', aggregationFunction: 'P95', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z' }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');

    await user.click(await screen.findByRole('radio', { name: 'Multi Sensor' }));
    await user.click(await screen.findByRole('checkbox', { name: /RMS B/ })); // A and B are chosen
    const select = await screen.findByRole('combobox', { name: 'Aggregation' });
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toContain('1 hour · Average'));
    await user.selectOptions(select, '1 hour · Average');

    expect(await screen.findByText(/RMS B has no 1 hour · Average level - its 1 day · 95th percentile level is shown instead./)).toBeInTheDocument();
  });

  it('the Target and tolerance button, after the dates, hides those lines on the chart and in its enlarged window, and shows them again', async () => {
    aggregation = {
      policies: [{ id: 8, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true }],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z', target: 4, tolerance: 0.5, upperControlLimit3S: 6, upperControlLimit2S: 5, lowerControlLimit2S: 2, lowerControlLimit3S: 1 }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Aggregation' }), '1 day · Average');
    const L = 'RMS A · 1 day · Average';
    await waitFor(() => expect(lastDrawn()).toContain(`${L} Target`));

    const toggle = screen.getByRole('button', { name: 'Target and tolerance' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(lastDrawn()).toEqual([L, `${L} UCL3`, `${L} UCL2`, `${L} LCL2`, `${L} LCL3`]));

    // The enlarged window draws the same chart: still without Target and Tolerance.
    await user.click(screen.getByRole('button', { name: /Enlarge chart/ }));
    await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    await waitFor(() => expect(lastDrawn()).not.toContain(`${L} Target`));
    expect(lastDrawn()).toContain(`${L} UCL3`);
  });

  it('the Target and tolerance switch is also at the top right of the enlarged window: it hides the lines there and on the page, stays while the arrow keys change the Sensor, and the arrows do not press it', async () => {
    aggregation = {
      policies: [{ id: 8, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true }],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z', target: 4, tolerance: 0.5, upperControlLimit3S: 6, upperControlLimit2S: 5, lowerControlLimit2S: 2, lowerControlLimit3S: 1 }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Aggregation' }), '1 day · Average');
    const L = 'RMS A · 1 day · Average';
    await waitFor(() => expect(lastDrawn()).toContain(`${L} Target`));

    await user.click(screen.getByRole('button', { name: /Enlarge chart/ }));
    const dialog = await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    const modalToggle = () => within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: 'Target and tolerance', hidden: true });
    expect(modalToggle()).toHaveAttribute('aria-pressed', 'true');
    // At the top right of the window: in the action slot of its title row, after the aggregation select.
    expect(dialog.querySelector('.fui-DialogTitle__action')).toContainElement(modalToggle());
    // The leftmost of the top right corner: before the aggregation select.
    const select = within(dialog).getByRole('combobox', { name: 'Aggregation', hidden: true });
    expect(modalToggle().compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(modalToggle());
    expect(modalToggle()).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(lastDrawn()).not.toContain(`${L} Target`));
    expect(lastDrawn()).toContain(`${L} UCL3`);

    // Up / Down still change the Sensor with the switch focused - and the switch keeps its state. Left / Right do nothing.
    modalToggle().focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS B/, hidden: true })).toBeChecked(), { timeout: 8000 });
    expect(modalToggle()).toHaveAttribute('aria-pressed', 'false');
    modalToggle().focus();
    await user.keyboard('{ArrowLeft}{ArrowRight}');
    expect(modalToggle()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('radio', { name: /RMS B/, hidden: true })).toBeChecked();
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS A/, hidden: true })).toBeChecked(), { timeout: 8000 });
    expect(modalToggle()).toHaveAttribute('aria-pressed', 'false');

    // Closed again: the page's own button shows the same state (one state for both).
    await user.click(within(screen.getByRole('dialog', { hidden: true })).getAllByRole('button', { name: 'Close', hidden: true }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Target and tolerance', hidden: true })).toHaveAttribute('aria-pressed', 'false'));
  });

  it('in the large window Down / Up keep the chosen aggregation like Live Monitoring: a Sensor without that very level gets its closest one, a Sensor without any level the raw readings, and the choice comes back', async () => {
    aggregation = {
      policies: [
        { id: 7, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
        { id: 8, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'P95', enabled: true },
        { id: 9, sensorId: 2, sourceDataKey: 'Actual', timeScale: 'Weeks', aggregationFunction: 'P95', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z' }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true), sensor(3, 'RMS C', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Aggregation' }), '1 day · Average');
    await waitFor(() => expect(lastDrawn()).toContain('RMS A · 1 day · Average'));

    await user.click(screen.getByRole('button', { name: /Enlarge chart/ }));
    await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    const dialog = () => screen.getByRole('dialog', { hidden: true });
    const select = () => within(dialog()).getByRole('combobox', { name: 'Aggregation', hidden: true });
    within(dialog()).getAllByRole('button', { name: 'Close', hidden: true }).at(-1)!.focus();
    expect(select()).toHaveDisplayValue('1 day · Average');

    // B has no "1 day · Average" but a "1 day · 95th percentile" (the same bucket length): that one is chosen, not the raw readings.
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS B/, hidden: true })).toBeChecked(), { timeout: 8000 });
    await waitFor(() => expect(select()).toHaveDisplayValue('1 day · 95th percentile'));
    await waitFor(() => expect(lastDrawn()).toContain('RMS B · 1 day · 95th percentile'));

    // C has no level at all: its raw readings (there is no aggregation to choose).
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS C/, hidden: true })).toBeChecked(), { timeout: 8000 });
    await waitFor(() => expect(lastDrawn()).toContain('RMS C'));
    expect(within(dialog()).queryByRole('combobox', { name: 'Aggregation', hidden: true })).not.toBeInTheDocument();

    // Back up: B again with its closest level, then A with the very level that was chosen.
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 day · 95th percentile'));
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS A/, hidden: true })).toBeChecked(), { timeout: 8000 });
    await waitFor(() => expect(select()).toHaveDisplayValue('1 day · Average'));
    await waitFor(() => expect(lastDrawn()).toContain('RMS A · 1 day · Average'));
  });

  it('in the large window Left / Right change the aggregation - also with the Target and tolerance switch focused, which they never press', async () => {
    aggregation = {
      policies: [
        { id: 7, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Hours', aggregationFunction: 'AVG', enabled: true },
        { id: 8, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z' }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await screen.findByRole('combobox', { name: 'Aggregation' });

    await user.click(screen.getByRole('button', { name: /Enlarge chart/ }));
    await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    const dialog = () => screen.getByRole('dialog', { hidden: true });
    const select = () => within(dialog()).getByRole('combobox', { name: 'Aggregation', hidden: true });
    const toggle = () => within(dialog()).getByRole('button', { name: 'Target and tolerance', hidden: true });
    expect(select()).toHaveDisplayValue('Raw readings');

    toggle().focus(); // where the window puts the focus first: the leftmost button
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 day · Average'));
    await user.keyboard('{ArrowRight}'); // the last one: stays
    expect(select()).toHaveDisplayValue('1 day · Average');
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    await user.keyboard('{ArrowLeft}{ArrowLeft}'); // the first one: stays
    await waitFor(() => expect(select()).toHaveDisplayValue('Raw readings'));
    expect(toggle()).toHaveAttribute('aria-pressed', 'true'); // never pressed by an arrow

    // The same with the select itself focused (one step per key, not two).
    select().focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(select()).toHaveDisplayValue('1 hour · Average'));
    // And Up / Down still change the Sensor from there.
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /RMS B/, hidden: true })).toBeChecked(), { timeout: 8000 });
  });

  it('offers the aggregation levels of the Device right after the Device name; picking one draws the aggregated buckets of the chosen Sensor', async () => {
    aggregation = {
      policies: [
        { id: 7, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Native', aggregationFunction: 'Raw', enabled: true },
        { id: 8, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z', target: 4, tolerance: 0.5, upperControlLimit3S: 6, upperControlLimit2S: 5, lowerControlLimit2S: 2, lowerControlLimit3S: 1 }],
    };
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');

    const select = await screen.findByRole('combobox', { name: 'Aggregation' });
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Raw readings', '1 day · Average']);
    await user.selectOptions(select, '1 day · Average');

    // The same reference lines as the raw readings: Target, Tolerance, Actual, UCL3, UCL2, LCL2, LCL3 (all the API's).
    const L = 'RMS A · 1 day · Average';
    await waitFor(() => expect(lastDrawn()).toEqual([`${L} Target`, `${L} Tolerance`, L, `${L} UCL3`, `${L} UCL2`, `${L} LCL2`, `${L} LCL3`]));
    expect(valueRequests).toHaveLength(1);
    expect(valueRequests[0]).toContain('/api/Devices/4/Sensors/1/AggregationPolicies/8/Values?');
    // The default range is the last 15 minutes: a daily level has no bucket START in it, so the read starts at least 60 buckets (days) back.
    const params = new URL('http://x' + valueRequests[0]).searchParams;
    const spanDays = (new Date(params.get('to')!).getTime() - new Date(params.get('from')!).getTime()) / 86_400_000;
    expect(spanDays).toBeGreaterThanOrEqual(60);
    expect(screen.getByText(/too few buckets of this aggregation/)).toBeInTheDocument();
    // Back to the raw readings.
    await user.selectOptions(select, 'Raw readings');
    await waitFor(() => expect(lastDrawn()).toContain('RMS A Target'));
  });

  it('has no aggregation picker when the Device has no aggregation level', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true)] });
    renderPage('/analytics?deviceId=4');

    expect(await screen.findByRole('radio', { name: /RMS A/ })).toBeChecked();
    expect(screen.queryByRole('combobox', { name: 'Aggregation' })).not.toBeInTheDocument();
  });

  it('two-Device comparison: the Sensor lists are linked by default - choosing a Sensor on one side chooses the one with the same name on the other; unlinking stops it', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X'), sensor(2, 'Vibration Y')], 5: [sensor(11, 'Vibration X'), sensor(12, 'Vibration Y')] });
    const user = userEvent.setup();
    await openComparison();
    const selectA = await screen.findByRole('combobox', { name: 'Device A Sensor' });
    const selectB = screen.getByRole('combobox', { name: 'Device B Sensor' });
    const link = screen.getByRole('button', { name: /Unlink the two Sensor lists/ });
    expect(link).toHaveAttribute('aria-pressed', 'true');
    expect(link).toHaveAttribute('data-link-available', 'true');

    await user.selectOptions(selectA, '2');
    expect(selectB).toHaveValue('12'); // Vibration Y on Device B

    await user.selectOptions(selectB, '11'); // and the other way round
    expect(selectA).toHaveValue('1');

    await user.click(link); // unlinked
    expect(screen.getByRole('button', { name: /Link the two Sensor lists/ })).toHaveAttribute('aria-pressed', 'false');
    await user.selectOptions(selectA, '2');
    expect(selectB).toHaveValue('11'); // stays
  });

  it('two-Device comparison: every Sensor row also exists once per aggregation level (name and level in one row); linked, the other side gets the same level', async () => {
    aggregation = {
      policies: [
        { id: 21, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
        { id: 22, sensorId: 11, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
        { id: 23, sensorId: 11, sourceDataKey: 'Actual', timeScale: 'Hours', aggregationFunction: 'MAX', enabled: true },
      ],
      values: [{ bucketStart: '2026-10-20T22:00:00Z', bucketEnd: '2026-10-21T22:00:00Z', value: 3.5, sampleCount: 100, calculatedAt: '2026-10-21T10:00:00Z' }],
    };
    mockApi({ 4: [sensor(1, 'Vibration X'), sensor(2, 'Vibration Y')], 5: [sensor(11, 'Vibration X'), sensor(12, 'Vibration Y')] });
    const user = userEvent.setup();
    await openComparison();
    const selectA = await screen.findByRole('combobox', { name: 'Device A Sensor' });
    const selectB = screen.getByRole('combobox', { name: 'Device B Sensor' });

    // the raw row first, then one row per level the Sensor has (a Sensor without a level has only its own row)
    await waitFor(() => expect(within(selectA).getAllByRole('option').map((o) => o.textContent)).toEqual(['Vibration X', 'Vibration X · 1 day · Average', 'Vibration Y']));
    expect(within(selectB).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Vibration X', 'Vibration X · 1 hour · Maximum', 'Vibration X · 1 day · Average', 'Vibration Y',
    ]);

    await user.selectOptions(selectA, '1|days|avg');
    expect(selectA).toHaveValue('1|days|avg');
    expect(selectB).toHaveValue('11|days|avg'); // linked: the same indicator at the same level
    await waitFor(() => expect(lastDrawn().some((label) => label.includes('Fan 1 · Vibration X · 1 day · Average'))).toBe(true));
    expect(valueRequests.some((r) => r.includes('/api/Devices/4/Sensors/1/AggregationPolicies/21/Values'))).toBe(true);
    expect(valueRequests.some((r) => r.includes('/api/Devices/5/Sensors/11/AggregationPolicies/22/Values'))).toBe(true);

    // a Sensor row without a level goes back to the raw readings on that side only
    await user.click(screen.getByRole('button', { name: /Unlink the two Sensor lists/ }));
    await user.selectOptions(selectB, '12');
    expect(selectB).toHaveValue('12');
    expect(selectA).toHaveValue('1|days|avg');
  });

  it('two-Device comparison: the filter box searches the whole text of a row, so the aggregation level can be filtered too (every word, any order)', async () => {
    aggregation = {
      policies: [
        { id: 21, sensorId: 1, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
        { id: 23, sensorId: 11, sourceDataKey: 'Actual', timeScale: 'Hours', aggregationFunction: 'MAX', enabled: true },
        { id: 24, sensorId: 11, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'AVG', enabled: true },
      ],
      values: [],
    };
    mockApi({ 4: [sensor(1, 'Vibration X'), sensor(2, 'Vibration Y')], 5: [sensor(11, 'Vibration X'), sensor(12, 'Vibration Y')] });
    const user = userEvent.setup();
    await openComparison();
    const selectB = await screen.findByRole('combobox', { name: 'Device B Sensor' });
    await waitFor(() => expect(within(selectB).getAllByRole('option')).toHaveLength(4)); // X, X hour, X day, Y

    await user.type(screen.getByRole('textbox', { name: 'Filter Device B Sensors' }), 'average day');
    const shown = () => within(selectB).getAllByRole('option').map((o) => o.textContent);
    // only the rows with that level (the chosen row stays in the list so the select never shows a value that is not an option)
    await waitFor(() => expect(shown()).toContain('Vibration X \u00b7 1 day \u00b7 Average'));
    expect(shown().filter((label) => label?.includes('1 hour'))).toEqual([]);
    expect(shown()).not.toContain('Vibration Y');
  });

  it('two-Device comparison: the link icon is light grey when the other Device has no Sensor with that name', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Temperature')] });
    await openComparison();

    const link = await screen.findByRole('button', { name: /Unlink the two Sensor lists/ });
    expect(link).toHaveAttribute('data-link-available', 'false');
  });

  it('two-Device comparison: the two chosen Sensors share ONE chart, also when the API could not prove them compatible', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] }); // no compatibility streams at all = not proven
    await openComparison();

    // One chart (one Enlarge button, one drawing), named after both Sensors - not one panel per Device.
    expect(await screen.findAllByRole('button', { name: /Enlarge chart/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Enlarge chart: Fan 1 · Vibration X and Fan 2 · Vibration X' })).toBeInTheDocument();
    expect(screen.getAllByTestId('chart-canvas')).toHaveLength(1);
    // Both series are in that one chart (they are named Device · Sensor, so two Sensors with the same name stay apart).
    expect(await screen.findByText(/Fan 1 · Vibration X: latest 1\.5/)).toHaveTextContent('Fan 2 · Vibration X: latest 2.5');
    // The compatibility result stays visible as a notice - it no longer decides the layout.
    expect(screen.getByText('Not proven compatible')).toBeInTheDocument();
    expect(screen.getByText(/drawn in one chart as you selected them; the values are not converted or aligned/)).toBeInTheDocument();
  });

  it('single Sensor: draws the API\'s full reference set - Target, Tolerance, UCL3, UCL2, LCL2 and LCL3 - and Actual', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true)] });
    renderPage('/analytics?deviceId=4');

    await waitFor(() =>
      expect(lastDrawn()).toEqual(['RMS A Target', 'RMS A Tolerance', 'RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']),
    );
  });

  it('single Sensor, the API has no limits for it: the legend still lists the four limit lines, with no explanatory notice', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true)], 5: [sensor(1, 'RMS A', true)] });
    renderPage('/analytics?deviceId=5'); // Device 5's reading carries no target and no limits

    await waitFor(() => expect(lastDrawn()).toEqual(['RMS A', 'RMS A UCL3', 'RMS A UCL2', 'RMS A LCL2', 'RMS A LCL3']));
    expect(screen.queryByText(/No control limits|No Target/)).not.toBeInTheDocument();
  });

  it('multi Sensor, several Sensors: a clean overlay without limit lines', async () => {
    mockApi({ 4: [sensor(1, 'RMS A', true), sensor(2, 'RMS B', true)] });
    const user = userEvent.setup();
    renderPage('/analytics?deviceId=4');
    await user.click(await screen.findByRole('radio', { name: 'Multi Sensor' }));
    await user.click(await screen.findByRole('checkbox', { name: /RMS B/ }));

    await waitFor(() => expect(lastDrawn()).toEqual(['RMS A', 'RMS B']));
  });

  it('opens on the last 15 minutes, and reads the range in pages (skip/take) instead of one request', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')] });
    renderPage('/analytics?deviceId=4');

    await waitFor(() => expect(rangeRequests.length).toBeGreaterThan(0));
    const first = rangeRequests[0]!;
    expect(Date.parse(first.endDate!) - Date.parse(first.startDate!)).toBe(15 * 60 * 1000);
    expect(Math.abs(Date.parse(first.endDate!) - Date.now())).toBeLessThan(60_000); // 15 minutes up to now
    // The first page starts at the beginning; the (empty) next one tells the read it is complete.
    expect(rangeRequests.map((r) => r.skip)).toEqual(['0', '1']);
    expect(first.take).toBe('5000');
  });

  it('two-Device comparison: each Sensor gets an average line, and the server\'s UCL3 / LCL3 where it has them', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] });
    await openComparison();

    expect(await screen.findByText(/Fan 1 · Vibration X: latest 1\.5/)).toHaveTextContent('average 1.5 over 1 points');
    expect(screen.getByText(/Fan 2 · Vibration X: latest 2\.5/)).toHaveTextContent('average 2.5 over 1 points');
    // Fan 1 has control limits (drawn, in its colour); Fan 2 has none (no empty legend entries).
    // ... and its setpoint (Target and Tolerance, lower is better: target + tolerance); Fan 2 has no setpoint either.
    expect(lastDrawn()).toEqual([
      'Fan 1 · Vibration X UCL3', 'Fan 1 · Vibration X LCL3', 'Fan 1 · Vibration X Target', 'Fan 1 · Vibration X Tolerance', 'Fan 1 · Vibration X average', 'Fan 1 · Vibration X',
      'Fan 2 · Vibration X average', 'Fan 2 · Vibration X',
    ]);
    expect(screen.getByText(/dashed horizontal line of each Sensor is the average of the plotted readings/)).toBeInTheDocument();
  });

  it('says so when a series hit the load cap, because the oldest readings of the range are then left out', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] });
    bulkFor = '4'; // Fan 1 answers every page in full, so its series reaches the 20,000-point cap
    await openComparison();

    expect(await screen.findByText(/Newest 20,000 readings shown/)).toBeInTheDocument();
    expect(screen.getByText(/more readings of Fan 1 · Vibration X than one chart loads/)).toBeInTheDocument();
  });

  it('two-Device comparison: a proven-compatible pair is the same single chart, without the notice', async () => {
    mockApi({ 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] }, { fullyCompatible: true, streams: [] });
    await openComparison();

    expect(await screen.findAllByRole('button', { name: /Enlarge chart/ })).toHaveLength(1);
    expect(screen.getAllByTestId('chart-canvas')).toHaveLength(1);
    expect(screen.queryByText('Not proven compatible')).not.toBeInTheDocument();
  });

  it('two-Device comparison: a proof of another pair (the same Sensor mapped elsewhere) does not remove the notice', async () => {
    // Sensor 1 of Fan 1 is proven compatible with Sensor 12 of Fan 2 - not with Sensor 11, the one compared here.
    mockApi(
      { 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] },
      { fullyCompatible: false, streams: [{ sourceSensorId: 1, targetSensorId: 12, compatible: true, failures: [] }] },
    );
    await openComparison();

    expect(await screen.findAllByRole('button', { name: /Enlarge chart/ })).toHaveLength(1);
    expect(screen.getByText('Not proven compatible')).toBeInTheDocument();
  });

  it('two-Device comparison: the proof of exactly this pair removes the notice', async () => {
    mockApi(
      { 4: [sensor(1, 'Vibration X')], 5: [sensor(11, 'Vibration X')] },
      { fullyCompatible: false, streams: [{ sourceSensorId: 1, targetSensorId: 11, compatible: true, failures: [] }] },
    );
    await openComparison();

    expect(await screen.findAllByRole('button', { name: /Enlarge chart/ })).toHaveLength(1);
    expect(screen.queryByText('Not proven compatible')).not.toBeInTheDocument();
  });

  it('two-Device comparison: Sensors with different units still share one chart, and a notice says nothing is converted', async () => {
    mockApi({
      4: [{ ...sensor(1, 'Velocity'), unitCode: 'mm/s', unitLabel: 'mm/s' }],
      5: [{ ...sensor(11, 'Acceleration'), unitCode: 'g', unitLabel: 'g' }],
    });
    await openComparison();

    expect(await screen.findAllByRole('button', { name: /Enlarge chart/ })).toHaveLength(1);
    expect(screen.getAllByTestId('chart-canvas')).toHaveLength(1);
    const notice = screen.getByText('Different units').closest('[role="group"], div') as HTMLElement;
    expect(notice).toHaveTextContent('Fan 1 · Velocity is in mm/s, Fan 2 · Acceleration in g');
    expect(notice).toHaveTextContent('without conversion');
  });
});
