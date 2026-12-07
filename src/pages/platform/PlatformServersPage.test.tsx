import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { PlatformServersPage, TestResult } from './PlatformServersPage';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { getHomeBaseUrl } from '@/api/deviceRouting';
import { setLanguage } from '@/lib/language';
import { fetchMock } from '@/test/mockFetch';
import type { PlatformServerDto, ServerTestResultDto } from '@/api/hooks/servers';

const MASTER: PlatformServerDto = {
  id: 7,
  name: 'Cloud 1',
  address: 'cloud-1.example.test',
  port: 8443,
  useTls: true,
  enabled: true,
  role: 'Master',
  notes: 'The first server',
  createdAt: '2026-12-07T08:00:00Z',
  deviceCount: 3,
  isThisServer: true,
  hasKey: true,
  keyCreatedAt: '2026-12-07T08:05:00Z',
  thisServerKeyState: 'Matches',
  standbyOfServerId: null,
  standbyOfServerName: null,
  companies: [{ companyId: 5, companyName: 'Airport', deviceIdFrom: 1, deviceIdTo: 999, deviceCount: 3 }],
};

const DATA: PlatformServerDto = {
  ...MASTER,
  id: 8,
  name: 'Plant B',
  address: '192.168.1.20',
  port: null,
  useTls: false,
  role: 'DataServer',
  notes: null,
  deviceCount: 0,
  isThisServer: false,
  hasKey: false,
  keyCreatedAt: null,
  thisServerKeyState: null,
  companies: [{ companyId: 6, companyName: 'Brewery', deviceIdFrom: null, deviceIdTo: null, deviceCount: 0 }],
};

const COMPANIES = [
  { id: 5, name: 'Airport', enabled: true },
  { id: 6, name: 'Brewery', enabled: true },
  { id: 9, name: 'Cement works', enabled: true },
];

/** An invented value: it stands for the key the API returns once. */
const KEY = 'invented-one-time-server-key';

interface Recorded {
  method: string;
  path: string;
  body: unknown;
  hasKey: boolean;
}

type Answer = { status: number; body?: unknown };

function mockApi(servers: PlatformServerDto[], overrides: Record<string, Answer> = {}): Recorded[] {
  const calls: Recorded[] = [];
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    const text = await request.clone().text();
    calls.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined, hasKey: request.headers.has('HMAC_Key') });

    const answer: Answer =
      overrides[`${request.method} ${path}`] ??
      (request.method === 'GET'
        ? { status: 200, body: path === '/api/Platform/Companies' ? COMPANIES : path === '/api/Platform/Installation' ? { generation: 0, autoFailover: true, failoverAfterSeconds: 60, peers: [] } : servers }
        : request.method === 'DELETE'
          ? { status: 204 }
          : { status: 200, body: {} });
    const isText = typeof answer.body === 'string';
    return new Response(answer.status === 204 ? null : isText ? (answer.body as string) : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': isText ? 'text/plain' : 'application/json' },
    });
  });
  return calls;
}

