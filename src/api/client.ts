// Typed schema below is generated, never hand-edited. Regenerate with:
//   npm run gen:api
// (reads http://localhost:5065/swagger/v1/swagger.json - point VITE_API_BASE_URL
// and this command at the same environment when regenerating against something
// other than local Docker).
import createClient, { type Middleware } from 'openapi-fetch';
import type { AuthPatchedPaths } from './authHeaderPatch';
import { getToken, isExpired, isReauthRequired, notifyUnauthorized } from '@/auth/authStore';
import { getHomeBaseUrl, reroute, routeBaseUrlFor } from './deviceRouting';
import { normalizeApiError, type NormalizedApiError } from './errors';
import { tr } from '@/lib/language';

const baseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;

if (!baseUrl) {
  // Fail loudly at startup rather than silently falling back to a hardcoded
  // production host, which is exactly the bug this rewrite is fixing.
  throw new Error(
    'VITE_API_BASE_URL is not set. Copy .env.example to .env and point it at the API you want to run against.',
  );
}

/**
 * One normalized error shape for every failure mode a call site can hit:
 * HTTP 4xx/5xx (status > 0, from onResponse below) and network-level failures
 * - offline, DNS, CORS, connection refused (status 0, from onError below,
 *   since fetch() throws before a Response ever exists for these).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string[]>;
  readonly retryAfterSeconds?: number;
  readonly correlationId?: string;
  readonly raw: unknown;

  constructor(normalized: NormalizedApiError) {
    super(normalized.message);
    this.name = 'ApiError';
    this.status = normalized.status;
    this.fieldErrors = normalized.fieldErrors;
    this.retryAfterSeconds = normalized.retryAfterSeconds;
    this.correlationId = normalized.correlationId;
    this.raw = normalized.raw;
  }
}

/**
 * Every one of the live operations requires this header - HMAC-SHA256 token,
 * human or DevicePrincipal, never a Bearer/cookie scheme. See the
 * modernization audit's cross-cutting section for why this isn't JWT.
 *
 * Status-specific handling:
 *   401 - session is torn down here so every call site gets the same
 *         behavior for free; RequireAuth (via authStore) does the redirect.
 *   403/404/409/429 - normalized into ApiError.status/.retryAfterSeconds and
 *         left for the call site / React Query's error boundary to render,
 *         since the right UI differs per page (403->NotAuthorizedState,
 *         404->NotAuthorizedState for Reader-restricted Devices per the
 *         API's own existence-hiding pattern, 409->actionable conflict
 *         message, 429->backoff countdown - see queryClient.ts's retry policy).
 */
/** True for a fetch that ended because its AbortSignal fired (the error is an AbortError, or the request's own signal is aborted). */
export function isAbort(error: unknown, request?: Request): boolean {
  if (request?.signal?.aborted) return true;
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

/** True when the request went to another server of the Company than the home one (see deviceRouting.ts). */
function isOtherServer(request: Request): boolean {
  try {
    return new URL(request.url).origin !== new URL(getHomeBaseUrl()).origin;
  } catch {
    return false;
  }
}

/**
 * Sends a request that belongs to a Device on another server of the Company to that server (same token, same path). Does nothing
 * unless a route is registered, so a Company with one server is untouched. Registered BEFORE the auth middleware, so the
 * token header is set on the re-addressed request.
 */
const routingMiddleware: Middleware = {
  async onRequest({ request }) {
    const target = routeBaseUrlFor(request.url);
    return target ? await reroute(request, target) : request;
  },
};

const authMiddleware: Middleware = {
  onRequest({ request }) {
    // The access has expired and the sign-in dialog is open: do not ask the API with a token it already refused (every page
    // request would just be another 401). Fail fast instead; the page keeps its state and its queries are refetched after the
    // person signs in again. The sign-in call itself must still go through.
    if (isReauthRequired() && !request.url.includes('/api/Authentication/')) {
      throw new ApiError({ status: 401, message: 'Your session has expired - sign in again to continue.', raw: null });
    }
    const token = getToken();
    if (token) request.headers.set('HMAC_Key', token);
    return request;
  },
  async onResponse({ response, request }) {
    if (response.ok) return response;

    // Clone before consuming the body - openapi-fetch also needs to read it.
    const normalized = await normalizeApiError(response.clone());

    if (response.status === 401) {
      // Another server that refuses the token does not mean the sign-in expired: that server may simply not have this user (or
      // the same password hash). Only a genuinely expired access opens the sign-in dialog.
      if (!isOtherServer(request) || isExpired()) notifyUnauthorized();
      else {
        throw new ApiError({
          status: 401,
          message: tr('The server of this Device did not accept your sign-in. The same user, with the same password, must exist on that server.'),
          raw: normalized.raw,
        });
      }
    }

    throw new ApiError(normalized);
  },
  onError({ error, request }) {
    // A request the caller cancelled on purpose (its AbortSignal fired: a page or Device switch, a superseded query, an unmount)
    // is NOT a connection failure. Keep it as the abort it is, so nothing downstream - the global "Connection lost" toast
    // above all - mistakes it for an unreachable API (paging quickly through Live Monitoring used to raise that toast over
    // and over, because every page change aborts the requests still in flight).
    if (isAbort(error, request)) return error instanceof Error ? error : new DOMException('The request was aborted.', 'AbortError');
    // fetch() itself threw - offline, DNS failure, connection refused, CORS.
    // No Response object exists yet, so this never went through onResponse.
    if (error instanceof ApiError) return error;
    const message = error instanceof Error ? error.message : tr('Network error - check your connection.');
    return new ApiError({ status: 0, message, raw: error });
  },
};

export const apiClient = createClient<AuthPatchedPaths>({ baseUrl });
apiClient.use(routingMiddleware);
apiClient.use(authMiddleware);

/**
 * openapi-fetch resolves even on non-2xx by default; the middleware above
 * throws before that happens, so reaching this function at all means the
 * response was 2xx. This thin wrapper exists so call sites don't need the
 * `{data,error}` dance and get a real thrown ApiError for React Query's
 * onError/error boundaries to catch instead.
 *
 * A 204 (No Content) response - used by many of this API's mutations, e.g.
 * Company_AssignRole, Company_RevokeReaderDeviceGrant,
 * AggregationPolicies_DeactivatePolicy, Devices_SetPrincipalEnabled - is a
 * *successful* empty body: openapi-fetch itself returns `data: undefined`
 * for any 204/HEAD/Content-Length:0 response regardless of what the server
 * actually sent, per its own "handle empty content" branch. That is not a
 * failure and must not be treated like one - confirmed by reproducing a real
 * "Empty response from API" false failure end-to-end (real Chromium,
 * mocked-but-realistic 204 responses) against every 204-returning mutation
 * this dashboard calls, before this fix. Only a non-204 response with no
 * data left still throws, since that combination is never legitimate.
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response?: Response }): T {
  if (result.data === undefined && result.response?.status !== 204) {
    throw new ApiError({ status: 0, message: tr('Empty response from API'), raw: result.error });
  }
  return result.data as T;
}
