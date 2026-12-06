import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { IssueDetailPage } from './IssueDetailPage';
import { AuthProvider } from '@/auth/AuthContext';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { fetchMock } from '@/test/mockFetch';
import { setLanguage } from '@/lib/language';

// jsdom has no canvas: the chart's drawing is replaced by a stub.
const drawn = vi.hoisted(() => ({ labels: [] as string[][] }));
vi.mock('react-chartjs-2', () => ({
  Line: (props: { data: { datasets: { label?: string }[] } }) => {
    drawn.labels.push(props.data.datasets.map((d) => d.label ?? ''));
    return <canvas data-testid="chart-canvas" />;
  },
}));

const ISSUE = {
  id: 5, deviceId: 1, issueKey: 1, primarySensorId: 11, sensorIds: [11], isCanonical: true, reviewState: 'PendingReview',
  periodFrom: 100, periodTo: 200, score: 7, measuredAtFrom: '2026-11-19T10:00:00Z', measuredAtTo: '2026-11-19T10:05:00Z', message: 'Vibration rose',
};

const requested: string[] = [];
let descriptions: unknown[] = [];

function mockApi(issue: Record<string, unknown> = ISSUE, rawReference = false) {
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const path = new URL((input as Request).url).pathname;
    requested.push(path);
    let body: unknown = [];
    if (path === '/api/Issue/5') body = issue;
    else if (path === '/api/Issue/5/Group') body = { canonical: issue, members: [] };
    else if (path === '/api/Devices/1/AggregationPolicies') body = [{ id: 8, sensorId: 11, sourceDataKey: 'Actual', timeScale: 'Days', aggregationFunction: 'P95', enabled: true }];
    else if (path === '/api/Devices/1/Sensors/11/AggregationPolicies/8/Values')
      body = [
        { bucketStart: '2026-11-17T23:00:00Z', bucketEnd: '2026-11-18T23:00:00Z', value: 3.2, sampleCount: 10, calculatedAt: '2026-11-19T00:00:00Z', anomaly: 1 },
        { bucketStart: '2026-11-18T23:00:00Z', bucketEnd: '2026-11-19T23:00:00Z', value: 6.4, sampleCount: 10, calculatedAt: '2026-11-20T00:00:00Z', anomaly: 2 },
      ];
    else if (path === '/api/Issue/5/CategorySuggestion') body = null;
    else if (path === '/api/Devices/1') body = { id: 1, deviceName: 'Fan 1', applicationMode: 'continuous' };
    else if (path === '/api/Devices/1/Sensors') body = [{ id: 11, name: 'Vibration X', externalSensorId: 'vx', direction: 'lowerisbetter', enabled: true }];
    else if (path === '/api/Continuous/PeriodRange') body = [{ sensorId: 11, period: 150, measured: '2026-11-19T10:02:00Z', actual: 2, anomaly: 2, ...(rawReference ? { target: 1.5, tolerance: 0.2 } : {}) }];
    else if (path === '/api/Devices/1/Maintenances') body = { items: [] };
    else if (path === '/api/Devices/1/Sensors/11/Descriptions') body = descriptions;
    else if (path === '/api/User/GetUserDetails') body = { isCompanyAdmin: true, hasAuthorizedCompany: true, userName: 'admin' };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
}