function wrap(children: React.ReactNode) {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>{children}</AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

const renderPage = () => wrap(<PlatformServersPage />);

/**
 * A dialog that opens as the answer of a request arrives (or after another dialog) is, in jsdom, marked aria-hidden by Fluent's focus management for a moment or for
 * good - the same quirk DevicePrincipalPage.test.tsx works around. These queries look at it regardless.
 */
const HIDDEN = { hidden: true } as const;
const findDialog = () => screen.findByRole('dialog', HIDDEN, { timeout: 10_000 });
/** The dialog that shows the key: the only one with a text box (the page itself has none while no editor is open). */
const findKeyDialog = async () => (await screen.findByRole('textbox', HIDDEN, { timeout: 10_000 })).closest<HTMLElement>('[role="dialog"]')!;

/** The card of one server (its aria-label is the server's name). */
const card = async (name: string) => within(await screen.findByRole('group', { name }));

// The first Fluent dialog of a worker is slow to open when the whole suite runs in parallel: give these tests room instead of a flaky 5 s.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => setLanguage('en'));

describe('PlatformServersPage: the list', () => {
  it('lists every server of the installation with role, address, its id for the .env file, and the companies it serves', async () => {
    const calls = mockApi([MASTER, DATA]);
    renderPage();

    const master = await card('Cloud 1');
    expect(master.getByText('Master')).toBeInTheDocument();
    expect(master.getByText('This server')).toBeInTheDocument();
    expect(master.getByText('https://cloud-1.example.test:8443')).toBeInTheDocument();
    expect(master.getByText(/Server id \(Server__Id\): 7/)).toBeInTheDocument();
    expect(master.getByText('The first server')).toBeInTheDocument();
    expect(master.getByText('Airport')).toBeInTheDocument();
    expect(master.getByText(/Device ids 1 to 999/)).toBeInTheDocument();

    const data = await card('Plant B');
    expect(data.getByText('Data server')).toBeInTheDocument();
    expect(data.getByText('http://192.168.1.20')).toBeInTheDocument();
    expect(data.getByText(/Server id \(Server__Id\): 8/)).toBeInTheDocument();
    expect(data.getByText('Brewery')).toBeInTheDocument();
    expect(data.getByText(/No reserved Device id range/)).toBeInTheDocument();

    expect(screen.queryByText('No master is set')).not.toBeInTheDocument();
    expect(calls.every((c) => c.method === 'GET' && c.hasKey)).toBe(true);
    expect(calls.map((c) => c.path).sort()).toEqual(['/api/Platform/Companies', '/api/Platform/Servers']);
  });

  it('warns while no server is the master, and says that nothing changes for the Devices yet', async () => {
    mockApi([DATA]);
    renderPage();
    expect(await screen.findByText('No master is set')).toBeInTheDocument();
    expect(screen.getByText(/Say which server is the master/)).toBeInTheDocument();
  });

  it('says so when nothing is registered, without the master warning', async () => {
    mockApi([]);
    renderPage();
    expect(await screen.findByText('No servers registered yet')).toBeInTheDocument();
    expect(screen.getByText(/Add the first one/)).toBeInTheDocument();
    expect(screen.queryByText('No master is set')).not.toBeInTheDocument();
  });

  it('shows a standby with the server it is the copy of, and no company list of its own', async () => {
    mockApi([MASTER, { ...DATA, id: 9, name: 'Spare', role: 'Standby', standbyOfServerId: 7, standbyOfServerName: 'Cloud 1', companies: [] }]);
    renderPage();
    const spare = await card('Spare');
    expect(spare.getByText('Standby')).toBeInTheDocument();
    expect(spare.getByText(/Standby of Cloud 1/)).toBeInTheDocument();
    expect(spare.getByText(/A standby serves what its server serves/)).toBeInTheDocument();
    expect(spare.queryByRole('button', { name: 'Add a company' })).not.toBeInTheDocument();
  });
});

describe('PlatformServersPage: adding, changing and deleting a server', () => {
  it('adds a server as the master: sends the typed values, authenticated, and reads the list again', async () => {
    const calls = mockApi([]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Add a server' }));
    await user.type(screen.getByLabelText(/^Name/), '  Cloud 1 ');
    await user.type(screen.getByLabelText(/^Address/), 'cloud-1.example.test');
    await user.type(screen.getByLabelText('Port'), '8443');
    await user.selectOptions(screen.getByLabelText('Role'), 'Master');
    expect(screen.queryByLabelText(/^Standby of/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.path).toBe('/api/Platform/Servers');
    expect(post.hasKey).toBe(true);
    expect(post.body).toEqual({ name: 'Cloud 1', address: 'cloud-1.example.test', port: 8443, useTls: true, enabled: true, role: 'Master', standbyOfServerId: null, linkAddress: null, notes: null });
    await waitFor(() => expect(calls.filter((c) => c.method === 'GET' && c.path === '/api/Platform/Servers').length).toBeGreaterThan(1));
  });

  it('wants a standby to name its server, offers only servers that are not standbys, and sends the choice', async () => {
    const calls = mockApi([MASTER, { ...DATA, id: 9, name: 'Spare', role: 'Standby', standbyOfServerId: 7, standbyOfServerName: 'Cloud 1', companies: [] }]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Add a server' }));
    await user.type(screen.getByLabelText(/^Name/), 'Spare 2');
    await user.type(screen.getByLabelText(/^Address/), 'spare-2.example.test');
    await user.selectOptions(screen.getByLabelText('Role'), 'Standby');
    const standbyOf = screen.getByLabelText(/^Standby of/) as HTMLSelectElement;
    expect(Array.from(standbyOf.options).map((o) => o.text)).toEqual(['Choose a server', 'Cloud 1']);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A standby must name the server it is the copy of.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);

    await user.selectOptions(standbyOf, '7');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ name: 'Spare 2', role: 'Standby', standbyOfServerId: 7 });
  });

  it('refuses a bad address before any request is made', async () => {
    const calls = mockApi([]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Add a server' }));
    await user.type(screen.getByLabelText(/^Name/), 'Cloud 1');
    await user.type(screen.getByLabelText(/^Address/), 'https://cloud-1.example.test');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The address must be a host name, DNS name, IPv4 or IPv6 address, without scheme, port or path.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it("changes a server, and shows the API's refusal of a second master in Hungarian with the name in place", async () => {
    const calls = mockApi([MASTER, DATA], { 'PUT /api/Platform/Servers/8': { status: 409, body: 'The installation already has a master: Cloud 1.' } });
    setLanguage('hu');
    const user = userEvent.setup();
    renderPage();

    await user.click((await card('Plant B')).getByRole('button', { name: 'Szerver szerkesztése' }));
    await user.selectOptions(screen.getByLabelText('Szerepkör'), 'Master');
    await user.click(screen.getByRole('button', { name: 'Mentés' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ name: 'Plant B', address: '192.168.1.20', port: null, useTls: false, role: 'Master', standbyOfServerId: null });
    expect(await screen.findByText('A telepítésnek már van mastere: Cloud 1.')).toBeInTheDocument();
  });

  it('cannot delete a server that has Devices or a standby, and says why', async () => {
    mockApi([MASTER, { ...DATA, id: 9, name: 'Spare', role: 'Standby', standbyOfServerId: 8, standbyOfServerName: 'Plant B', companies: [] }, DATA]);
    renderPage();

    const master = await card('Cloud 1');
    expect(master.getByRole('button', { name: 'Delete server' })).toBeDisabled();
    expect(master.getByText('A server with Devices cannot be deleted - move its Devices to another server first.')).toBeInTheDocument();

    const data = await card('Plant B');
    expect(data.getByRole('button', { name: 'Delete server' })).toBeDisabled();
    expect(data.getByText('Spare is a standby of this server - change or delete that one first.')).toBeInTheDocument();

    expect((await card('Spare')).getByRole('button', { name: 'Delete server' })).toBeEnabled();
  });

  it('deletes after a confirmation', async () => {
    const calls = mockApi([MASTER, DATA]);
    const user = userEvent.setup();
    renderPage();

    await user.click((await card('Plant B')).getByRole('button', { name: 'Delete server' }));
    const dialog = await findDialog();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(within(dialog).getByRole('button', { ...HIDDEN, name: 'Delete server' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/api/Platform/Servers/8')).toBe(true));
  });
});

describe('PlatformServersPage: the companies of a server', () => {
  it('adds a company with its Device ids: only companies not yet on the server are offered', async () => {
    const calls = mockApi([MASTER, DATA]);
    const user = userEvent.setup();
    renderPage();

    const master = await card('Cloud 1');
    await user.click(master.getByRole('button', { name: 'Add a company' }));
    const company = master.getByLabelText('Company') as HTMLSelectElement;
    expect(Array.from(company.options).map((o) => o.text)).toEqual(['Choose a company', 'Brewery', 'Cement works']);

    // nothing chosen: said next to the field, nothing sent
    await user.click(master.getByRole('button', { name: 'Add' }));
    expect(await master.findByText('Choose a company.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);

    await user.selectOptions(company, '9');
    await user.type(master.getByLabelText('First Device id'), '2000');
    await user.type(master.getByLabelText('Last Device id'), '2999');
    await user.click(master.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.path).toBe('/api/Platform/Servers/7/Companies/9');
    expect(put.body).toEqual({ deviceIdFrom: 2000, deviceIdTo: 2999 });
    expect(put.hasKey).toBe(true);
  });

  it('adds a company without a range, and refuses half a range before any request', async () => {
    const calls = mockApi([MASTER, DATA]);
    const user = userEvent.setup();
    renderPage();

    const data = await card('Plant B');
    await user.click(data.getByRole('button', { name: 'Add a company' }));
    await user.selectOptions(data.getByLabelText('Company'), '5');
    await user.type(data.getByLabelText('First Device id'), '10');
    await user.click(data.getByRole('button', { name: 'Add' }));
    expect(await data.findByText('The Device id range needs both ends, between 1 and 32767, the first not above the last.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);

    await user.clear(data.getByLabelText('First Device id'));
    await user.click(data.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.path).toBe('/api/Platform/Servers/8/Companies/5');
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ deviceIdFrom: null, deviceIdTo: null });
  });

  it("changes a company's Device ids, and shows the API's refusal of an overlap in Hungarian", async () => {
    const calls = mockApi([MASTER, DATA], {
      'PUT /api/Platform/Servers/7/Companies/5': { status: 409, body: 'The Device id range overlaps the range of the server Plant B (2000-2999).' },
    });
    setLanguage('hu');
    const user = userEvent.setup();
    renderPage();

    const master = await card('Cloud 1');
    await user.click(master.getByRole('button', { name: 'A(z) Airport eszközazonosítóinak módosítása' }));
    const first = master.getByLabelText('Első eszközazonosító') as HTMLInputElement;
    expect(first.value).toBe('1');
    await user.clear(first);
    await user.type(first, '1500');
    const last = master.getByLabelText('Utolsó eszközazonosító');
    await user.clear(last);
    await user.type(last, '2500');
    await user.click(master.getByRole('button', { name: 'Mentés' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ deviceIdFrom: 1500, deviceIdTo: 2500 });
    expect(await screen.findByText('Az eszközazonosító-tartomány átfed a(z) Plant B szerver tartományával (2000–2999).')).toBeInTheDocument();
  });

  it('takes a company off a server after a confirmation, but not while its Devices are there', async () => {
    const calls = mockApi([MASTER, DATA]);
    const user = userEvent.setup();
    renderPage();

    expect((await card('Cloud 1')).getByRole('button', { name: 'Take Airport off this server' })).toBeDisabled();

    await user.click((await card('Plant B')).getByRole('button', { name: 'Take Brewery off this server' }));
    const dialog = await findDialog();
    expect(within(dialog).getByText(/Plant B will no longer serve Brewery/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(within(dialog).getByRole('button', { ...HIDDEN, name: 'Remove' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/api/Platform/Servers/8/Companies/6')).toBe(true));
  });
});

describe('PlatformServersPage: the key of a server', () => {
  it('creates the first key at once, shows the .env lines ONCE, and drops the key when the dialog closes', async () => {
    const calls = mockApi([MASTER, DATA], { 'POST /api/Platform/Servers/8/Key': { status: 200, body: { key: KEY } } });
    const user = userEvent.setup();
    renderPage();

    const data = await card('Plant B');
    expect(data.getByText('No key')).toBeInTheDocument();
    await user.click(data.getByRole('button', { name: 'Create key' }));

    const dialog = await findKeyDialog();
    const lines = (within(dialog).getByRole('textbox', HIDDEN) as HTMLTextAreaElement).value;
    expect(lines).toBe(`Server__Role=Replica\nServer__Id=8\nServer__MasterUrl=${getHomeBaseUrl()}\nServer__Key=${KEY}`);
    expect(within(dialog).getByText(/shown only now and is not stored/)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST' && c.path === '/api/Platform/Servers/8/Key')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { ...HIDDEN, name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', HIDDEN)).not.toBeInTheDocument());
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('asks before replacing a key, and gives the master only its id and key', async () => {
    const calls = mockApi([MASTER, DATA], { 'POST /api/Platform/Servers/7/Key': { status: 200, body: { key: KEY } } });
    const user = userEvent.setup();
    renderPage();

    const master = await card('Cloud 1');
    expect(master.getByText('Key issued')).toBeInTheDocument();
    await user.click(master.getByRole('button', { name: 'Create a new key' }));
    const confirm = await findDialog();
    expect(within(confirm).getByText(/The current key of Cloud 1 stops working at once/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await user.click(within(confirm).getByRole('button', { ...HIDDEN, name: 'Create a new key' }));

    const shown = await findKeyDialog();
    expect((within(shown).getByRole('textbox', HIDDEN) as HTMLTextAreaElement).value).toBe(`Server__Id=7\nServer__Key=${KEY}`);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);

    await user.click(within(shown).getByRole('button', { ...HIDDEN, name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', HIDDEN)).not.toBeInTheDocument());
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('revokes a key after a confirmation', async () => {
    const calls = mockApi([MASTER, DATA]);
    const user = userEvent.setup();
    renderPage();

    await user.click((await card('Cloud 1')).getByRole('button', { name: 'Revoke key' }));
    const dialog = await findDialog();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(within(dialog).getByRole('button', { ...HIDDEN, name: 'Revoke key' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/api/Platform/Servers/7/Key')).toBe(true));
  });

  it('says whether the key in the .env file of the server that answers is the one issued here', async () => {
    mockApi([MASTER]);
    const first = renderPage();
    expect(await screen.findByText('In place')).toBeInTheDocument();
    expect(screen.getByText("The key in this server's .env file is the one issued here.")).toBeInTheDocument();
    first.unmount();

    mockApi([{ ...MASTER, thisServerKeyState: 'NotSetOnServer' }]);
    const second = renderPage();
    expect(await screen.findByText('Not in place')).toBeInTheDocument();
    expect(screen.getByText("A key was issued, but this server's .env file has none (Server__Key).")).toBeInTheDocument();
    second.unmount();

    mockApi([{ ...MASTER, thisServerKeyState: 'DoesNotMatch' }]);
    renderPage();
    expect(await screen.findByText('Not in place')).toBeInTheDocument();
    expect(screen.getByText(/is not the one issued here/)).toBeInTheDocument();
  });
});

describe('PlatformServersPage: the connection test', () => {
  const RESULT: ServerTestResultDto = {
    serverId: 8,
    checkedAt: '2026-12-07T09:00:00Z',
    url: 'http://192.168.1.20',
    isThisServer: false,
    reachable: true,
    error: null,
    elapsedMs: 42,
    version: '1.2.3',
    reportedServerId: 8,
    serverIdMatches: true,
    reportedRole: 'Replica',
    keyState: 'Matches',
    clockDifferenceSeconds: 0.4,
  };

  it('asks the API to call the server and shows what it found', async () => {
    const calls = mockApi([MASTER, DATA], { 'POST /api/Platform/Servers/8/Test': { status: 200, body: RESULT } });
    const user = userEvent.setup();
    renderPage();

    const data = await card('Plant B');
    await user.click(data.getByRole('button', { name: 'Test connection' }));

    expect(await data.findByText('The connection works')).toBeInTheDocument();
    expect(data.getByText('A PRECOG API answered at http://192.168.1.20 in 42 ms (version 1.2.3).')).toBeInTheDocument();
    expect(data.getByText('It runs as this entry (Server__Id = 8).')).toBeInTheDocument();
    expect(data.getByText('It runs as a server that copies from the master (Server__Role = Replica).')).toBeInTheDocument();
    expect(data.getByText('Its .env file holds the key issued for this entry.')).toBeInTheDocument();
    expect(data.getByText('The two clocks agree.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', path: '/api/Platform/Servers/8/Test', body: undefined, hasKey: true }]);
  });

  it('shows a server that did not answer as a result with its reason, in Hungarian too', async () => {
    mockApi([MASTER, DATA], {
      'POST /api/Platform/Servers/8/Test': { status: 200, body: { ...RESULT, reachable: false, error: 'No answer within 8 seconds.', version: null, reportedServerId: null, serverIdMatches: null, keyState: 'Unknown' } },
    });
    setLanguage('hu');
    const user = userEvent.setup();
    renderPage();

    const data = await card('Plant B');
    await user.click(data.getByRole('button', { name: 'Kapcsolat tesztelése' }));
    expect(await data.findByText('A szerver nem válaszolt a tesztre')).toBeInTheDocument();
    expect(data.getByText(/8 másodperc/)).toBeInTheDocument();
    expect(data.getByText(/http:\/\/192\.168\.1\.20/, { selector: '.fui-MessageBarBody' })).toBeInTheDocument();
  });

  it('says what is not in place when the server answers as another entry, without a key, with a clock that is off', () => {
    wrap(<TestResult server={DATA} result={{ ...RESULT, reportedServerId: 3, serverIdMatches: false, reportedRole: 'Master', keyState: 'NotSetOnServer', clockDifferenceSeconds: -75.2 }} />);
    expect(screen.getByText('The server answers, but something is not in place')).toBeInTheDocument();
    expect(screen.getByText('It runs as another entry (Server__Id = 3), not as this one (8).')).toBeInTheDocument();
    expect(screen.getByText('It runs as a master (Server__Role is not Replica).')).toBeInTheDocument();
    expect(screen.getByText('Its .env file has no key (Server__Key).')).toBeInTheDocument();
    expect(screen.getByText('Its clock differs from the clock of this server by 75 seconds.')).toBeInTheDocument();
  });

  it('says what to write into the .env file of a server that does not know which entry it is, and what a wrong or missing key means', () => {
    const first = wrap(<TestResult server={DATA} result={{ ...RESULT, reportedServerId: null, serverIdMatches: false, keyState: 'DoesNotMatch' }} />);
    expect(screen.getByText('It does not know which entry it is: its .env file has no Server__Id. Write Server__Id = 8 into it.')).toBeInTheDocument();
    expect(screen.getByText('Its .env file holds another key than the one issued for this entry.')).toBeInTheDocument();
    first.unmount();

    wrap(<TestResult server={DATA} result={{ ...RESULT, keyState: 'NoKeyIssued' }} />);
    expect(screen.getByText('The server answers, but something is not in place')).toBeInTheDocument();
    expect(screen.getByText('No key was created for this entry yet, so there is nothing to compare.')).toBeInTheDocument();
  });

  it('answers for the server it runs on without a network call, and says so', () => {
    wrap(<TestResult server={MASTER} result={{ ...RESULT, serverId: 7, isThisServer: true, url: null, reportedServerId: 7, reportedRole: 'Master', clockDifferenceSeconds: null }} />);
    expect(screen.getByText('The connection works')).toBeInTheDocument();
    expect(screen.getByText('This is the server that answers you: it was asked directly, without a network call (version 1.2.3).')).toBeInTheDocument();
    expect(screen.queryByText('The two clocks agree.')).not.toBeInTheDocument();
  });
});
