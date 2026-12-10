import type { NextRequest } from "next/server";
import { z } from "zod";

import {
  adjustPlayerScore,
  advanceAfterTurn,
  advanceToNextRound,
  appendWordsFromPackToGame,
  assignStealDrink,
  beginTurn,
  endGameEarly,
  judgeSteal,
  judgeTurn,
  openStealWindow,
  pauseGame,
  renamePlayer,
  replayPronunciation,
  resolveExpiredTimerIfNeeded,
  resolveTieBreaker,
  resumeGame,
  revealHint,
  revealWord,
  selectStealVolunteer,
  skipSteal,
  skipWord,
  startGame,
  startTurnTimer,
  togglePlayerActive,
  undoLastAction,
  updateGameRounds,
  updateLiveGameSettings,
  type AdminGameState,
} from "@/lib/game-engine";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { verifyAdminRoomAccess } from "@/lib/security/cookies";
import { needsTimerExpiryResolution } from "@/lib/timer";
import {
  assignStealDrinkSchema,
  expectedStateVersionSchema,
  judgeStealSchema,
  judgeTurnSchema,
  manualScoreAdjustmentSchema,
  renamePlayerSchema,
  revealHintSchema,
  selectStealVolunteerSchema,
  tieBreakerDecisionSchema,
  togglePlayerActiveSchema,
  updateLiveSettingsSchema,
  updateRoundsSchema,
} from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start_game"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("begin_turn"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("replay_pronunciation"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("start_turn_timer"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z
    .object({
      action: z.literal("reveal_hint"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(revealHintSchema),
  z
    .object({
      action: z.literal("judge_turn"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(judgeTurnSchema),
  z.object({
    action: z.literal("open_steal_window"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z
    .object({
      action: z.literal("select_steal_volunteer"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(selectStealVolunteerSchema),
  z.object({
    action: z.literal("skip_steal"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z
    .object({
      action: z.literal("judge_steal"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(judgeStealSchema),
  z
    .object({
      action: z.literal("assign_steal_drink"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(assignStealDrinkSchema),
  z.object({
    action: z.literal("reveal_word"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("skip_word"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("undo_last_action"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("pause_game"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("resume_game"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("advance_after_turn"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z.object({
    action: z.literal("advance_to_next_round"),
    expectedStateVersion: expectedStateVersionSchema,
  }),
  z
    .object({
      action: z.literal("resolve_tie_breaker"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(tieBreakerDecisionSchema),
  z
    .object({
      action: z.literal("toggle_player_active"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(togglePlayerActiveSchema),
  z
    .object({
      action: z.literal("rename_player"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(renamePlayerSchema),
  z
    .object({
      action: z.literal("adjust_player_score"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(manualScoreAdjustmentSchema),
  z.object({
    action: z.literal("update_live_settings"),
    expectedStateVersion: expectedStateVersionSchema,
    patch: updateLiveSettingsSchema,
  }),
  z
    .object({
      action: z.literal("update_rounds"),
      expectedStateVersion: expectedStateVersionSchema,
    })
    .merge(updateRoundsSchema),
  z.object({
    action: z.literal("append_words_from_pack"),
    expectedStateVersion: expectedStateVersionSchema,
    wordPackId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("end_game_early"),
    expectedStateVersion: expectedStateVersionSchema,
    finalStatus: z.enum(["completed", "abandoned"]).optional().default("completed"),
  }),
]);

export type AdminActionPayload = z.infer<typeof adminActionSchema>;

async function dispatchAdminAction(
  gameId: string,
  payload: AdminActionPayload,
  now: Date,
): Promise<{ state: AdminGameState; addedCount?: number }> {
  switch (payload.action) {
    case "start_game":
      return { state: await startGame(gameId, payload.expectedStateVersion) };
    case "begin_turn":
      return { state: await beginTurn(gameId, payload.expectedStateVersion) };
    case "replay_pronunciation":
      return {
        state: await replayPronunciation(gameId, payload.expectedStateVersion),
      };
    case "start_turn_timer":
      return {
        state: await startTurnTimer(gameId, payload.expectedStateVersion, now),
      };
    case "reveal_hint":
      return {
        state: await revealHint(
          gameId,
          payload.expectedStateVersion,
          payload.hintNumber,
        ),
      };
    case "judge_turn":
      return {
        state: await judgeTurn(
          gameId,
          payload.expectedStateVersion,
          payload.result,
          now,
        ),
      };
    case "open_steal_window":
      return {
        state: await openStealWindow(gameId, payload.expectedStateVersion, now),
      };
    case "select_steal_volunteer":
      return {
        state: await selectStealVolunteer(
          gameId,
          payload.expectedStateVersion,
          payload.volunteerPlayerId,
          now,
        ),
      };
    case "skip_steal":
      return { state: await skipSteal(gameId, payload.expectedStateVersion) };
    case "judge_steal":
      return {
        state: await judgeSteal(
          gameId,
          payload.expectedStateVersion,
          payload.result,
          now,
        ),
      };
    case "assign_steal_drink":
      return {
        state: await assignStealDrink(
          gameId,
          payload.expectedStateVersion,
          payload.targetPlayerId,
          now,
        ),
      };
    case "reveal_word":
      return { state: await revealWord(gameId, payload.expectedStateVersion) };
    case "skip_word":
      return { state: await skipWord(gameId, payload.expectedStateVersion) };
    case "undo_last_action":
      return {
        state: await undoLastAction(gameId, payload.expectedStateVersion, now),
      };
    case "pause_game":
      return {
        state: await pauseGame(gameId, payload.expectedStateVersion, now),
      };
    case "resume_game":
      return {
        state: await resumeGame(gameId, payload.expectedStateVersion, now),
      };
    case "advance_after_turn":
      return {
        state: await advanceAfterTurn(gameId, payload.expectedStateVersion),
      };
    case "advance_to_next_round":
      return {
        state: await advanceToNextRound(
          gameId,
          payload.expectedStateVersion,
          now,
        ),
      };
    case "resolve_tie_breaker":
      return {
        state: await resolveTieBreaker(
          gameId,
          payload.expectedStateVersion,
          payload.decision,
          now,
        ),
      };
    case "toggle_player_active":
      return {
        state: await togglePlayerActive(
          gameId,
          payload.expectedStateVersion,
          payload.gamePlayerId,
          payload.isActive,
        ),
      };
    case "rename_player":
      return {
        state: await renamePlayer(
          gameId,
          payload.expectedStateVersion,
          payload.gamePlayerId,
          payload.displayName,
        ),
      };
    case "adjust_player_score":
      return {
        state: await adjustPlayerScore(
          gameId,
          payload.expectedStateVersion,
          payload.gamePlayerId,
          payload.pointsDelta,
          payload.reason,
        ),
      };
    case "update_live_settings":
      return {
        state: await updateLiveGameSettings(
          gameId,
          payload.expectedStateVersion,
          payload.patch,
        ),
      };
    case "update_rounds":
      return {
        state: await updateGameRounds(
          gameId,
          payload.expectedStateVersion,
          payload.rounds,
        ),
      };
    case "append_words_from_pack": {
      const result = await appendWordsFromPackToGame(
        gameId,
        payload.expectedStateVersion,
        payload.wordPackId,
      );
      return { state: result.state, addedCount: result.addedCount };
    }
    case "end_game_early":
      return {
        state: await endGameEarly(
          gameId,
          payload.expectedStateVersion,
          payload.finalStatus,
          now,
        ),
      };
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const access = await verifyAdminRoomAccess(code, request);

  if (!access.authorized) {
    if (access.gameNotFound) {
      return jsonNoStore({ error: "Game room not found." }, 404);
    }
    return jsonNoStore(
      { error: "Admin session required.", code: "INVALID_ADMIN_SESSION" },
      401,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = adminActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Invalid admin action payload." },
      400,
    );
  }

  const now = new Date();
  try {
    if (
      needsTimerExpiryResolution({
        status: access.game.status,
        phase: access.game.phase,
        timerEndsAt: access.game.timerEndsAt,
        now,
      })
    ) {
      await resolveExpiredTimerIfNeeded(access.gameId, now);
    }

    const result = await dispatchAdminAction(access.gameId, parsed.data, now);
    return jsonNoStore({
      state: result.state,
      addedCount: result.addedCount,
      serverNow: now.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "Unable to execute admin action.");
  }
}
