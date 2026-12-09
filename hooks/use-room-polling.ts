"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { PublicGameState } from "@/lib/game-engine/serializer";
import {
  computePollDelayMs,
  DEFAULT_POLL_INTERVAL_MS,
} from "@/lib/polling/backoff";

export type RoomConnectionStatus = "connected" | "reconnecting" | "not_found";

interface UseRoomPollingOptions {
  roomCode: string;
  initialState: PublicGameState;
  initialServerNow: string;
  intervalMs?: number;
}

type PollResponsePayload =
  | { unchanged: true; stateVersion: number; serverNow: string }
  | { unchanged: false; state: PublicGameState; serverNow: string };

export function useRoomPolling({
  roomCode,
  initialState,
  initialServerNow,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
}: UseRoomPollingOptions) {
  const [state, setState] = useState<PublicGameState>(initialState);
  const [connectionStatus, setConnectionStatus] =
    useState<RoomConnectionStatus>("connected");
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(() => {
    const parsed = Date.parse(initialServerNow);
    return Number.isFinite(parsed) ? parsed - Date.now() : 0;
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(initialServerNow);

  const stateVersionRef = useRef<number>(initialState.stateVersion);
  const consecutiveFailuresRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef<boolean>(false);

  const clearScheduledPoll = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const executePoll = useCallback(
    async (scheduleNext: (delayMs: number) => void) => {
      if (stoppedRef.current) {
        return;
      }
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const query = new URLSearchParams({
          state_version: String(stateVersionRef.current),
        });
        const response = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/state?${query.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );

        if (response.status === 404) {
          stoppedRef.current = true;
          setConnectionStatus("not_found");
          return;
        }

        if (!response.ok) {
          consecutiveFailuresRef.current += 1;
          setConnectionStatus("reconnecting");
          scheduleNext(
            computePollDelayMs(consecutiveFailuresRef.current, intervalMs),
          );
          return;
        }

        const payload = (await response.json()) as PollResponsePayload;
        const serverEpoch = Date.parse(payload.serverNow);
        if (Number.isFinite(serverEpoch)) {
          setClockOffsetMs(serverEpoch - Date.now());
        }
        consecutiveFailuresRef.current = 0;
        setLastUpdatedAt(payload.serverNow);
        setConnectionStatus("connected");

        if (!payload.unchanged) {
          stateVersionRef.current = payload.state.stateVersion;
          setState(payload.state);
        } else {
          stateVersionRef.current = payload.stateVersion;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        consecutiveFailuresRef.current += 1;
        setConnectionStatus("reconnecting");
      }

      if (!stoppedRef.current) {
        scheduleNext(
          computePollDelayMs(consecutiveFailuresRef.current, intervalMs),
        );
      }
    },
    [intervalMs, roomCode],
  );

  const scheduleAndPoll = useCallback(() => {
    clearScheduledPoll();
    if (stoppedRef.current) {
      return;
    }
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }

    consecutiveFailuresRef.current = 0;

    const scheduleNext = (delayMs: number) => {
      if (stoppedRef.current) {
        return;
      }
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      timerRef.current = setTimeout(() => {
        void executePoll(scheduleNext);
      }, delayMs);
    };

    void executePoll(scheduleNext);
  }, [clearScheduledPoll, executePoll]);

  useEffect(() => {
    stoppedRef.current = false;

    const scheduleNext = (delayMs: number) => {
      if (stoppedRef.current) return;
      if (document.visibilityState === "hidden") return;
      timerRef.current = setTimeout(() => {
        void executePoll(scheduleNext);
      }, delayMs);
    };

    if (document.visibilityState !== "hidden") {
      scheduleNext(intervalMs);
    }

    const handleVisibilityOrFocus = () => {
      if (stoppedRef.current) return;
      if (document.visibilityState === "hidden") {
        clearScheduledPoll();
      } else {
        scheduleAndPoll();
      }
    };

    const handleOnline = () => {
      if (stoppedRef.current) return;
      scheduleAndPoll();
    };

    const handleOffline = () => {
      if (stoppedRef.current) return;
      clearScheduledPoll();
      setConnectionStatus("reconnecting");
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      stoppedRef.current = true;
      clearScheduledPoll();
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [clearScheduledPoll, executePoll, intervalMs, scheduleAndPoll]);

  return {
    state,
    connectionStatus,
    clockOffsetMs,
    lastUpdatedAt,
    pollNow: scheduleAndPoll,
  };
}
