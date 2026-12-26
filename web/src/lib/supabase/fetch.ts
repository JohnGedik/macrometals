const SUPABASE_REQUEST_TIMEOUT_MS = 3_000;
export const SUPABASE_CONTENT_READ_TIMEOUT_MS = 6_000;

export function createFetchWithTimeout(timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

    return fetch(input, { ...init, signal });
  };
}

export const fetchWithTimeout = createFetchWithTimeout(SUPABASE_REQUEST_TIMEOUT_MS);
