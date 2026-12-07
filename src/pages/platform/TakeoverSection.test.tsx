import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { TakeoverSection } from './TakeoverSection';
import { isValidFailoverLimit } from '@/lib/serverForm';
import { AppToastProvider } from '@/components/ToastProvider';
import * as authStore from '@/auth/authStore';
import { setLanguage } from '@/lib/language';
import { fetchMock } from '@/test/mockFetch';
import type { InstallationDto, PlatformServerDto } from '@/api/hooks/servers';

const MASTER: PlatformServerDto = { id: 7, name: 'Cloud 1', address: 'cloud-1.example.test', useTls: true, enabled: true, role: 'Master', isThisServer: true, companies: [] };
const SPARE: PlatformServerDto = { id: 9, name: 'Spare', address: 'cloud-1.example.test', useTls: true, enabled: true, role: 'Standby', standbyOfServerId: 7, standbyOfServerName: 'Cloud 1', companies: [] };

const ON_MASTER: InstallationDto = {
  generation: 2,
  autoFailover: true,
  failoverAfterSeconds: 60,
  lastTakeoverAt: '2026-12-01T10:00:00Z',
  lastTakeoverReason: 'Automatic: the master (Spare) did not answer for 60 seconds.',
  thisServerId: 7,
  thisServerRole: 'Master',
  thisServerStoodDown: false,
  stoodDownReason: null,
  peers: [{ serverId: 9, name: 'Spare', checkedAt: '2026-12-07T12:00:00Z', reachable: true, error: null, lastSeenAt: '2026-12-07T12:00:00Z', role: 'Standby', generation: 2, stoodDown: false, databaseReadOnly: true }],
};

interface Recorded {
  method: string;
  path: string;
  body: unknown;
}

function mockApi(installation: InstallationDto, overrides: Record<string, { status: number; body?: unknown }> = {}): Recorded[] {
  const calls: Recorded[] = [];
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    const text = await request.clone().text();
    calls.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined });
    const answer = overrides[`${request.method} ${path}`] ?? { status: 200, body: request.method === 'PUT' ? { ...installation, ...(text ? JSON.parse(text) : {}) } : installation };
    const isText = typeof answer.body === 'string';
    return new Response(isText ? (answer.body as string) : JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': isText ? 'text/plain' : 'application/json' } });
  });
  return calls;
}

function renderSection(servers: PlatformServerDto[]) {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <FluentProvider theme={webLightTheme}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <TakeoverSection servers={servers} />
        </AppToastProvider>
      </QueryClientProvider>
    </FluentProvider>,
  );
}

const HIDDEN = { hidden: true } as const;
vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => setLanguage('en'));