function renderPage() {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppToastProvider>
            <MemoryRouter initialEntries={['/issues/5']}>
              <Routes><Route path="/issues/:issueId" element={<IssueDetailPage />} /></Routes>
            </MemoryRouter>
          </AppToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

// Fluent dialogs are slow to mount under a loaded full-suite run; the default 5 s is too tight.
describe('IssueDetailPage telemetry chart', { timeout: 20_000 }, () => {
  beforeEach(() => {
    authStore.clearSession();
    drawn.labels = [];
    requested.length = 0;
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  it('opens the chart large in a modal window (the Enlarge button is the keyboard route of clicking the chart)', async () => {
    mockApi();
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart: Vibration X' }));
    // hidden: true - while Fluent opens the dialog (its animation) it is still marked aria-hidden, which a loaded run can catch.
    const dialog = await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    expect(dialog).toHaveTextContent('Vibration X');
    expect(dialog.querySelector('[data-testid="chart-canvas"]')).not.toBeNull();
  });

  it('the large window has the Target and tolerance switch at its top right (on by default); it hides those lines and shows them again', async () => {
    mockApi(ISSUE, true);
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Enlarge chart: Vibration X' }));
    const dialog = await screen.findByRole('dialog', { hidden: true }, { timeout: 8000 });
    const toggle = () => within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: 'Target and tolerance', hidden: true });
    expect(dialog.querySelector('.fui-DialogTitle__action')).toContainElement(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(drawn.labels.at(-1)).toContain('Vibration X Target'));

    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(drawn.labels.at(-1)).not.toContain('Vibration X Target'));
    expect(drawn.labels.at(-1)).not.toContain('Vibration X Tolerance');

    await user.click(toggle());
    await waitFor(() => expect(drawn.labels.at(-1)).toContain('Vibration X Target'));
  });

  it('writes the Issue score (the number the API calculated) under the chart', async () => {
    mockApi();
    renderPage();
    const score = await screen.findByTestId('issue-score', {}, { timeout: 10_000 });
    expect(score).toHaveTextContent('Issue score: 7');
  });

  it('an Issue raised by a daily level draws the buckets of that level (not the raw readings), says so, and marks the level on the series', async () => {
    mockApi({ ...ISSUE, sourceAggregationPolicyId: 8 });
    renderPage();

    expect(await screen.findByTestId('issue-chart-level', {}, { timeout: 10_000 })).toHaveTextContent('Aggregation shown: 1 day · 95th percentile');
    await waitFor(() => expect(drawn.labels.at(-1)).toContain('Vibration X · 1 day · 95th percentile'), { timeout: 10_000 });
    expect(drawn.labels.at(-1)).toEqual(expect.arrayContaining(['Vibration X · 1 day · 95th percentile UCL2', 'Vibration X · 1 day · 95th percentile LCL2']));
    expect(requested).toContain('/api/Devices/1/Sensors/11/AggregationPolicies/8/Values');
    expect(requested).not.toContain('/api/Continuous/PeriodRange'); // the raw readings are not read for it
  });

  it('an Issue of the raw level still draws the raw readings of its period', async () => {
    mockApi();
    renderPage();

    await waitFor(() => expect(drawn.labels.at(-1)).toContain('Vibration X'), { timeout: 10_000 });
    // the full reference set, like everywhere else: UCL3 / UCL2 / LCL2 / LCL3 (the Target and Tolerance lines are drawn where the API has a setpoint)
    expect(drawn.labels.at(-1)).toEqual(expect.arrayContaining(['Vibration X UCL3', 'Vibration X UCL2', 'Vibration X LCL2', 'Vibration X LCL3']));
    expect(requested).toContain('/api/Continuous/PeriodRange');
    expect(requested.some((p) => p.endsWith('/Values'))).toBe(false);
    expect(await screen.findByTestId('issue-chart-level')).toHaveTextContent('Aggregation shown: Raw readings');
  });
});

