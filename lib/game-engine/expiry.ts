import "server-only";

import { eq, sql } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  drinkEvents,
  gameEvents,
  gamePlayers,
  games,
  gameWords,
  stealAttempts,
  turns,
} from "@/lib/db/schema";
import { needsTimerExpiryResolution } from "@/lib/timer";
import {
  formatDrinkAmount,
  getFailedStealDrinks,
  getTurnMissDrinks,
  normalizeTipsyMode,
  toDbDrinkDecimal,
} from "@/lib/tipsy";

/**
 * Checks and authoritatively resolves an expired timer on the server inside
 * a row-locked transaction so disconnected clients or concurrent TV/Admin polls
 * converge cleanly without duplicate transitions or word leaks.
 *
 * `steal_window` is untimed and never expires automatically.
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

    const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);

    if (game.phase === "turn_active" && game.currentTurnId) {
      const [turn] = await tx
        .select()
        .from(turns)
        .where(eq(turns.id, game.currentTurnId))
        .limit(1);

      if (!turn || turn.turnStatus !== "active") {
        return false;
      }

      const [word] = await tx
        .select({ difficulty: gameWords.difficulty })
        .from(gameWords)
        .where(eq(gameWords.id, turn.gameWordId))
        .limit(1);

      // Strictly preserve isWordRevealed = false on timeout and hold in turn_judged.
      await tx
        .update(turns)
        .set({
          turnStatus: "completed",
          answerResult: "timeout",
          endedAt: now,
          pointsAwarded: 0,
        })
        .where(eq(turns.id, turn.id));

      const missDrinks = word
        ? getTurnMissDrinks(word.difficulty, tipsyMode)
        : 0;

      if (missDrinks > 0) {
        const dbAmount = toDbDrinkDecimal(missDrinks);
        await tx
          .update(gamePlayers)
          .set({
            drinksAssigned: sql`${gamePlayers.drinksAssigned} + ${dbAmount}::numeric(6,1)`,
          })
          .where(eq(gamePlayers.id, turn.playerId));

        await tx.insert(drinkEvents).values({
          gameId,
          playerId: turn.playerId,
          turnId: turn.id,
          eventType: "turn_miss",
          drinks: dbAmount,
          reason: `Round ${turn.roundNumber} timeout (${word?.difficulty ?? "unknown"} — ${formatDrinkAmount(missDrinks, tipsyMode.mode)})`,
        });
      }

      await tx
        .update(games)
        .set({
          phase: "turn_judged",
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await tx.insert(gameEvents).values({
        gameId,
        eventType: "turn_timed_out",
        eventData: { turnId: turn.id, drinksAssigned: missDrinks },
      });

      return true;
    }

    if (game.phase === "steal_active" && game.currentTurnId) {
      const [steal] = await tx
        .select()
        .from(stealAttempts)
        .where(eq(stealAttempts.originalTurnId, game.currentTurnId))
        .limit(1);

      if (!steal) {
        return false;
      }

      await tx
        .update(stealAttempts)
        .set({
          status: "completed",
          result: "timeout",
          pointsAwarded: 0,
          timerStartedAt: null,
          timerEndsAt: null,
        })
        .where(eq(stealAttempts.id, steal.id));

      const failedStealDrinks = getFailedStealDrinks(tipsyMode);
      if (failedStealDrinks > 0 && steal.volunteerPlayerId) {
        const dbAmount = toDbDrinkDecimal(failedStealDrinks);
        await tx
          .update(gamePlayers)
          .set({
            drinksAssigned: sql`${gamePlayers.drinksAssigned} + ${dbAmount}::numeric(6,1)`,
          })
          .where(eq(gamePlayers.id, steal.volunteerPlayerId));

        await tx.insert(drinkEvents).values({
          gameId,
          playerId: steal.volunteerPlayerId,
          turnId: game.currentTurnId,
          stealAttemptId: steal.id,
          eventType: "steal_failed",
          drinks: dbAmount,
          reason: `Failed steal timeout (${formatDrinkAmount(failedStealDrinks, tipsyMode.mode)})`,
        });
      }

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
        eventData: {
          turnId: game.currentTurnId,
          stealId: steal.id,
          drinksAssigned: steal.volunteerPlayerId ? failedStealDrinks : 0,
        },
      });

      return true;
    }

    return false;
  });
}