describe('TakeoverSection', () => {
  it('is not shown, and asks nothing, in an installation without a standby', async () => {
    const calls = mockApi(ON_MASTER);
    renderSection([MASTER]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Takeover of the master role')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('shows the counter, the last takeover, the settings and what the master knows of its standby', async () => {
    mockApi(ON_MASTER);
    renderSection([MASTER, SPARE]);

    expect(await screen.findByText('Takeover counter: 2')).toBeInTheDocument();
    expect(screen.getByText(/Last takeover: .* - Automatic: the master \(Spare\) did not answer for 60 seconds\./)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Automatic takeover/ })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Take over after (seconds)' })).toHaveValue('60');
    expect(screen.getByText('Answers')).toBeInTheDocument();
    expect(screen.getByText('Standby, takeover counter 2')).toBeInTheDocument();
    expect(screen.queryByText(/is not a copy that follows the master/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hand over to Spare' })).toBeEnabled();
  });

  it('warns when the standby does not answer, and when its database does not follow the master', async () => {
    mockApi({ ...ON_MASTER, peers: [{ ...ON_MASTER.peers![0], reachable: false, error: 'No answer within 8 seconds.' }] });
    const first = renderSection([MASTER, SPARE]);
    expect(await screen.findByText('Does not answer')).toBeInTheDocument();
    expect(screen.getByText('No answer within 8 seconds.')).toBeInTheDocument();
    first.unmount();

    mockApi({ ...ON_MASTER, peers: [{ ...ON_MASTER.peers![0], databaseReadOnly: false }] });
    renderSection([MASTER, SPARE]);
    expect(await screen.findByText(/Its database is not a copy that follows the master/)).toBeInTheDocument();
  });

  it('saves the switch and the time limit, and refuses a limit outside 15 to 3600 seconds', async () => {
    const user = userEvent.setup();
    const calls = mockApi(ON_MASTER);
    renderSection([MASTER, SPARE]);

    const limit = await screen.findByRole('textbox', { name: 'Take over after (seconds)' });
    const save = screen.getByRole('button', { name: 'Save settings' });
    expect(save).toBeDisabled(); // nothing changed yet
    await user.clear(limit);
    await user.type(limit, '5');
    expect(screen.getByText('The time limit must be between 15 and 3600 seconds.')).toBeInTheDocument();
    expect(save).toBeDisabled();

    await user.clear(limit);
    await user.type(limit, '120');
    await user.click(screen.getByRole('switch', { name: /Automatic takeover/ }));
    await user.click(save);

    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toBeDefined());
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/api/Platform/Installation', body: { autoFailover: false, failoverAfterSeconds: 120 } });
    expect(await screen.findByText('Takeover settings saved')).toBeInTheDocument();

    expect(isValidFailoverLimit('15')).toBe(true);
    expect(isValidFailoverLimit('3600')).toBe(true);
    expect(isValidFailoverLimit('14')).toBe(false);
    expect(isValidFailoverLimit('3601')).toBe(false);
    expect(isValidFailoverLimit('1.5')).toBe(false);
    expect(isValidFailoverLimit('')).toBe(false);
  });

  it('hands the master role over only after the confirmation, and says so when the standby could not be reached', async () => {
    const user = userEvent.setup();
    const calls = mockApi(ON_MASTER, { 'POST /api/Platform/Servers/9/HandOver': { status: 502, body: 'Spare could not be reached. This server stays the master.' } });
    renderSection([MASTER, SPARE]);

    await user.click(await screen.findByRole('button', { name: 'Hand over to Spare' }));
    const dialog = within(await screen.findByRole('dialog', HIDDEN, { timeout: 10_000 }));
    expect(dialog.getByText(/This server stops accepting Devices at once, and Spare becomes the master/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await user.click(dialog.getByRole('button', { name: 'Hand over', hidden: true }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.path).toBe('/api/Platform/Servers/9/HandOver'));
    expect(await screen.findByText('Spare could not be reached. This server stays the master.')).toBeInTheDocument();
  });

  it('says on a master that stood down that it accepts no Devices, and offers no handover there - in Hungarian too', async () => {
    setLanguage('hu');
    mockApi({
      ...ON_MASTER,
      thisServerStoodDown: true,
      stoodDownReason: 'Spare took the master role over (generation 3, this server holds 2). This server accepts no Devices: make it the standby of Spare.',
    });
    renderSection([MASTER, SPARE]);

    expect(await screen.findByText('Ez a szerver már nem fogad eszközöket')).toBeInTheDocument();
    expect(screen.getByText('Spare átvette a master szerepet (számláló: 3, ezen a szerveren: 2). Ez a szerver nem fogad eszközöket: állítsd be Spare tartalékaként.')).toBeInTheDocument();
    expect(screen.getByText('Átvételi számláló: 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Átadás neki/ })).not.toBeInTheDocument();
  });

  it('on the standby says that it is the standby, and offers no handover', async () => {
    mockApi({ ...ON_MASTER, thisServerId: 9, thisServerRole: 'Standby', peers: [{ ...ON_MASTER.peers![0], serverId: 7, name: 'Cloud 1', role: 'Master', databaseReadOnly: false }] });
    renderSection([MASTER, SPARE]);

    expect(await screen.findByText(/You are on the standby/)).toBeInTheDocument();
    expect(screen.getByText('Master, takeover counter 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hand over to Spare' })).not.toBeInTheDocument();
    expect(screen.queryByText(/is not a copy that follows the master/)).not.toBeInTheDocument();
  });
});
