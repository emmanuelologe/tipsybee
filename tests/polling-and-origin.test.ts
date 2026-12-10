import { describe, expect, it } from "vitest";

import { computePollDelayMs } from "@/lib/polling/backoff";
import { resolveAppBaseUrl } from "@/lib/security/origin";
import { needsTimerExpiryResolution } from "@/lib/timer";

describe("Phase 5 polling backoff, timer expiry guard, and pairing origin resolution", () => {
  it("computes exponential polling backoff capped cleanly at 10s", () => {
    expect(computePollDelayMs(0)).toBe(1000);
    expect(computePollDelayMs(1)).toBe(2000);
    expect(computePollDelayMs(2)).toBe(4000);
    expect(computePollDelayMs(3)).toBe(8000);
    expect(computePollDelayMs(4)).toBe(10000);
    expect(computePollDelayMs(8)).toBe(10000);
  });

  it("identifies expired active timers accurately without expiring paused games", () => {
    const now = new Date("2026-12-09T12:00:30.000Z");
    const past = new Date("2026-12-09T12:00:29.000Z");
    const future = new Date("2026-12-09T12:00:45.000Z");

    expect(
      needsTimerExpiryResolution({
        status: "active",
        phase: "turn_active",
        timerEndsAt: past,
        now,
      }),
    ).toBe(true);

    expect(
      needsTimerExpiryResolution({
        status: "active",
        phase: "steal_window",
        timerEndsAt: now,
        now,
      }),
    ).toBe(false);

    expect(
      needsTimerExpiryResolution({
        status: "active",
        phase: "steal_active",
        timerEndsAt: now,
        now,
      }),
    ).toBe(true);

    expect(
      needsTimerExpiryResolution({
        status: "paused",
        phase: "turn_active",
        timerEndsAt: past,
        now,
      }),
    ).toBe(false);

    expect(
      needsTimerExpiryResolution({
        status: "active",
        phase: "turn_active",
        timerEndsAt: future,
        now,
      }),
    ).toBe(false);

    expect(
      needsTimerExpiryResolution({
        status: "active",
        phase: "turn_ready",
        timerEndsAt: past,
        now,
      }),
    ).toBe(false);
  });

  it("resolves deployment-ready pairing base URLs without hardcoding localhost", () => {
    expect(
      resolveAppBaseUrl({
        originHeader: "https://tipsybee.vercel.app/",
        hostHeader: "localhost:3000",
        publicAppUrl: "http://localhost:3000",
      }),
    ).toBe("https://tipsybee.vercel.app");

    expect(
      resolveAppBaseUrl({
        originHeader: "null",
        forwardedHost: "tipsybee-git-feat.vercel.app",
        forwardedProto: "https, http",
        publicAppUrl: "http://localhost:3000",
      }),
    ).toBe("https://tipsybee-git-feat.vercel.app");

    expect(
      resolveAppBaseUrl({
        originHeader: "http://localhost:3000",
        hostHeader: "localhost:3000",
        publicAppUrl: "http://192.168.1.50:3000",
      }),
    ).toBe("http://192.168.1.50:3000");

    expect(
      resolveAppBaseUrl({
        vercelUrl: "tipsybee-preview-123.vercel.app",
        publicAppUrl: "http://localhost:3000",
      }),
    ).toBe("https://tipsybee-preview-123.vercel.app");

    expect(
      resolveAppBaseUrl({
        originHeader: "http://localhost:3000",
        publicAppUrl: "http://localhost:3000",
      }),
    ).toBe("http://localhost:3000");
  });
});
