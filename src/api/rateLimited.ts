import { ApiError } from '@/api/client';
import { tr } from '@/lib/language';

/** Waits `ms`, but wakes immediately (rejecting) if `signal` aborts. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

export const MAX_RATE_LIMIT_RETRIES = 4;

/** Shared by the requests of one bulk operation that run side by side: when one of them is rate limited, all of them wait. */
export interface RateGate {
  /** Epoch ms before which no request of the operation starts. */
  until: number;
}

export type Failed = { ok: false; message: string; status: number; stop: boolean };
export type Attempt<T> = { ok: true; value: T } | Failed;

/**
 * Runs one request for a bulk operation (an import, a sync) that makes many of them in a row: waits the server's Retry-After
 * (default 5 s, at most 60 s) on 429 and retries it, at most 4 times, and never throws - the outcome is returned.
 * `stop`: the whole operation must end (401/403, or the user pressed Stop).
 */
export async function attempt<T>(call: () => Promise<T>, signal?: AbortSignal, gate?: RateGate): Promise<Attempt<T>> {
  for (let tries = 0; ; tries += 1) {
    try {
      if (gate && gate.until > Date.now()) await sleep(gate.until - Date.now(), signal);
      return { ok: true, value: await call() };
    } catch (error) {
      if (signal?.aborted) return { ok: false, message: tr('The operation was stopped.'), status: 0, stop: true };
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 429 && tries < MAX_RATE_LIMIT_RETRIES) {
        try {
          const waitMs = Math.min((error as ApiError).retryAfterSeconds ?? 5, 60) * 1000;
          if (gate) gate.until = Math.max(gate.until, Date.now() + waitMs);
          await sleep(waitMs, signal);
        } catch {
          return { ok: false, message: tr('The operation was stopped.'), status: 0, stop: true };
        }
        continue;
      }
      return { ok: false, message: error instanceof Error ? error.message : tr('Request failed.'), status, stop: status === 401 || status === 403 };
    }
  }
}
