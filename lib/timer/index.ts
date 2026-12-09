export interface TimerWindow {
  timerStartedAt: Date;
  timerEndsAt: Date;
}

/**
 * Creates a server-authoritative timer window from duration in seconds.
 */
export function createTimerWindow(
  durationSeconds: number,
  now: Date = new Date(),
): TimerWindow {
  const safeDuration = Math.max(0, Math.floor(durationSeconds));
  return {
    timerStartedAt: new Date(now.getTime()),
    timerEndsAt: new Date(now.getTime() + safeDuration * 1000),
  };
}

/**
 * Computes remaining whole seconds (ceil) from server timestamps or paused snapshot.
 */
export function getRemainingTimeSeconds(params: {
  timerEndsAt: Date | null;
  remainingTimeSeconds: number | null;
  isPaused: boolean;
  now?: Date;
}): number {
  const { timerEndsAt, remainingTimeSeconds, isPaused, now = new Date() } = params;

  if (isPaused) {
    return Math.max(0, remainingTimeSeconds ?? 0);
  }

  if (!timerEndsAt) {
    return Math.max(0, remainingTimeSeconds ?? 0);
  }

  const diffMs = timerEndsAt.getTime() - now.getTime();
  if (diffMs <= 0) {
    return 0;
  }

  return Math.ceil(diffMs / 1000);
}

/**
 * Returns true if an active (unpaused) timer window has reached or passed expiry.
 */
export function isTimerExpired(params: {
  timerEndsAt: Date | null;
  isPaused: boolean;
  now?: Date;
}): boolean {
  const { timerEndsAt, isPaused, now = new Date() } = params;
  if (isPaused || !timerEndsAt) {
    return false;
  }

  return now.getTime() >= timerEndsAt.getTime();
}

/**
 * Captures remaining seconds when pausing an active timer.
 */
export function computePausedRemainingSeconds(
  timerEndsAt: Date | null,
  now: Date = new Date(),
): number | null {
  if (!timerEndsAt) {
    return null;
  }

  const diffMs = timerEndsAt.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / 1000));
}

/**
 * Reconstructs a fresh timer window when resuming from paused remaining seconds.
 */
export function resumeTimerWindow(
  remainingSeconds: number,
  now: Date = new Date(),
): TimerWindow {
  return createTimerWindow(remainingSeconds, now);
}

const TIMED_PHASES = new Set(["turn_active", "steal_window", "steal_active"]);

/**
 * Returns true when an active timed phase has reached or passed its
 * server-authoritative `timerEndsAt` deadline. Never expires paused games.
 */
export function needsTimerExpiryResolution(params: {
  status: string;
  phase: string;
  timerEndsAt: Date | null;
  now?: Date;
}): boolean {
  const { status, phase, timerEndsAt, now = new Date() } = params;
  if (status !== "active" || !timerEndsAt || !TIMED_PHASES.has(phase)) {
    return false;
  }

  return now.getTime() >= timerEndsAt.getTime();
}
