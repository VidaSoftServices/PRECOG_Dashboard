import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient } from '@/api/queryClient';
import { AuthProvider, useAuth } from './AuthContext';
import * as authStore from './authStore';
import { loadLoginPage } from './loadLoginPage';
import { fetchMock, mockFetchJsonAlways } from '@/test/mockFetch';

function Consumer() {
  const { hasAuthorizedCompany, userDetails } = useAuth();
  return <div>hasAuthorizedCompany: {String(hasAuthorizedCompany)} | companyName: {userDetails?.companyName ?? 'loading'}</div>;
}

function renderWithSession() {
  authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  return render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
}

vi.mock('./loadLoginPage', () => ({ loadLoginPage: vi.fn() }));

describe('AuthContext hasAuthorizedCompany', () => {
  beforeEach(() => {
    authStore.clearSession();
  });

  it('is true once CurrentUserDto resolves a real Company', async () => {
    mockFetchJsonAlways(200, {
      userId: 1,
      companyId: 1,
      companyName: 'Acme Manufacturing',
      hasAuthorizedCompany: true,
      isCompanyAdmin: false,
    });
    renderWithSession();
    expect(await screen.findByText(/hasAuthorizedCompany: true/)).toBeInTheDocument();
    expect(screen.getByText(/companyName: Acme Manufacturing/)).toBeInTheDocument();
  });

  it('is false for the documented "Unknown" no-Company response, never fabricating access', async () => {
    mockFetchJsonAlways(200, {
      userId: 2,
      companyId: null,
      companyName: 'Unknown',
      hasAuthorizedCompany: false,
      isCompanyAdmin: false,
    });
    renderWithSession();
    expect(await screen.findByText(/hasAuthorizedCompany: false/)).toBeInTheDocument();
  });
});

describe('AuthContext logout', () => {
  beforeEach(() => {
    authStore.clearSession();
  });

  it('forgets everything of the person: session, cached data, and loads /login afresh', async () => {
    mockFetchJsonAlways(200, { userId: 1, companyId: 1, companyName: 'Acme', hasAuthorizedCompany: true, isCompanyAdmin: true });
    queryClient.setQueryData(['devices'], [{ id: 1, name: 'KS4' }]);

    function SignOut() {
      const { logout } = useAuth();
      return <button onClick={logout}>sign out</button>;
    }
    authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    render(
      <AuthProvider>
        <SignOut />
      </AuthProvider>,
    );
    await userEvent.click(screen.getByText('sign out'));

    expect(authStore.getSession()).toBeNull();
    expect(queryClient.getQueryData(['devices'])).toBeUndefined(); // the previous person's cached Devices are gone
    await waitFor(() => expect(loadLoginPage).toHaveBeenCalledTimes(1)); // after the session is ended on the API: a full page load: no module-level or in-tree state survives
  });
});

describe('AuthContext setEmailNotification', () => {
  beforeEach(() => {
    authStore.clearSession();
  });

  it('saves the e-mail about new Issues for the signed-in person and shows the new state at once; a refusal changes nothing', async () => {
    const user = userEvent.setup();
    const calls: { method: string; path: string; body: unknown }[] = [];
    let refuse = false;
    fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
      const request = input as Request;
      const path = new URL(request.url).pathname;
      const text = await request.clone().text();
      calls.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined });
      if (request.method === 'PUT') return refuse ? new Response('refused', { status: 409 }) : new Response(null, { status: 204 });
      return new Response(JSON.stringify({ userId: 1, companyId: 1, companyName: 'Acme', hasAuthorizedCompany: true, isCompanyAdmin: false, emailNotification: false }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    function Switch() {
      const { userDetails, setEmailNotification } = useAuth();
      return (
        <>
          <div>mail: {userDetails ? String(userDetails.emailNotification) : 'loading'}</div>
          <button onClick={() => void setEmailNotification(true).catch(() => undefined)}>on</button>
        </>
      );
    }
    authStore.setSession({ token: 'abc', principalType: 'User', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    render(
      <AuthProvider>
        <Switch />
      </AuthProvider>,
    );
    expect(await screen.findByText('mail: false')).toBeInTheDocument();

    refuse = true;
    await user.click(screen.getByRole('button', { name: 'on' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1));
    expect(screen.getByText('mail: false')).toBeInTheDocument();

    refuse = false;
    await user.click(screen.getByRole('button', { name: 'on' }));
    expect(await screen.findByText('mail: true')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PUT')[1]).toEqual({ method: 'PUT', path: '/api/User/EmailNotification', body: { enabled: true } });
  });
});
