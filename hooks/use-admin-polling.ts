"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AdminGameState } from "@/lib/game-engine/serializer";
import {
  computePollDelayMs,
  DEFAULT_POLL_INTERVAL_MS,
} from "@/lib/polling/backoff";
import type { UpdateLiveSettingsInput } from "@/lib/validation/schemas";

export type AdminActionBody =
  | { action: "start_game" }
  | { action: "begin_turn" }
  | { action: "replay_pronunciation" }
  | { action: "start_turn_timer" }
  | { action: "reveal_hint"; hintNumber: 1 | 2 }
  | { action: "judge_turn"; result: "correct" | "incorrect" | "timeout" }
  | { action: "open_steal_window" }
  | { action: "select_steal_volunteer"; volunteerPlayerId: string }
  | { action: "skip_steal" }
  | { action: "judge_steal"; result: "correct" | "incorrect" | "timeout" }
  | { action: "assign_steal_drink"; targetPlayerId: string | null }
  | { action: "reveal_word" }
  | { action: "skip_word" }
  | { action: "undo_last_action" }
  | { action: "pause_game" }
  | { action: "resume_game" }
  | { action: "advance_after_turn" }
  | { action: "advance_to_next_round" }
  | { action: "resolve_tie_breaker"; decision: "shared_winner" | "sudden_death" }
  | { action: "toggle_player_active"; gamePlayerId: string; isActive: boolean }
  | { action: "rename_player"; gamePlayerId: string; displayName: string }
  | {
      action: "adjust_player_score";
      gamePlayerId: string;
      pointsDelta: number;
      reason: string;
    }
  | { action: "update_live_settings"; patch: UpdateLiveSettingsInput }
  | { action: "update_rounds"; rounds: number }
  | { action: "append_words_from_pack"; wordPackId: string }
  | { action: "end_game_early"; finalStatus?: "completed" | "abandoned" };

export type AdminConnectionStatus = "connected" | "reconnecting" | "unauthorized";

type AdminStatePollResponse =
  | { unchanged: true; stateVersion: number; serverNow: string }
  | { unchanged: false; state: AdminGameState; serverNow: string };

interface UseAdminPollingOptions {
  roomCode: string;
  initialState: AdminGameState;
  initialServerNow: string;
  intervalMs?: number;
}

export function useAdminPolling({
  roomCode,
  initialState,
  initialServerNow,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
}: UseAdminPollingOptions) {
  const [state, setState] = useState<AdminGameState>(initialState);
  const [connectionStatus, setConnectionStatus] =
    useState<AdminConnectionStatus>("connected");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    AdminActionBody["action"] | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(() => {
    const parsed = Date.parse(initialServerNow);
    return Number.isFinite(parsed) ? parsed - Date.now() : 0;
  });

  const stateVersionRef = useRef<number>(initialState.stateVersion);
  const consecutiveFailuresRef = useRef<number>(0);
  const submittingRef = useRef<boolean>(false);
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
    async (scheduleNext: (delayMs: number) => void, forceFull = false) => {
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
        const query = forceFull
          ? ""
          : `?state_version=${encodeURIComponent(String(stateVersionRef.current))}`;

        const response = await fetch(
          `/api/admin/${encodeURIComponent(roomCode)}/state${query}`,
          { cache: "no-store", signal: controller.signal },
        );

        if (response.status === 401) {
          stoppedRef.current = true;
          setSessionExpired(true);
          setConnectionStatus("unauthorized");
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

        const payload = (await response.json()) as AdminStatePollResponse;
        const serverEpoch = Date.parse(payload.serverNow);
        if (Number.isFinite(serverEpoch)) {
          setClockOffsetMs(serverEpoch - Date.now());
        }
        consecutiveFailuresRef.current = 0;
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

  const refreshNow = useCallback(
    (forceFull = false) => {
      clearScheduledPoll();
      if (stoppedRef.current) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }

      consecutiveFailuresRef.current = 0;

      const scheduleNext = (delayMs: number) => {
        if (stoppedRef.current) return;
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

      void executePoll(scheduleNext, forceFull);
    },
    [clearScheduledPoll, executePoll],
  );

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
        refreshNow(false);
      }
    };

    const handleOnline = () => {
      if (stoppedRef.current) return;
      refreshNow(false);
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
  }, [clearScheduledPoll, executePoll, intervalMs, refreshNow]);

  const submitAction = useCallback(
    async (
      body: AdminActionBody,
    ): Promise<{ ok: boolean; state?: AdminGameState; addedCount?: number }> => {
      if (submittingRef.current) {
        return { ok: false };
      }

      submittingRef.current = true;
      setIsSubmitting(true);
      setPendingAction(body.action);
      setErrorMessage(null);

      try {
        const response = await fetch(
          `/api/admin/${encodeURIComponent(roomCode)}/actions`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...body,
              expectedStateVersion: stateVersionRef.current,
            }),
          },
        );

        if (response.status === 401) {
          stoppedRef.current = true;
          setSessionExpired(true);
          setConnectionStatus("unauthorized");
          setErrorMessage("Admin session expired. Enter HOST_PIN to recover.");
          return { ok: false };
        }

        const data = (await response.json()) as {
          state?: AdminGameState;
          addedCount?: number;
          serverNow?: string;
          error?: string;
          code?: string;
        };

        if (!response.ok || !data.state) {
          if (
            response.status === 409 ||
            data.code === "STATE_VERSION_CONFLICT"
          ) {
            setErrorMessage(
              data.code === "STATE_VERSION_CONFLICT"
                ? "State changed elsewhere — synced to the latest game state."
                : (data.error ?? "State updated — synced to latest phase."),
            );
            refreshNow(true);
          } else {
            setErrorMessage(data.error ?? "Action could not be completed.");
          }
          return { ok: false };
        }

        consecutiveFailuresRef.current = 0;
        setConnectionStatus("connected");
        stateVersionRef.current = data.state.stateVersion;
        setState(data.state);
        if (data.serverNow) {
          const parsed = Date.parse(data.serverNow);
          if (Number.isFinite(parsed)) {
            setClockOffsetMs(parsed - Date.now());
          }
        }
        return { ok: true, state: data.state, addedCount: data.addedCount };
      } catch {
        setConnectionStatus("reconnecting");
        setErrorMessage("Network error while sending action. Please retry.");
        return { ok: false };
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
        setPendingAction(null);
      }
    },
    [refreshNow, roomCode],
  );

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    state,
    connectionStatus,
    sessionExpired,
    isSubmitting,
    pendingAction,
    errorMessage,
    clockOffsetMs,
    clearError,
    submitAction,
    refreshNow,
  };
}
