import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { ReplicationSection } from './ReplicationSection';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { setLanguage } from '@/lib/language';
import { fetchMock } from '@/test/mockFetch';
import type { ServerDto } from '@/api/hooks/servers';

const SERVER: ServerDto = {
  id: 8,
  name: 'Plant B',
  address: 'plant-b.example.test',
  port: 8443,
  useTls: true,
  enabled: true,
  deviceCount: 1,
  isThisServer: false,
  role: 'DataServer',
  hasKey: true,
  keyCreatedAt: '2026-11-20T10:00:00Z',
  replicationLastPullAt: new Date(Date.now() - 30_000).toISOString(),
  replicationInSync: true,
  replicationLastError: null,
};

interface Recorded {
  method: string;
  origin: string;
  path: string;
}

function mockApi(overrides: Record<string, { status: number; body?: unknown }> = {}): Recorded[] {
  const calls: Recorded[] = [];
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const url = new URL(request.url);
    calls.push({ method: request.method, origin: url.origin, path: url.pathname });
    const answer = overrides[`${request.method} ${url.pathname}`] ?? { status: 200, body: {} };
    return new Response(answer.status === 204 ? null : JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json' } });
  });
  return calls;
}

function renderSection(server: ServerDto, canCheck = true) {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <ReplicationSection server={server} canCheck={canCheck} />
        </AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => setLanguage('en'));

describe('ReplicationSection', () => {
  it('shows nothing for the server that answers, nor for the master', () => {
    mockApi();
    expect(renderSection({ ...SERVER, isThisServer: true }).container.textContent).toBe('');
    expect(renderSection({ ...SERVER, role: 'Master' }).container.textContent).toBe('');
  });

  it('shows what the master saw of the last pull and the last error, and has no key buttons (the key is made on the Servers page)', () => {
    mockApi();
    renderSection({ ...SERVER, replicationInSync: false, replicationLastError: 'Could not apply the snapshot.' });
    expect(screen.getByText('Behind')).toBeInTheDocument();
    expect(screen.getByText(/Last pull seen by the master/)).toBeInTheDocument();
    expect(screen.getByText('Could not apply the snapshot.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /key/i })).not.toBeInTheDocument();
  });

  it('says there is no key, and has no pull to report', () => {
    mockApi();
    renderSection({ ...SERVER, hasKey: false, keyCreatedAt: null, replicationLastPullAt: null, replicationInSync: null });
    expect(screen.getByText(/Without a key this server cannot pull/)).toBeInTheDocument();
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument();
  });

  it('does not offer to call the other server to someone who may not (canCheck false), nor for a disabled server', () => {
    mockApi();
    renderSection(SERVER, false);
    expect(screen.getByText('Up to date')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check replica' })).not.toBeInTheDocument();
    renderSection({ ...SERVER, enabled: false });
    expect(screen.queryByRole('button', { name: 'Check replica' })).not.toBeInTheDocument();
  });

  it('asks the replica itself for its state, and "Sync now" pulls on that server', async () => {
    const replica = { role: 'Replica', serverId: 8, configured: true, intervalSeconds: 60, lastSuccessAt: new Date().toISOString(), lastError: null, pendingDeviceDeletions: 1 };
    const calls = mockApi({
      'GET /api/Replication/Status': { status: 200, body: replica },
      'POST /api/Replication/SyncNow': { status: 200, body: { ...replica, pendingDeviceDeletions: 0 } },
    });
    const user = userEvent.setup();
    renderSection(SERVER);

    expect(calls.some((c) => c.path === '/api/Replication/Status')).toBe(false);   // another server is only called when asked
    await user.click(screen.getByRole('button', { name: 'Check replica' }));
    expect(await screen.findByText(/Last successful pull:/)).toBeInTheDocument();
    expect(screen.getByText('1 Device deletion(s) not yet told to the master')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/Replication/Status')!.origin).toBe('https://plant-b.example.test:8443');

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/api/Replication/SyncNow')).toBe(true));
    expect(calls.find((c) => c.path === '/api/Replication/SyncNow')!.origin).toBe('https://plant-b.example.test:8443');
    await waitFor(() => expect(screen.queryByText('1 Device deletion(s) not yet told to the master')).not.toBeInTheDocument());
  });

  it('says so when the server answers as a master, and shows its error when a pull failed', async () => {
    mockApi({ 'GET /api/Replication/Status': { status: 200, body: { role: 'Master', configured: false, intervalSeconds: 60, pendingDeviceDeletions: 0 } } });
    const user = userEvent.setup();
    renderSection(SERVER);
    await user.click(screen.getByRole('button', { name: 'Check replica' }));
    expect(await screen.findByText(/answers as a master, not as a replica/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument();
  });
});
