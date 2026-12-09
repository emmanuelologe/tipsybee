import "server-only";

import { and, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  gameEvents,
  gamePlayers,
  games,
  stealAttempts,
  turns,
} from "@/lib/db/schema";
import { createTimerWindow, needsTimerExpiryResolution } from "@/lib/timer";

/**
 * Checks and authoritatively resolves an expired timer on the server inside
 * a row-locked transaction so disconnected clients or concurrent TV/Admin polls
 * converge cleanly without duplicate transitions or word leaks.
 */
export async function resolveExpiredTimerIfNeeded(
  gameId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(games)
      .where(eq(games.id, gameId))
      .for("update");

    if (
      !game ||
      !needsTimerExpiryResolution({
        status: game.status,
        phase: game.phase,
        timerEndsAt: game.timerEndsAt,
        now,
      })
    ) {
      return false;
    }

    if (game.phase === "turn_active" && game.currentTurnId) {
      const [turn] = await tx
        .select()
        .from(turns)
        .where(eq(turns.id, game.currentTurnId))
        .limit(1);

      if (!turn || turn.turnStatus !== "active") {
        return false;
      }

      // Strictly preserve isWordRevealed = false on timeout.
      await tx
        .update(turns)
        .set({
          turnStatus: "completed",
          answerResult: "timeout",
          endedAt: now,
          pointsAwarded: 0,
        })
        .where(eq(turns.id, turn.id));

      const activePlayers = await tx
        .select({ id: gamePlayers.id })
        .from(gamePlayers)
        .where(
          and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.isActive, true)),
        );

      const hasStealers = activePlayers.some((p) => p.id !== turn.playerId);

      if (hasStealers) {
        const window = createTimerWindow(game.settings.steal_window, now);

        await tx.insert(stealAttempts).values({
          gameId,
          originalTurnId: turn.id,
          status: "window_open",
          timerStartedAt: window.timerStartedAt,
          timerEndsAt: window.timerEndsAt,
          pointsAwarded: 0,
        });

        await tx
          .update(games)
          .set({
            phase: "steal_window",
            timerStartedAt: window.timerStartedAt,
            timerEndsAt: window.timerEndsAt,
            remainingTimeSeconds: null,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));
      } else {
        await tx
          .update(games)
          .set({
            phase: "steal_judged",
            timerStartedAt: null,
            timerEndsAt: null,
            remainingTimeSeconds: null,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));
      }

      await tx.insert(gameEvents).values({
        gameId,
        eventType: "turn_timed_out",
        eventData: { turnId: turn.id, stealWindowOpened: hasStealers },
      });

      return true;
    }

    if (game.phase === "steal_window" && game.currentTurnId) {
      await tx
        .update(stealAttempts)
        .set({
          status: "no_volunteer",
          timerStartedAt: null,
          timerEndsAt: null,
        })
        .where(eq(stealAttempts.originalTurnId, game.currentTurnId));

      await tx
        .update(games)
        .set({
          phase: "steal_judged",
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await tx.insert(gameEvents).values({
        gameId,
        eventType: "steal_window_timed_out",
        eventData: { turnId: game.currentTurnId },
      });

      return true;
    }

    if (game.phase === "steal_active" && game.currentTurnId) {
      await tx
        .update(stealAttempts)
        .set({
          status: "completed",
          result: "timeout",
          pointsAwarded: 0,
          timerStartedAt: null,
          timerEndsAt: null,
        })
        .where(eq(stealAttempts.originalTurnId, game.currentTurnId));

      await tx
        .update(games)
        .set({
          phase: "steal_judged",
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await tx.insert(gameEvents).values({
        gameId,
        eventType: "steal_timed_out",
        eventData: { turnId: game.currentTurnId },
      });

      return true;
    }

    return false;
  });
}