describe('IssueDetailPage texts: an Issue is never without one', { timeout: 20_000 }, () => {
  const SYS = 'Critical alert: Target reached. Check equipment and adjust target if no faults. Telemetries deteriorating. Monitor trend and investigate possible corrections.';

  beforeEach(() => {
    authStore.clearSession();
    setLanguage('en');
    requested.length = 0;
    descriptions = [];
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  it('shows what the calculation reported while the Issue has no message, and the automatic summary the e-mail carried', async () => {
    mockApi({ ...ISSUE, message: null, sysMessage: SYS, summaryText: 'An unknown anomaly has been detected on Fan 1.' });
    renderPage();

    expect(await screen.findByTestId('issue-system-message')).toHaveTextContent(SYS);
    expect(screen.getByText('What the analysis found')).toBeInTheDocument();
    expect(screen.getByTestId('issue-automatic-summary')).toHaveTextContent('An unknown anomaly has been detected on Fan 1.');
  });

  it('writes the sentences of the calculation in Hungarian when the language is Hungarian', async () => {
    setLanguage('hu');
    mockApi({ ...ISSUE, message: null, sysMessage: SYS });
    renderPage();

    const text = await screen.findByTestId('issue-system-message');
    expect(text).toHaveTextContent('Kritikus riasztás: Az érték túllépte a célértéket.');
    expect(text).toHaveTextContent('A mért értékek folyamatosan romlanak.');
    expect(text).not.toHaveTextContent('Target reached');
    setLanguage('en');
  });

  it('shows what the description of the indicator says a change can point to (the part from "Can point to")', async () => {
    descriptions = [
      { sensorId: 11, language: 'en', description: '## Vibration X\n\nGeneral text.\n\n### Can point to\n- bearing wear\n- cavitation\n\n### Limitations\nNot a diagnosis.' },
      { sensorId: 11, language: 'hu', description: '## Rezgés X\n\nÁltalános szöveg.\n\n### Mire utalhat\n- csapágykopás\n- kavitáció' },
    ];
    mockApi({ ...ISSUE, message: null, sysMessage: SYS });
    renderPage();

    const part = await screen.findByTestId('issue-indicator-description');
    expect(screen.getByText('What a change of this indicator can point to')).toBeInTheDocument();
    expect(within(part).getByRole('heading', { name: 'Can point to' })).toBeInTheDocument();
    expect(within(part).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['bearing wear', 'cavitation']);
    expect(part).toHaveTextContent('Not a diagnosis.');
    expect(part).not.toHaveTextContent('General text.');
  });

  it('the description part is Hungarian when the language is Hungarian', async () => {
    setLanguage('hu');
    descriptions = [
      { sensorId: 11, language: 'en', description: '### Can point to\n- bearing wear' },
      { sensorId: 11, language: 'hu', description: '### Mire utalhat\n- csapágykopás' },
    ];
    mockApi({ ...ISSUE, message: null, sysMessage: SYS });
    renderPage();

    const part = await screen.findByTestId('issue-indicator-description');
    expect(part).toHaveTextContent('csapágykopás');
    expect(screen.getByText('Mire utalhat ennek a mutatónak a változása')).toBeInTheDocument();
    setLanguage('en');
  });

  const BASE_EN =
    'Automatic base feedback (written by the system; nobody has given feedback yet).\n\nSimilar stored fault: none. The system found no earlier, reviewed case that resembles this one.\n\nWhat a change of this indicator can point to (from its description; possibilities to check, not findings):\n- bearing wear\n- cavitation\n\nWhat the statistics returned: ' +
    SYS;
  const BASE_HU =
    'Automatikus alap visszajelzés (a rendszer írta; ember még nem adott visszajelzést).\n\nHasonló tárolt hiba: nincs.\n\nMire utalhat ennek a mutatónak a változása:\n- csapágykopás\n\nAmit a statisztika jelzett: Kritikus riasztás: Az érték túllépte a célértéket.';

  it('shows the base feedback of the system while nobody has given feedback, in place of the separate sentence and description part', async () => {
    descriptions = [{ sensorId: 11, language: 'en', description: '### Can point to\n- bearing wear\n- cavitation' }];
    mockApi({ ...ISSUE, message: null, sysMessage: SYS, baseFeedbackEn: BASE_EN, baseFeedbackHu: BASE_HU });
    renderPage();

    const text = await screen.findByTestId('issue-base-feedback');
    expect(text.textContent).toBe(BASE_EN); // every line as the API wrote it
    expect(text).toHaveStyle({ whiteSpace: 'pre-wrap' });
    expect(screen.getByText('Base feedback (automatic, written by the system)')).toBeInTheDocument();
    expect(screen.queryByTestId('issue-system-message')).toBeNull();
    expect(screen.queryByTestId('issue-indicator-description')).toBeNull();
    expect(requested).not.toContain('/api/Devices/1/Sensors/11/Descriptions'); // the base feedback already carries what the description lists
  });

  it('the base feedback is the Hungarian one when the language is Hungarian', async () => {
    setLanguage('hu');
    mockApi({ ...ISSUE, message: null, sysMessage: SYS, baseFeedbackEn: BASE_EN, baseFeedbackHu: BASE_HU });
    renderPage();

    const text = await screen.findByTestId('issue-base-feedback');
    expect(text.textContent).toBe(BASE_HU);
    expect(screen.getByText('Alap visszajelzés (automatikus, a rendszer írta)')).toBeInTheDocument();
    setLanguage('en');
  });

  it('an Issue that has a message shows no base feedback even if the API sent one', async () => {
    mockApi({ ...ISSUE, sysMessage: SYS, baseFeedbackEn: BASE_EN, baseFeedbackHu: BASE_HU });
    renderPage();

    expect(await screen.findByDisplayValue('Vibration rose')).toBeInTheDocument();
    expect(screen.queryByTestId('issue-base-feedback')).toBeNull();
  });

  it('an Issue that has a message shows the message, not the sentence of the calculation; without a summary there is no summary text', async () => {
    mockApi({ ...ISSUE, sysMessage: SYS });
    renderPage();

    expect(await screen.findByDisplayValue('Vibration rose')).toBeInTheDocument();
    expect(screen.queryByTestId('issue-system-message')).toBeNull();
    expect(screen.queryByTestId('issue-automatic-summary')).toBeNull();
    expect(screen.queryByTestId('issue-indicator-description')).toBeNull();
    expect(requested).not.toContain('/api/Devices/1/Sensors/11/Descriptions'); // not read while the Issue has its own text
  });
});
