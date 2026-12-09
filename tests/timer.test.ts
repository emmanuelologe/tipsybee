import { describe, expect, it } from "vitest";

import {
  computePausedRemainingSeconds,
  createTimerWindow,
  getRemainingTimeSeconds,
  isTimerExpired,
  resumeTimerWindow,
} from "@/lib/timer";

describe("server-authoritative timer helpers", () => {
  it("computes remaining seconds and expiry from server timestamps", () => {
    const start = new Date("2026-12-08T12:00:00.000Z");
    const window = createTimerWindow(45, start);

    expect(window.timerStartedAt.toISOString()).toBe(
      "2026-12-08T12:00:00.000Z",
    );
    expect(window.timerEndsAt.toISOString()).toBe("2026-12-08T12:00:45.000Z");

    expect(
      getRemainingTimeSeconds({
        timerEndsAt: window.timerEndsAt,
        remainingTimeSeconds: null,
        isPaused: false,
        now: new Date("2026-12-08T12:00:10.200Z"),
      }),
    ).toBe(35);

    expect(
      isTimerExpired({
        timerEndsAt: window.timerEndsAt,
        isPaused: false,
        now: new Date("2026-12-08T12:00:44.999Z"),
      }),
    ).toBe(false);

    expect(
      isTimerExpired({
        timerEndsAt: window.timerEndsAt,
        isPaused: false,
        now: new Date("2026-12-08T12:00:45.000Z"),
      }),
    ).toBe(true);
  });

  it("preserves remaining seconds cleanly across pause and resume", () => {
    const start = new Date("2026-12-08T12:00:00.000Z");
    const window = createTimerWindow(20, start);
    const pauseAt = new Date("2026-12-08T12:00:07.500Z");

    const remaining = computePausedRemainingSeconds(window.timerEndsAt, pauseAt);
    expect(remaining).toBe(13);

    expect(
      getRemainingTimeSeconds({
        timerEndsAt: window.timerEndsAt,
        remainingTimeSeconds: remaining,
        isPaused: true,
        now: new Date("2026-12-08T12:05:00.000Z"),
      }),
    ).toBe(13);

    expect(
      isTimerExpired({
        timerEndsAt: window.timerEndsAt,
        isPaused: true,
        now: new Date("2026-12-08T12:05:00.000Z"),
      }),
    ).toBe(false);

    const resumedAt = new Date("2026-12-08T12:05:00.000Z");
    const resumed = resumeTimerWindow(remaining!, resumedAt);
    expect(resumed.timerStartedAt.toISOString()).toBe(
      "2026-12-08T12:05:00.000Z",
    );
    expect(resumed.timerEndsAt.toISOString()).toBe(
      "2026-12-08T12:05:13.000Z",
    );
  });
});
