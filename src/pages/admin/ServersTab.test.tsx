import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { ServerErrorBar, ServersTab } from './ServersTab';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { setLanguage } from '@/lib/language';
import { fetchMock } from '@/test/mockFetch';
import type { ServerDto } from '@/api/hooks/servers';

// the server card asks who is signed in: only an Admin may ask another server for its replication state
const auth = { isAdmin: true };
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => auth }));

const SERVER: ServerDto = {
  id: 7,
  name: 'Plant A',
  address: 'plant-a.example.test',
  port: 8443,
  useTls: true,
  enabled: true,
  role: 'Master',
  deviceIdFrom: 1000,
  deviceIdTo: 1999,
  notes: 'LAN of plant A',
  createdAt: '2026-11-24T10:00:00Z',
  deviceCount: 3,
  isThisServer: true,
  hasKey: true,
};

const OTHER: ServerDto = {
  ...SERVER,
  id: 8,
  name: 'Plant B',
  address: '192.168.1.20',
  port: null,
  useTls: false,
  role: 'DataServer',
  deviceIdFrom: null,
  deviceIdTo: null,
  notes: null,
  enabled: false,
  isThisServer: false,
  deviceCount: 0,
};

interface Recorded {
  method: string;
  path: string;
  hasKey: boolean;
}

function mockApi(servers: ServerDto[] | { status: number; body: string }): Recorded[] {
  const calls: Recorded[] = [];
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    calls.push({ method: request.method, path: new URL(request.url).pathname, hasKey: request.headers.has('HMAC_Key') });
    if (Array.isArray(servers)) return new Response(JSON.stringify(servers), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response(servers.body, { status: servers.status, headers: { 'content-type': 'text/plain' } });
  });
  return calls;
}

function renderTab() {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <ServersTab />
        </AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  setLanguage('en');
  auth.isAdmin = true;
});

describe('ServersTab (the Company view, read-only)', () => {
  it("lists the servers that serve the Company with address, role, the Company's Device id range, Device count and the This server mark", async () => {
    const calls = mockApi([SERVER, OTHER]);
    renderTab();

    expect(await screen.findByText('Plant A')).toBeInTheDocument();
    expect(screen.getByText('https://plant-a.example.test:8443')).toBeInTheDocument();
    expect(screen.getByText(/Device ids 1000 to 1999/)).toBeInTheDocument();
    expect(screen.getByText(/3 Device\(s\)/)).toBeInTheDocument();
    expect(screen.getByText('Master')).toBeInTheDocument();
    expect(screen.getByText('This server')).toBeInTheDocument();
    expect(screen.getByText('LAN of plant A')).toBeInTheDocument();

    expect(screen.getByText('http://192.168.1.20')).toBeInTheDocument();
    expect(screen.getByText('Data server')).toBeInTheDocument();
    expect(screen.getByText(/No reserved Device id range/)).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();

    // only the Company's own list is read, with the caller's key
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((c) => c.method === 'GET' && c.path === '/api/Servers' && c.hasKey)).toBe(true);
  });

  it('has nothing to change: no add, edit, delete, key or connection test, and it says who registers the servers', async () => {
    mockApi([SERVER, { ...OTHER, enabled: true }]);
    renderTab();

    expect(await screen.findByText('Plant A')).toBeInTheDocument();
    expect(screen.getByText(/registered by the platform administrator/)).toBeInTheDocument();
    for (const name of ['Add a server', 'Edit server', 'Delete server', 'Test connection', 'Create key', 'Create a new key', 'Revoke key', 'Add a company'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('lets an Admin ask a server that copies from the master for its state, and a Reader not', async () => {
    mockApi([SERVER, { ...OTHER, enabled: true }]);
    const first = renderTab();
    expect(await screen.findByText('Plant B')).toBeInTheDocument();
    // one button: the master (the server that answers) has no replication of its own
    expect(screen.getAllByRole('button', { name: 'Check replica' })).toHaveLength(1);
    first.unmount();

    auth.isAdmin = false;
    renderTab();
    expect(await screen.findByText('Plant B')).toBeInTheDocument();
    expect(screen.getByText(/Without a key|The master has not seen a pull|Last pull seen by the master/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check replica' })).not.toBeInTheDocument();
  });

  it('says so when no server is registered, in Hungarian too', async () => {
    mockApi([]);
    setLanguage('hu');
    renderTab();
    expect(await screen.findByText('Még nincs regisztrált szerver')).toBeInTheDocument();
  });

  it('shows a failed read as an error', async () => {
    mockApi({ status: 403, body: 'Forbidden' });
    renderTab();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
  });
});

describe('ServerErrorBar', () => {
  it("shows the API's refusal translated, with its name and numbers in place", () => {
    setLanguage('hu');
    render(
      <FluentProvider theme={webLightTheme}>
        <ServerErrorBar error={new Error('The Device id range overlaps the range of the server Plant B (2000-2999).')} />
      </FluentProvider>,
    );
    expect(screen.getByText('Az eszközazonosító-tartomány átfed a(z) Plant B szerver tartományával (2000–2999).')).toBeInTheDocument();
  });
});
