export const DEFAULT_POLL_INTERVAL_MS = 1000;
export const MAX_POLL_BACKOFF_MS = 10000;

/**
 * Computes polling delay with exponential backoff on consecutive failures:
 * 0 failures -> base (1000ms)
 * 1 failure  -> 2000ms
 * 2 failures -> 4000ms
 * 3 failures -> 8000ms
 * 4+         -> 10000ms cap
 */
export function computePollDelayMs(
  consecutiveFailures: number,
  baseIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  maxBackoffMs = MAX_POLL_BACKOFF_MS,
): number {
  if (consecutiveFailures <= 0) {
    return baseIntervalMs;
  }

  return Math.min(
    maxBackoffMs,
    baseIntervalMs * Math.pow(2, consecutiveFailures),
  );
}
