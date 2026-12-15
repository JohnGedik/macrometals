type RetryOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, error: unknown) => void;
};

function isTransientFailure(error: unknown): boolean {
  const pending = [error];
  const seen = new Set<object>();
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const candidate = current as { cause?: unknown; code?: unknown; message?: unknown; name?: unknown; status?: unknown };
    const status = typeof candidate.status === "number" ? candidate.status : null;
    if (status === 408 || status === 425 || status === 429 || (status !== null && status >= 500)) return true;
    if (typeof candidate.code === "string" &&
        (/^(08|40|53|57)/.test(candidate.code) || /^PGRST00[0-3]$/.test(candidate.code))) return true;
    if (candidate.name === "AbortError" || candidate.name === "TimeoutError") return true;
    if (typeof candidate.message === "string" &&
        /fetch failed|network|timed? ?out|econnreset|econnrefused|eai_again|socket hang up|connection reset|temporarily unavailable/i.test(candidate.message)) return true;
    if (candidate.cause) pending.push(candidate.cause);
  }
  return false;
}

export async function retryIdempotentOperation<T>(
  operation: () => Promise<T>,
  { maxAttempts = 3, baseDelayMs = 200, onRetry }: RetryOptions = {},
): Promise<T> {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError("maxAttempts must be a positive integer");
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts || !isTransientFailure(error)) throw error;
      onRetry?.(attempt, error);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}
