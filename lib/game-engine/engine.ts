import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb, type DbTransaction } from "@/lib/db";
import {
  drinkEvents,
  gameEvents,
  gamePlayers,
  games,
  gameWords,
  players,
  scoreEvents,
  stealAttempts,
  turns,
  wordPacks,
  words,
  type Difficulty,
  type Game,
  type GamePlayer,
  type GameSettings,
  type GameWord,
} from "@/lib/db/schema";
import { validateWordPoolSize } from "@/lib/imports/parser";
import {
  calculateScheduledTurnPoints,
  calculateStealPoints,
  rankPlayers,
} from "@/lib/scoring";
import { generateRoomCode } from "@/lib/security";
import { createAdminPairingSession } from "@/lib/security/admin-sessions";
import {
  computePausedRemainingSeconds,
  createTimerWindow,
  resumeTimerWindow,
} from "@/lib/timer";
import {
  formatDrinkAmount,
  getFailedStealDrinks,
  getSuccessfulStealAssignDrinks,
  getTurnMissDrinks,
  normalizeTipsyMode,
  parseDbDrinkDecimal,
  toDbDrinkDecimal,
} from "@/lib/tipsy";
import {
  assignStealDrinkSchema,
  createGameSchema,
  gameSettingsInputSchema,
  manualScoreAdjustmentSchema,
  renamePlayerSchema,
  updateLiveSettingsSchema,
  updateRoundsSchema,
  type CreateGameInput,
  type UpdateLiveSettingsInput,
} from "@/lib/validation/schemas";
import {
  getTargetDifficultyForRound,
  resolveAvailableDifficulty,
} from "./difficulty";
import { GameEngineError } from "./errors";
import { loadGameSnapshot } from "./queries";
import {
  computeRemainingTurnsNeededForRounds,
  computeRoundAdjustmentBounds,
} from "./rounds";
import { serializeAdminGameState, type AdminGameState } from "./serializer";

async function lockGameAndCheckVersion(
  tx: DbTransaction,
  gameId: string,
  expectedStateVersion: number,
  options: { allowPaused?: boolean } = {},
): Promise<Game> {
  const [game] = await tx
    .select()
    .from(games)
    .where(eq(games.id, gameId))
    .for("update");

  if (!game) {
    throw new GameEngineError("GAME_NOT_FOUND", "Game not found.", 404);
  }

  if (game.stateVersion !== expectedStateVersion) {
    throw new GameEngineError(
      "STATE_VERSION_CONFLICT",
      `Stale state_version ${expectedStateVersion}; current is ${game.stateVersion}.`,
      409,
    );
  }

  if (!options.allowPaused && game.status === "paused") {
    throw new GameEngineError(
      "GAME_PAUSED",
      "Game is currently paused. Resume the game first.",
      409,
    );
  }

  return game;
}

async function logGameEvent(
  tx: DbTransaction,
  gameId: string,
  eventType: string,
  eventData: Record<string, unknown> = {},
): Promise<void> {
  await tx.insert(gameEvents).values({
    gameId,
    eventType,
    eventData,
  });
}

async function reverseDrinkEventsForScope(
  tx: DbTransaction,
  gameId: string,
  scope: { turnId?: string; stealAttemptId?: string },
  reason: string,
): Promise<void> {
  const existing = scope.stealAttemptId
    ? await tx
        .select()
        .from(drinkEvents)
        .where(eq(drinkEvents.stealAttemptId, scope.stealAttemptId))
    : scope.turnId
      ? await tx
          .select()
          .from(drinkEvents)
          .where(eq(drinkEvents.turnId, scope.turnId))
      : [];

  if (existing.length === 0) {
    return;
  }

  const netByPlayer = new Map<string, number>();
  for (const row of existing) {
    const val = parseDbDrinkDecimal(row.drinks);
    netByPlayer.set(row.playerId, (netByPlayer.get(row.playerId) ?? 0) + val);
  }

  for (const [playerId, net] of netByPlayer.entries()) {
    const roundedNet = Math.round(net * 2) / 2;
    if (roundedNet <= 0) {
      continue;
    }

    const absDb = toDbDrinkDecimal(roundedNet);
    const negDb = toDbDrinkDecimal(-roundedNet);

    await tx
      .update(gamePlayers)
      .set({
        drinksAssigned: sql`GREATEST(0, ${gamePlayers.drinksAssigned} - ${absDb}::numeric(6,1))`,
      })
      .where(eq(gamePlayers.id, playerId));

    await tx.insert(drinkEvents).values({
      gameId,
      playerId,
      turnId: scope.turnId ?? existing[0]?.turnId ?? null,
      stealAttemptId: scope.stealAttemptId ?? null,
      eventType: "undo_reversal",
      drinks: negDb,
      reason,
    });
  }
}

async function pickAvailableGameWord(
  tx: DbTransaction,
  gameId: string,
  preferredDifficulty: Difficulty,
): Promise<GameWord> {
  const available = await tx
    .select()
    .from(gameWords)
    .where(
      and(eq(gameWords.gameId, gameId), eq(gameWords.status, "available")),
    );

  if (available.length === 0) {
    throw new GameEngineError(
      "WORD_POOL_EXHAUSTED",
      "No available words remain in this game's word pool.",
      409,
    );
  }

  const counts: Record<Difficulty, number> = {
    easy: available.filter((w) => w.difficulty === "easy").length,
    medium: available.filter((w) => w.difficulty === "medium").length,
    hard: available.filter((w) => w.difficulty === "hard").length,
  };

  const chosenDifficulty = resolveAvailableDifficulty(
    preferredDifficulty,
    counts,
  );
  if (!chosenDifficulty) {
    throw new GameEngineError(
      "WORD_POOL_EXHAUSTED",
      "No available words remain in this game's word pool.",
      409,
    );
  }

  const poolForTier = available.filter(
    (w) => w.difficulty === chosenDifficulty,
  );
  const randomIdx = Math.floor(Math.random() * poolForTier.length);
  return poolForTier[randomIdx];
}

function getEligiblePlayersForGame(
  game: Game,
  allPlayers: readonly GamePlayer[],
): GamePlayer[] {
  const activeOrdered = [...allPlayers]
    .filter((p) => p.isActive)
    .sort((a, b) => a.playingOrder - b.playingOrder);

  const tieIds = game.settings.tie_breaker_player_ids ?? [];
  if (
    (game.phase === "tie_breaker" || game.currentRound > game.settings.rounds) &&
    tieIds.length > 0
  ) {
    const tieSet = new Set(tieIds);
    return activeOrdered.filter((p) => tieSet.has(p.id));
  }

  return activeOrdered;
}

export interface CreateGameResult {
  state: AdminGameState;
  pairingToken: string;
  pairingExpiresAt: Date;
  lowBufferWarning: boolean;
  poolMessage: string;
}

export async function createGame(
  input: CreateGameInput,
): Promise<CreateGameResult> {
  const parsed = createGameSchema.safeParse(input);
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid game setup payload.",
      400,
    );
  }

  const settings: GameSettings = gameSettingsInputSchema.parse(
    parsed.data.settings ?? {},
  );

  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [pack] = await tx
      .select()
      .from(wordPacks)
      .where(eq(wordPacks.id, parsed.data.wordPackId))
      .limit(1);

    if (!pack) {
      throw new GameEngineError(
        "WORD_PACK_NOT_FOUND",
        "Selected word pack does not exist.",
        404,
      );
    }

    const packWords = await tx
      .select()
      .from(words)
      .where(eq(words.wordPackId, pack.id));

    const poolCheck = validateWordPoolSize(
      packWords.length,
      parsed.data.playerNames.length,
      settings.rounds,
    );
    if (!poolCheck.isValid) {
      throw new GameEngineError(
        "INSUFFICIENT_WORD_POOL",
        poolCheck.message,
        400,
      );
    }

    let roomCode = generateRoomCode(6);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const [existing] = await tx
        .select({ id: games.id })
        .from(games)
        .where(eq(games.roomCode, roomCode))
        .limit(1);
      if (!existing) break;
      roomCode = generateRoomCode(6);
    }

    const [createdGame] = await tx
      .insert(games)
      .values({
        roomCode,
        status: "lobby",
        phase: "lobby",
        stateVersion: 1,
        currentRound: 0,
        settings,
      })
      .returning();

    const insertedPlayers = await tx
      .insert(players)
      .values(
        parsed.data.playerNames.map((name) => ({
          displayName: name,
        })),
      )
      .returning();

    await tx.insert(gamePlayers).values(
      insertedPlayers.map((player, index) => ({
        gameId: createdGame.id,
        playerId: player.id,
        displayNameSnapshot: player.displayName,
        playingOrder: index + 1,
        isActive: true,
        totalScore: 0,
      })),
    );

    await tx.insert(gameWords).values(
      packWords.map((w) => ({
        gameId: createdGame.id,
        originalWordId: w.id,
        spelling: w.spelling,
        difficulty: w.difficulty,
        hintOne: w.hintOne,
        hintTwo: w.hintTwo,
        definition: w.definition,
        exampleSentence: w.exampleSentence,
        pronunciationText: w.pronunciationText,
        category: w.category,
        status: "available" as const,
      })),
    );

    const pairing = await createAdminPairingSession(tx, createdGame.id);

    await logGameEvent(tx, createdGame.id, "game_created", {
      wordPackId: pack.id,
      wordCount: packWords.length,
      playerCount: insertedPlayers.length,
    });

    const snapshot = await loadGameSnapshot(tx, createdGame.id);
    return {
      state: serializeAdminGameState(snapshot),
      pairingToken: pairing.pairingToken,
      pairingExpiresAt: pairing.expiresAt,
      lowBufferWarning: poolCheck.hasLowBufferWarning,
      poolMessage: poolCheck.message,
    };
  });

  return result;
}

export async function startGame(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "lobby" || game.status !== "lobby") {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Game can only be started from the lobby.",
        409,
      );
    }

    const roster = await tx
      .select()
      .from(gamePlayers)
      .where(
        and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.isActive, true)),
      )
      .orderBy(asc(gamePlayers.playingOrder));

    if (roster.length < 2) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "At least 2 active players are required to start.",
        400,
      );
    }

    await tx
      .update(games)
      .set({
        status: "active",
        phase: "player_announcement",
        currentRound: 1,
        currentPlayerId: roster[0].id,
        currentTurnId: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "game_started", {
      firstPlayerId: roster[0].id,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function beginTurn(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "player_announcement" || !game.currentPlayerId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Turn can only begin from player_announcement with a selected player.",
        409,
      );
    }

    // Keep Mixed difficulty consistent across all players in the same round.
    const existingRoundTurns = await tx
      .select({
        gameWordId: turns.gameWordId,
      })
      .from(turns)
      .where(
        and(
          eq(turns.gameId, gameId),
          eq(turns.roundNumber, game.currentRound),
        ),
      )
      .limit(1);

    let targetDifficulty = getTargetDifficultyForRound(
      game.settings.difficulty_mode,
      game.currentRound,
      game.settings.rounds,
    );

    if (
      game.settings.difficulty_mode === "mixed" &&
      existingRoundTurns.length > 0
    ) {
      const [firstWord] = await tx
        .select({ difficulty: gameWords.difficulty })
        .from(gameWords)
        .where(eq(gameWords.id, existingRoundTurns[0].gameWordId))
        .limit(1);
      if (firstWord) {
        targetDifficulty = firstWord.difficulty;
      }
    }

    const chosenWord = await pickAvailableGameWord(
      tx,
      gameId,
      targetDifficulty,
    );
    const now = new Date();

    await tx
      .update(gameWords)
      .set({ status: "used", usedAt: now })
      .where(eq(gameWords.id, chosenWord.id));

    const [createdTurn] = await tx
      .insert(turns)
      .values({
        gameId,
        playerId: game.currentPlayerId,
        gameWordId: chosenWord.id,
        roundNumber: game.currentRound,
        turnStatus: "active",
        isWordRevealed: false,
        pronunciationCount: 1,
        hintsUsed: 0,
        pointsAwarded: 0,
      })
      .returning();

    await tx
      .update(games)
      .set({
        phase: "turn_ready",
        currentTurnId: createdTurn.id,
        timerStartedAt: null,
        timerEndsAt: null,
        remainingTimeSeconds: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "turn_begun", {
      turnId: createdTurn.id,
      playerId: game.currentPlayerId,
      roundNumber: game.currentRound,
      difficulty: chosenWord.difficulty,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function replayPronunciation(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (!game.currentTurnId) {
      throw new GameEngineError(
        "NO_ACTIVE_TURN",
        "No active turn to pronounce.",
        409,
      );
    }

    const allowedPhases = new Set([
      "turn_ready",
      "turn_active",
      "steal_window",
      "steal_active",
    ]);
    if (!allowedPhases.has(game.phase)) {
      throw new GameEngineError(
        "INVALID_PHASE",
        `Cannot replay pronunciation during phase "${game.phase}".`,
        409,
      );
    }

    await tx
      .update(turns)
      .set({
        pronunciationCount: sql`${turns.pronunciationCount} + 1`,
      })
      .where(eq(turns.id, game.currentTurnId));

    await tx
      .update(games)
      .set({
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "pronunciation_replayed", {
      turnId: game.currentTurnId,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function startTurnTimer(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "turn_ready" || !game.currentTurnId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Turn timer can only start from turn_ready.",
        409,
      );
    }

    const window = createTimerWindow(game.settings.turn_timer, now);

    await tx
      .update(turns)
      .set({ startedAt: window.timerStartedAt })
      .where(eq(turns.id, game.currentTurnId));

    await tx
      .update(games)
      .set({
        phase: "turn_active",
        timerStartedAt: window.timerStartedAt,
        timerEndsAt: window.timerEndsAt,
        remainingTimeSeconds: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "turn_timer_started", {
      turnId: game.currentTurnId,
      durationSeconds: game.settings.turn_timer,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function revealHint(
  gameId: string,
  expectedStateVersion: number,
  hintNumber: 1 | 2,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (
      (game.phase !== "turn_ready" && game.phase !== "turn_active") ||
      !game.currentTurnId
    ) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Hints can only be revealed during an active scheduled turn.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (!turn) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Turn not found.", 404);
    }

    if (hintNumber === 1 && turn.hintsUsed !== 0) {
      throw new GameEngineError(
        "INVALID_HINT_SEQUENCE",
        "Hint 1 has already been revealed.",
        409,
      );
    }

    if (hintNumber === 2 && turn.hintsUsed !== 1) {
      throw new GameEngineError(
        "INVALID_HINT_SEQUENCE",
        turn.hintsUsed === 0
          ? "Hint 1 must be revealed before Hint 2."
          : "Hint 2 has already been revealed.",
        409,
      );
    }

    await tx
      .update(turns)
      .set({ hintsUsed: hintNumber })
      .where(eq(turns.id, turn.id));

    await tx
      .update(games)
      .set({ stateVersion: game.stateVersion + 1 })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "hint_revealed", {
      turnId: turn.id,
      hintNumber,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function judgeTurn(
  gameId: string,
  expectedStateVersion: number,
  result: "correct" | "incorrect" | "timeout",
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (
      (game.phase !== "turn_ready" && game.phase !== "turn_active") ||
      !game.currentTurnId
    ) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Turn can only be judged during turn_ready or turn_active.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (!turn) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Current turn not found.", 404);
    }

    const [word] = await tx
      .select()
      .from(gameWords)
      .where(eq(gameWords.id, turn.gameWordId))
      .limit(1);

    if (!word) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Turn word not found.", 404);
    }

    if (result === "correct") {
      const points = calculateScheduledTurnPoints(
        word.difficulty,
        turn.hintsUsed,
        game.settings.scoring_config,
      );

      // Strict Hidden-Word Gate: NEVER set isWordRevealed = true here.
      await tx
        .update(turns)
        .set({
          turnStatus: "completed",
          answerResult: "correct",
          endedAt: now,
          pointsAwarded: points,
        })
        .where(eq(turns.id, turn.id));

      await tx
        .update(gamePlayers)
        .set({
          totalScore: sql`${gamePlayers.totalScore} + ${points}`,
        })
        .where(eq(gamePlayers.id, turn.playerId));

      await tx.insert(scoreEvents).values({
        gameId,
        playerId: turn.playerId,
        turnId: turn.id,
        eventType: "turn_correct",
        points,
        reason: `Round ${turn.roundNumber} (${word.difficulty}, ${turn.hintsUsed} hint(s))`,
      });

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

      await logGameEvent(tx, gameId, "turn_judged", {
        turnId: turn.id,
        result,
        pointsAwarded: points,
      });
    } else {
      // Incorrect or timeout: keep word hidden, assign Tipsy Mode drink penalty if enabled,
      // and hold in turn_judged so host controls when/if Open Steal triggers.
      await tx
        .update(turns)
        .set({
          turnStatus: "completed",
          answerResult: result,
          endedAt: now,
          pointsAwarded: 0,
        })
        .where(eq(turns.id, turn.id));

      const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);
      const missDrinks = getTurnMissDrinks(word.difficulty, tipsyMode);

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
          reason: `Round ${turn.roundNumber} ${result} (${word.difficulty} — ${formatDrinkAmount(missDrinks, tipsyMode.mode)})`,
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

      await logGameEvent(tx, gameId, "turn_judged", {
        turnId: turn.id,
        result,
        pointsAwarded: 0,
        drinksAssigned: missDrinks,
      });
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function openStealWindow(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "turn_judged" || !game.currentTurnId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Steal window can only be opened after judging a missed turn.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (
      !turn ||
      (turn.answerResult !== "incorrect" && turn.answerResult !== "timeout")
    ) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Steal window can only open after an incorrect or timed-out turn.",
        409,
      );
    }

    const activePlayers = await tx
      .select({ id: gamePlayers.id })
      .from(gamePlayers)
      .where(
        and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.isActive, true)),
      );

    const hasStealers = activePlayers.some((p) => p.id !== turn.playerId);
    if (!hasStealers) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "No other active players are available to steal.",
        409,
      );
    }

    const [existingSteal] = await tx
      .select()
      .from(stealAttempts)
      .where(eq(stealAttempts.originalTurnId, turn.id))
      .limit(1);

    if (existingSteal) {
      await tx
        .update(stealAttempts)
        .set({
          volunteerPlayerId: null,
          status: "window_open",
          result: null,
          pointsAwarded: 0,
          timerStartedAt: null,
          timerEndsAt: null,
          drinkAssignedToPlayerId: null,
          drinkAssignmentSkipped: false,
        })
        .where(eq(stealAttempts.id, existingSteal.id));
    } else {
      await tx.insert(stealAttempts).values({
        gameId,
        originalTurnId: turn.id,
        status: "window_open",
        timerStartedAt: null,
        timerEndsAt: null,
        pointsAwarded: 0,
        drinkAssignedToPlayerId: null,
        drinkAssignmentSkipped: false,
      });
    }

    await tx
      .update(games)
      .set({
        phase: "steal_window",
        timerStartedAt: null,
        timerEndsAt: null,
        remainingTimeSeconds: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "steal_window_opened", {
      turnId: turn.id,
      untimed: true,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function selectStealVolunteer(
  gameId: string,
  expectedStateVersion: number,
  volunteerPlayerId: string,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "steal_window" || !game.currentTurnId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "A steal volunteer can only be selected during steal_window.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (!turn) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Turn not found.", 404);
    }

    if (volunteerPlayerId === turn.playerId) {
      throw new GameEngineError(
        "INVALID_STEAL_VOLUNTEER",
        "The original player cannot steal their own missed word.",
        400,
      );
    }

    const [volunteer] = await tx
      .select()
      .from(gamePlayers)
      .where(
        and(
          eq(gamePlayers.id, volunteerPlayerId),
          eq(gamePlayers.gameId, gameId),
        ),
      )
      .limit(1);

    if (!volunteer || !volunteer.isActive) {
      throw new GameEngineError(
        "INVALID_STEAL_VOLUNTEER",
        "Volunteer must be an active player in this game.",
        400,
      );
    }

    const window = createTimerWindow(game.settings.steal_timer, now);

    await tx
      .update(stealAttempts)
      .set({
        volunteerPlayerId: volunteer.id,
        status: "active",
        timerStartedAt: window.timerStartedAt,
        timerEndsAt: window.timerEndsAt,
      })
      .where(eq(stealAttempts.originalTurnId, turn.id));

    await tx
      .update(games)
      .set({
        phase: "steal_active",
        timerStartedAt: window.timerStartedAt,
        timerEndsAt: window.timerEndsAt,
        remainingTimeSeconds: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "steal_volunteer_selected", {
      turnId: turn.id,
      volunteerPlayerId: volunteer.id,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function skipSteal(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (
      (game.phase !== "steal_window" && game.phase !== "turn_judged") ||
      !game.currentTurnId
    ) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Can only skip steal during turn_judged or steal_window.",
        409,
      );
    }

    if (game.phase === "turn_judged") {
      const [turn] = await tx
        .select()
        .from(turns)
        .where(eq(turns.id, game.currentTurnId))
        .limit(1);

      if (
        !turn ||
        (turn.answerResult !== "incorrect" && turn.answerResult !== "timeout")
      ) {
        throw new GameEngineError(
          "INVALID_OPERATION",
          "Can only skip steal after an incorrect or timed-out turn.",
          409,
        );
      }

      const [existing] = await tx
        .select({ id: stealAttempts.id })
        .from(stealAttempts)
        .where(eq(stealAttempts.originalTurnId, turn.id))
        .limit(1);

      if (existing) {
        await tx
          .update(stealAttempts)
          .set({
            status: "no_volunteer",
            timerStartedAt: null,
            timerEndsAt: null,
          })
          .where(eq(stealAttempts.id, existing.id));
      } else {
        await tx.insert(stealAttempts).values({
          gameId,
          originalTurnId: turn.id,
          status: "no_volunteer",
          timerStartedAt: null,
          timerEndsAt: null,
          pointsAwarded: 0,
        });
      }
    } else {
      await tx
        .update(stealAttempts)
        .set({
          status: "no_volunteer",
          timerStartedAt: null,
          timerEndsAt: null,
        })
        .where(eq(stealAttempts.originalTurnId, game.currentTurnId));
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

    await logGameEvent(tx, gameId, "steal_skipped", {
      turnId: game.currentTurnId,
      fromPhase: game.phase,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function judgeSteal(
  gameId: string,
  expectedStateVersion: number,
  result: "correct" | "incorrect" | "timeout",
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "steal_active" || !game.currentTurnId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Steal can only be judged during steal_active.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    const [steal] = await tx
      .select()
      .from(stealAttempts)
      .where(eq(stealAttempts.originalTurnId, game.currentTurnId))
      .limit(1);

    if (!turn || !steal || !steal.volunteerPlayerId) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Active steal attempt or volunteer not found.",
        409,
      );
    }

    const [word] = await tx
      .select()
      .from(gameWords)
      .where(eq(gameWords.id, turn.gameWordId))
      .limit(1);

    if (!word) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Turn word not found.", 404);
    }

    const points =
      result === "correct"
        ? calculateStealPoints(word.difficulty, game.settings.scoring_config)
        : 0;
    const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);
    const failedStealDrinks =
      result !== "correct" ? getFailedStealDrinks(tipsyMode) : 0;

    // Strict Hidden-Word Gate: word remains hidden until explicit revealWord.
    await tx
      .update(stealAttempts)
      .set({
        status: "completed",
        result,
        pointsAwarded: points,
        timerStartedAt: null,
        timerEndsAt: null,
        drinkAssignedToPlayerId: null,
        drinkAssignmentSkipped: false,
      })
      .where(eq(stealAttempts.id, steal.id));

    if (points > 0) {
      await tx
        .update(gamePlayers)
        .set({
          totalScore: sql`${gamePlayers.totalScore} + ${points}`,
        })
        .where(eq(gamePlayers.id, steal.volunteerPlayerId));

      await tx.insert(scoreEvents).values({
        gameId,
        playerId: steal.volunteerPlayerId,
        turnId: turn.id,
        eventType: "steal_correct",
        points,
        reason: `Round ${turn.roundNumber} steal (${word.difficulty})`,
      });
    }

    if (failedStealDrinks > 0) {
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
        turnId: turn.id,
        stealAttemptId: steal.id,
        eventType: "steal_failed",
        drinks: dbAmount,
        reason: `Failed steal (${formatDrinkAmount(failedStealDrinks, tipsyMode.mode)})`,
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

    await logGameEvent(tx, gameId, "steal_judged", {
      turnId: turn.id,
      stealId: steal.id,
      volunteerPlayerId: steal.volunteerPlayerId,
      result,
      pointsAwarded: points,
      drinksAssigned: failedStealDrinks,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function assignStealDrink(
  gameId: string,
  expectedStateVersion: number,
  targetPlayerId: string | null,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const parsed = assignStealDrinkSchema.safeParse({ targetPlayerId });
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid drink target payload.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "steal_judged" || !game.currentTurnId) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Steal drink assignment can only happen in steal_judged.",
        409,
      );
    }

    const [steal] = await tx
      .select()
      .from(stealAttempts)
      .where(eq(stealAttempts.originalTurnId, game.currentTurnId))
      .limit(1);

    if (
      !steal ||
      steal.status !== "completed" ||
      steal.result !== "correct"
    ) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Drink assignment is only available after a successful steal.",
        409,
      );
    }

    if (steal.drinkAssignedToPlayerId || steal.drinkAssignmentSkipped) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Steal drink assignment has already been resolved for this turn.",
        409,
      );
    }

    const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);
    const assignAmount = getSuccessfulStealAssignDrinks(tipsyMode);

    if (parsed.data.targetPlayerId === null) {
      await tx
        .update(stealAttempts)
        .set({ drinkAssignmentSkipped: true })
        .where(eq(stealAttempts.id, steal.id));

      await tx
        .update(games)
        .set({ stateVersion: game.stateVersion + 1 })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "steal_drink_skipped", {
        turnId: game.currentTurnId,
        stealId: steal.id,
      });
    } else {
      const [targetPlayer] = await tx
        .select()
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.id, parsed.data.targetPlayerId),
            eq(gamePlayers.gameId, gameId),
          ),
        )
        .limit(1);

      if (!targetPlayer || !targetPlayer.isActive) {
        throw new GameEngineError(
          "INVALID_OPERATION",
          "Drink target must be an active player in this game.",
          400,
        );
      }

      if (assignAmount > 0) {
        const dbAmount = toDbDrinkDecimal(assignAmount);
        await tx
          .update(gamePlayers)
          .set({
            drinksAssigned: sql`${gamePlayers.drinksAssigned} + ${dbAmount}::numeric(6,1)`,
          })
          .where(eq(gamePlayers.id, targetPlayer.id));

        await tx.insert(drinkEvents).values({
          gameId,
          playerId: targetPlayer.id,
          turnId: game.currentTurnId,
          stealAttemptId: steal.id,
          eventType: "steal_assigned",
          drinks: dbAmount,
          reason: `Steal drink assigned (${formatDrinkAmount(assignAmount, tipsyMode.mode)})`,
        });
      }

      await tx
        .update(stealAttempts)
        .set({
          drinkAssignedToPlayerId: targetPlayer.id,
          drinkAssignmentSkipped: false,
        })
        .where(eq(stealAttempts.id, steal.id));

      await tx
        .update(games)
        .set({ stateVersion: game.stateVersion + 1 })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "steal_drink_assigned", {
        turnId: game.currentTurnId,
        stealId: steal.id,
        targetPlayerId: targetPlayer.id,
        drinksAssigned: assignAmount,
      });
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function revealWord(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (
      (game.phase !== "turn_judged" && game.phase !== "steal_judged") ||
      !game.currentTurnId
    ) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Word can only be revealed after the turn or steal has been resolved.",
        409,
      );
    }

    if (game.phase === "turn_judged") {
      const [turn] = await tx
        .select()
        .from(turns)
        .where(eq(turns.id, game.currentTurnId))
        .limit(1);

      if (
        turn &&
        (turn.answerResult === "incorrect" || turn.answerResult === "timeout")
      ) {
        const activePlayers = await tx
          .select({ id: gamePlayers.id })
          .from(gamePlayers)
          .where(
            and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.isActive, true)),
          );
        const hasStealers = activePlayers.some((p) => p.id !== turn.playerId);
        if (hasStealers) {
          throw new GameEngineError(
            "INVALID_PHASE",
            "Choose Open Steal or No Steal before revealing the word.",
            409,
          );
        }
      }
    }

    await tx
      .update(turns)
      .set({ isWordRevealed: true })
      .where(eq(turns.id, game.currentTurnId));

    await tx
      .update(games)
      .set({
        phase: "word_revealed",
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "word_revealed", {
      turnId: game.currentTurnId,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function skipWord(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (
      (game.phase !== "turn_ready" && game.phase !== "turn_active") ||
      !game.currentTurnId
    ) {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Words can only be skipped during turn_ready or turn_active.",
        409,
      );
    }

    const [currentTurn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (!currentTurn) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Current turn not found.", 404);
    }

    const [currentWord] = await tx
      .select()
      .from(gameWords)
      .where(eq(gameWords.id, currentTurn.gameWordId))
      .limit(1);

    if (!currentWord) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Current word not found.", 404);
    }

    const now = new Date();

    // Mark current turn and word skipped before drawing replacement.
    await tx
      .update(turns)
      .set({
        turnStatus: "skipped",
        answerResult: "skipped",
        endedAt: now,
      })
      .where(eq(turns.id, currentTurn.id));

    await tx
      .update(gameWords)
      .set({ status: "skipped", usedAt: now })
      .where(eq(gameWords.id, currentWord.id));

    const replacementWord = await pickAvailableGameWord(
      tx,
      gameId,
      currentWord.difficulty,
    );

    await tx
      .update(gameWords)
      .set({ status: "used", usedAt: now })
      .where(eq(gameWords.id, replacementWord.id));

    const [replacementTurn] = await tx
      .insert(turns)
      .values({
        gameId,
        playerId: currentTurn.playerId,
        gameWordId: replacementWord.id,
        roundNumber: currentTurn.roundNumber,
        turnStatus: "active",
        isWordRevealed: false,
        pronunciationCount: 1,
        hintsUsed: 0,
        pointsAwarded: 0,
      })
      .returning();

    await tx
      .update(games)
      .set({
        phase: "turn_ready",
        currentTurnId: replacementTurn.id,
        timerStartedAt: null,
        timerEndsAt: null,
        remainingTimeSeconds: null,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "word_skipped", {
      skippedTurnId: currentTurn.id,
      skippedGameWordId: currentWord.id,
      replacementTurnId: replacementTurn.id,
      replacementGameWordId: replacementWord.id,
      previousPhase: game.phase,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function undoLastAction(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (!game.currentTurnId) {
      throw new GameEngineError(
        "UNDO_NOT_ALLOWED",
        "No active turn available to undo.",
        409,
      );
    }

    const [turn] = await tx
      .select()
      .from(turns)
      .where(eq(turns.id, game.currentTurnId))
      .limit(1);

    if (!turn) {
      throw new GameEngineError("NO_ACTIVE_TURN", "Turn not found.", 404);
    }

    if (game.phase === "turn_judged") {
      if (turn.pointsAwarded > 0) {
        await tx
          .update(gamePlayers)
          .set({
            totalScore: sql`${gamePlayers.totalScore} - ${turn.pointsAwarded}`,
          })
          .where(eq(gamePlayers.id, turn.playerId));

        await tx.insert(scoreEvents).values({
          gameId,
          playerId: turn.playerId,
          turnId: turn.id,
          eventType: "undo_reversal",
          points: -turn.pointsAwarded,
          reason: `Undo turn judgment (Round ${turn.roundNumber})`,
        });
      }

      await reverseDrinkEventsForScope(
        tx,
        gameId,
        { turnId: turn.id },
        `Undo turn judgment (Round ${turn.roundNumber})`,
      );

      await tx
        .update(turns)
        .set({
          turnStatus: "active",
          answerResult: null,
          endedAt: null,
          pointsAwarded: 0,
        })
        .where(eq(turns.id, turn.id));

      await tx
        .update(games)
        .set({
          phase: "turn_ready",
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "undo_turn_judgment", { turnId: turn.id });
    } else if (game.phase === "steal_window") {
      await tx
        .delete(stealAttempts)
        .where(eq(stealAttempts.originalTurnId, turn.id));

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

      await logGameEvent(tx, gameId, "undo_open_steal_window", {
        turnId: turn.id,
      });
    } else if (game.phase === "steal_judged") {
      const [steal] = await tx
        .select()
        .from(stealAttempts)
        .where(eq(stealAttempts.originalTurnId, turn.id))
        .limit(1);

      if (!steal) {
        await reverseDrinkEventsForScope(
          tx,
          gameId,
          { turnId: turn.id },
          `Undo turn judgment (Round ${turn.roundNumber})`,
        );

        // No eligible stealers existed; revert original turn judgment.
        await tx
          .update(turns)
          .set({
            turnStatus: "active",
            answerResult: null,
            endedAt: null,
            pointsAwarded: 0,
          })
          .where(eq(turns.id, turn.id));

        await tx
          .update(games)
          .set({
            phase: "turn_ready",
            timerStartedAt: null,
            timerEndsAt: null,
            remainingTimeSeconds: null,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));
      } else if (steal.status === "no_volunteer") {
        await tx
          .delete(stealAttempts)
          .where(eq(stealAttempts.id, steal.id));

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
      } else {
        if (steal.pointsAwarded > 0 && steal.volunteerPlayerId) {
          await tx
            .update(gamePlayers)
            .set({
              totalScore: sql`${gamePlayers.totalScore} - ${steal.pointsAwarded}`,
            })
            .where(eq(gamePlayers.id, steal.volunteerPlayerId));

          await tx.insert(scoreEvents).values({
            gameId,
            playerId: steal.volunteerPlayerId,
            turnId: turn.id,
            eventType: "undo_reversal",
            points: -steal.pointsAwarded,
            reason: `Undo steal judgment (Round ${turn.roundNumber})`,
          });
        }

        await reverseDrinkEventsForScope(
          tx,
          gameId,
          { stealAttemptId: steal.id },
          `Undo steal judgment (Round ${turn.roundNumber})`,
        );

        const window = createTimerWindow(game.settings.steal_timer, now);

        await tx
          .update(stealAttempts)
          .set({
            status: "active",
            result: null,
            pointsAwarded: 0,
            drinkAssignedToPlayerId: null,
            drinkAssignmentSkipped: false,
            timerStartedAt: window.timerStartedAt,
            timerEndsAt: window.timerEndsAt,
          })
          .where(eq(stealAttempts.id, steal.id));

        await tx
          .update(games)
          .set({
            phase: "steal_active",
            timerStartedAt: window.timerStartedAt,
            timerEndsAt: window.timerEndsAt,
            remainingTimeSeconds: null,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));
      }

      await logGameEvent(tx, gameId, "undo_steal_judgment", {
        turnId: turn.id,
      });
    } else if (game.phase === "turn_ready" && turn.hintsUsed === 0) {
      const [latestSkip] = await tx
        .select()
        .from(gameEvents)
        .where(
          and(
            eq(gameEvents.gameId, gameId),
            eq(gameEvents.eventType, "word_skipped"),
          ),
        )
        .orderBy(desc(gameEvents.createdAt))
        .limit(1);

      const data = latestSkip?.eventData as
        | {
            skippedTurnId?: string;
            skippedGameWordId?: string;
            replacementTurnId?: string;
            replacementGameWordId?: string;
          }
        | undefined;

      if (
        !data ||
        data.replacementTurnId !== turn.id ||
        !data.skippedTurnId ||
        !data.skippedGameWordId ||
        !data.replacementGameWordId
      ) {
        throw new GameEngineError(
          "UNDO_NOT_ALLOWED",
          "No skip action available to undo on the current turn.",
          409,
        );
      }

      // Point game back to original skipped turn before deleting replacement turn.
      await tx
        .update(games)
        .set({
          phase: "turn_ready",
          currentTurnId: data.skippedTurnId,
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await tx.delete(turns).where(eq(turns.id, data.replacementTurnId));

      await tx
        .update(gameWords)
        .set({ status: "available", usedAt: null })
        .where(eq(gameWords.id, data.replacementGameWordId));

      await tx
        .update(gameWords)
        .set({ status: "used" })
        .where(eq(gameWords.id, data.skippedGameWordId));

      await tx
        .update(turns)
        .set({
          turnStatus: "active",
          answerResult: null,
          endedAt: null,
        })
        .where(eq(turns.id, data.skippedTurnId));

      await logGameEvent(tx, gameId, "undo_word_skip", {
        restoredTurnId: data.skippedTurnId,
        removedTurnId: data.replacementTurnId,
      });
    } else {
      throw new GameEngineError(
        "UNDO_NOT_ALLOWED",
        `Undo is not permitted during phase "${game.phase}".`,
        409,
      );
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function pauseGame(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    if (game.status !== "active") {
      throw new GameEngineError(
        "INVALID_OPERATION",
        `Cannot pause game in status "${game.status}".`,
        409,
      );
    }

    const remaining = computePausedRemainingSeconds(game.timerEndsAt, now);

    await tx
      .update(games)
      .set({
        status: "paused",
        pausedAt: now,
        remainingTimeSeconds: remaining,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "game_paused", {
      phase: game.phase,
      remainingTimeSeconds: remaining,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function resumeGame(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    if (game.status !== "paused") {
      throw new GameEngineError(
        "GAME_NOT_PAUSED",
        "Game is not paused.",
        409,
      );
    }

    let timerStartedAt = game.timerStartedAt;
    let timerEndsAt = game.timerEndsAt;

    if (
      game.remainingTimeSeconds !== null &&
      (game.phase === "turn_active" || game.phase === "steal_active")
    ) {
      const window = resumeTimerWindow(game.remainingTimeSeconds, now);
      timerStartedAt = window.timerStartedAt;
      timerEndsAt = window.timerEndsAt;

      if (game.phase === "steal_active" && game.currentTurnId) {
        await tx
          .update(stealAttempts)
          .set({
            timerStartedAt: window.timerStartedAt,
            timerEndsAt: window.timerEndsAt,
          })
          .where(eq(stealAttempts.originalTurnId, game.currentTurnId));
      }
    }

    await tx
      .update(games)
      .set({
        status: "active",
        pausedAt: null,
        remainingTimeSeconds: null,
        timerStartedAt,
        timerEndsAt,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "game_resumed", {
      phase: game.phase,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function advanceAfterTurn(
  gameId: string,
  expectedStateVersion: number,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "word_revealed") {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Must reveal the word before advancing to the next turn.",
        409,
      );
    }

    const [allPlayers, roundTurns] = await Promise.all([
      tx
        .select()
        .from(gamePlayers)
        .where(eq(gamePlayers.gameId, gameId))
        .orderBy(asc(gamePlayers.playingOrder)),
      tx
        .select()
        .from(turns)
        .where(
          and(
            eq(turns.gameId, gameId),
            eq(turns.roundNumber, game.currentRound),
            eq(turns.turnStatus, "completed"),
          ),
        ),
    ]);

    const eligiblePlayers = getEligiblePlayersForGame(game, allPlayers);
    const completedIds = new Set(roundTurns.map((t) => t.playerId));
    const nextPlayer = eligiblePlayers.find((p) => !completedIds.has(p.id));

    if (nextPlayer) {
      await tx
        .update(games)
        .set({
          phase: "player_announcement",
          currentPlayerId: nextPlayer.id,
          currentTurnId: null,
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "turn_advanced", {
        nextPlayerId: nextPlayer.id,
        roundNumber: game.currentRound,
      });
    } else {
      await tx
        .update(games)
        .set({
          phase: "round_results",
          currentPlayerId: null,
          currentTurnId: null,
          timerStartedAt: null,
          timerEndsAt: null,
          remainingTimeSeconds: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "round_completed", {
        roundNumber: game.currentRound,
      });
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function advanceToNextRound(
  gameId: string,
  expectedStateVersion: number,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "round_results") {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Can only advance rounds from round_results.",
        409,
      );
    }

    const allPlayers = await tx
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameId))
      .orderBy(asc(gamePlayers.playingOrder));

    const activePlayers = allPlayers.filter((p) => p.isActive);

    if (game.currentRound < game.settings.rounds) {
      if (activePlayers.length === 0) {
        throw new GameEngineError(
          "INVALID_OPERATION",
          "Cannot start next round with no active players.",
          400,
        );
      }

      const nextRound = game.currentRound + 1;
      await tx
        .update(games)
        .set({
          phase: "player_announcement",
          currentRound: nextRound,
          currentPlayerId: activePlayers[0].id,
          currentTurnId: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "round_started", {
        roundNumber: nextRound,
      });
    } else {
      const ranking = rankPlayers(allPlayers);
      const activeTiedLeaders = ranking.leaders.filter((l) => l.isActive);

      if (ranking.isTiedForFirst && activeTiedLeaders.length > 1) {
        const updatedSettings: GameSettings = {
          ...game.settings,
          tie_breaker_player_ids: activeTiedLeaders.map((l) => l.id),
        };

        await tx
          .update(games)
          .set({
            phase: "tie_breaker",
            settings: updatedSettings,
            currentPlayerId: null,
            currentTurnId: null,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));

        await logGameEvent(tx, gameId, "tie_breaker_detected", {
          tiedPlayerIds: updatedSettings.tie_breaker_player_ids,
        });
      } else {
        await tx
          .update(games)
          .set({
            status: "completed",
            phase: "final_results",
            currentPlayerId: null,
            currentTurnId: null,
            completedAt: now,
            stateVersion: game.stateVersion + 1,
          })
          .where(eq(games.id, gameId));

        await logGameEvent(tx, gameId, "game_completed", {
          winnerIds: ranking.leaders.map((l) => l.id),
        });
      }
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function resolveTieBreaker(
  gameId: string,
  expectedStateVersion: number,
  decision: "shared_winner" | "sudden_death",
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
    );

    if (game.phase !== "tie_breaker") {
      throw new GameEngineError(
        "INVALID_PHASE",
        "Tie-breaker resolution is only allowed during tie_breaker phase.",
        409,
      );
    }

    if (decision === "shared_winner") {
      await tx
        .update(games)
        .set({
          status: "completed",
          phase: "final_results",
          completedAt: now,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "tie_breaker_shared_winner", {});
    } else {
      const tieIds = game.settings.tie_breaker_player_ids ?? [];
      const tiedPlayers = await tx
        .select()
        .from(gamePlayers)
        .where(
          and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.isActive, true),
            inArray(gamePlayers.id, tieIds),
          ),
        )
        .orderBy(asc(gamePlayers.playingOrder));

      if (tiedPlayers.length < 2) {
        throw new GameEngineError(
          "INVALID_OPERATION",
          "Need at least 2 active tied players for sudden death.",
          400,
        );
      }

      const nextRound = game.currentRound + 1;
      await tx
        .update(games)
        .set({
          phase: "player_announcement",
          currentRound: nextRound,
          currentPlayerId: tiedPlayers[0].id,
          currentTurnId: null,
          stateVersion: game.stateVersion + 1,
        })
        .where(eq(games.id, gameId));

      await logGameEvent(tx, gameId, "tie_breaker_sudden_death_started", {
        roundNumber: nextRound,
        playerIds: tiedPlayers.map((p) => p.id),
      });
    }

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}

export async function togglePlayerActive(
  gameId: string,
  expectedStateVersion: number,
  gamePlayerId: string,
  isActive: boolean,
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    const allPlayers = await tx
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameId))
      .orderBy(asc(gamePlayers.playingOrder));

    const target = allPlayers.find((p) => p.id === gamePlayerId);
    if (!target) {
      throw new GameEngineError("PLAYER_NOT_FOUND", "Player not found.", 404);
    }

    if (!isActive) {
      const remainingActiveCount = allPlayers.filter(
        (p) => p.isActive && p.id !== gamePlayerId,
      ).length;
      if (remainingActiveCount < 1) {
        throw new GameEngineError(
          "INVALID_OPERATION",
          "At least one active player must remain in the game.",
          400,
        );
      }
    }

    await tx
      .update(gamePlayers)
      .set({ isActive })
      .where(eq(gamePlayers.id, gamePlayerId));

    let nextPlayerId = game.currentPlayerId;
    let nextPhase = game.phase;

    // If disabling the player currently announced before their turn started, advance cleanly.
    if (
      !isActive &&
      game.phase === "player_announcement" &&
      game.currentPlayerId === gamePlayerId
    ) {
      const roundTurns = await tx
        .select()
        .from(turns)
        .where(
          and(
            eq(turns.gameId, gameId),
            eq(turns.roundNumber, game.currentRound),
            eq(turns.turnStatus, "completed"),
          ),
        );
      const completedSet = new Set(roundTurns.map((t) => t.playerId));
      const updatedPlayers = allPlayers.map((p) =>
        p.id === gamePlayerId ? { ...p, isActive: false } : p,
      );
      const eligible = getEligiblePlayersForGame(game, updatedPlayers);
      const next = eligible.find((p) => !completedSet.has(p.id));
      if (next) {
        nextPlayerId = next.id;
      } else {
        nextPlayerId = null;
        nextPhase = "round_results";
      }
    }

    await tx
      .update(games)
      .set({
        currentPlayerId: nextPlayerId,
        phase: nextPhase,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "player_active_toggled", {
      gamePlayerId,
      isActive,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function renamePlayer(
  gameId: string,
  expectedStateVersion: number,
  gamePlayerId: string,
  displayName: string,
): Promise<AdminGameState> {
  const parsed = renamePlayerSchema.safeParse({ gamePlayerId, displayName });
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid player name.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    const [updated] = await tx
      .update(gamePlayers)
      .set({ displayNameSnapshot: parsed.data.displayName })
      .where(
        and(
          eq(gamePlayers.id, parsed.data.gamePlayerId),
          eq(gamePlayers.gameId, gameId),
        ),
      )
      .returning();

    if (!updated) {
      throw new GameEngineError("PLAYER_NOT_FOUND", "Player not found.", 404);
    }

    await tx
      .update(games)
      .set({ stateVersion: game.stateVersion + 1 })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "player_renamed", {
      gamePlayerId: parsed.data.gamePlayerId,
      displayName: parsed.data.displayName,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function adjustPlayerScore(
  gameId: string,
  expectedStateVersion: number,
  gamePlayerId: string,
  pointsDelta: number,
  reason: string,
): Promise<AdminGameState> {
  const parsed = manualScoreAdjustmentSchema.safeParse({
    gamePlayerId,
    pointsDelta,
    reason,
  });
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid score adjustment.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    const [updatedPlayer] = await tx
      .update(gamePlayers)
      .set({
        totalScore: sql`${gamePlayers.totalScore} + ${parsed.data.pointsDelta}`,
      })
      .where(
        and(
          eq(gamePlayers.id, parsed.data.gamePlayerId),
          eq(gamePlayers.gameId, gameId),
        ),
      )
      .returning();

    if (!updatedPlayer) {
      throw new GameEngineError("PLAYER_NOT_FOUND", "Player not found.", 404);
    }

    await tx.insert(scoreEvents).values({
      gameId,
      playerId: parsed.data.gamePlayerId,
      turnId: game.currentTurnId,
      eventType: "manual_adjustment",
      points: parsed.data.pointsDelta,
      reason: parsed.data.reason,
    });

    await tx
      .update(games)
      .set({ stateVersion: game.stateVersion + 1 })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "score_manually_adjusted", {
      gamePlayerId: parsed.data.gamePlayerId,
      pointsDelta: parsed.data.pointsDelta,
      reason: parsed.data.reason,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function updateLiveGameSettings(
  gameId: string,
  expectedStateVersion: number,
  patch: UpdateLiveSettingsInput,
): Promise<AdminGameState> {
  const parsed = updateLiveSettingsSchema.safeParse(patch);
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid settings update.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    const updatedSettings: GameSettings = {
      ...game.settings,
      ...parsed.data,
    };

    await tx
      .update(games)
      .set({
        settings: updatedSettings,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "settings_updated", parsed.data);

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function updateGameRounds(
  gameId: string,
  expectedStateVersion: number,
  newTotalRounds: number,
): Promise<AdminGameState> {
  const parsed = updateRoundsSchema.safeParse({ rounds: newTotalRounds });
  if (!parsed.success) {
    throw new GameEngineError(
      "INVALID_OPERATION",
      parsed.error.issues[0]?.message ?? "Invalid round count.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    if (game.status === "completed" || game.status === "abandoned") {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Cannot change rounds after a game has ended.",
        409,
      );
    }

    if (
      game.phase === "tie_breaker" ||
      game.currentRound > game.settings.rounds
    ) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        "Cannot adjust round count during a tie-breaker.",
        409,
      );
    }

    const [activePlayers, availableWords, currentRoundTurns] = await Promise.all([
      tx
        .select({ id: gamePlayers.id })
        .from(gamePlayers)
        .where(
          and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.isActive, true)),
        ),
      tx
        .select({ id: gameWords.id })
        .from(gameWords)
        .where(
          and(eq(gameWords.gameId, gameId), eq(gameWords.status, "available")),
        ),
      game.currentRound > 0
        ? tx
            .select({
              playerId: turns.playerId,
              turnStatus: turns.turnStatus,
            })
            .from(turns)
            .where(
              and(
                eq(turns.gameId, gameId),
                eq(turns.roundNumber, game.currentRound),
              ),
            )
        : Promise.resolve([]),
    ]);

    const activeIds = new Set(activePlayers.map((p) => p.id));
    const drawnInCurrentRoundCount = new Set(
      currentRoundTurns
        .filter((t) => t.turnStatus !== "skipped" && activeIds.has(t.playerId))
        .map((t) => t.playerId),
    ).size;

    const bounds = computeRoundAdjustmentBounds({
      currentRound: game.currentRound,
      activePlayerCount: activePlayers.length,
      drawnInCurrentRoundCount,
      availableWordsCount: availableWords.length,
    });

    if (parsed.data.rounds < bounds.minAllowedRounds) {
      throw new GameEngineError(
        "INVALID_OPERATION",
        `Rounds cannot be reduced below ${bounds.minAllowedRounds} (minimum 5 and at least current round ${game.currentRound}).`,
        400,
      );
    }

    if (parsed.data.rounds > game.settings.rounds) {
      const remainingTurnsNeeded = computeRemainingTurnsNeededForRounds({
        currentRound: game.currentRound,
        newTotalRounds: parsed.data.rounds,
        activePlayerCount: activePlayers.length,
        remainingCurrentRoundTurns: bounds.remainingCurrentRoundTurns,
      });

      if (availableWords.length < remainingTurnsNeeded) {
        throw new GameEngineError(
          "INSUFFICIENT_WORD_POOL",
          `Not enough unused words for ${parsed.data.rounds} rounds (need ${remainingTurnsNeeded} remaining turns, only ${availableWords.length} words available). Maximum supported rounds: ${Math.max(bounds.minAllowedRounds, bounds.maxSupportedRounds)}.`,
          400,
        );
      }
    }

    const updatedSettings: GameSettings = {
      ...game.settings,
      rounds: parsed.data.rounds,
    };

    await tx
      .update(games)
      .set({
        settings: updatedSettings,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "rounds_updated", {
      previousRounds: game.settings.rounds,
      newRounds: parsed.data.rounds,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot);
  });
}

export async function appendWordsFromPackToGame(
  gameId: string,
  expectedStateVersion: number,
  wordPackId: string,
): Promise<{ state: AdminGameState; addedCount: number }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    const packWords = await tx
      .select()
      .from(words)
      .where(eq(words.wordPackId, wordPackId));

    if (packWords.length === 0) {
      throw new GameEngineError(
        "WORD_PACK_NOT_FOUND",
        "Word pack not found or contains no words.",
        404,
      );
    }

    const existingWords = await tx
      .select({ spelling: gameWords.spelling })
      .from(gameWords)
      .where(eq(gameWords.gameId, gameId));

    const existingSpellings = new Set(
      existingWords.map((w) => w.spelling.trim().toLowerCase()),
    );
    const wordsToAdd = packWords.filter(
      (w) => !existingSpellings.has(w.spelling.trim().toLowerCase()),
    );

    if (wordsToAdd.length > 0) {
      await tx.insert(gameWords).values(
        wordsToAdd.map((w) => ({
          gameId,
          originalWordId: w.id,
          spelling: w.spelling,
          difficulty: w.difficulty,
          hintOne: w.hintOne,
          hintTwo: w.hintTwo,
          definition: w.definition,
          exampleSentence: w.exampleSentence,
          pronunciationText: w.pronunciationText,
          category: w.category,
          status: "available" as const,
        })),
      );
    }

    await tx
      .update(games)
      .set({ stateVersion: game.stateVersion + 1 })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "words_appended", {
      wordPackId,
      addedCount: wordsToAdd.length,
    });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return {
      state: serializeAdminGameState(snapshot),
      addedCount: wordsToAdd.length,
    };
  });
}

export async function endGameEarly(
  gameId: string,
  expectedStateVersion: number,
  finalStatus: "completed" | "abandoned" = "completed",
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const game = await lockGameAndCheckVersion(
      tx,
      gameId,
      expectedStateVersion,
      { allowPaused: true },
    );

    await tx
      .update(games)
      .set({
        status: finalStatus,
        phase: "final_results",
        timerStartedAt: null,
        timerEndsAt: null,
        pausedAt: null,
        remainingTimeSeconds: null,
        completedAt: now,
        stateVersion: game.stateVersion + 1,
      })
      .where(eq(games.id, gameId));

    await logGameEvent(tx, gameId, "game_ended_early", { finalStatus });

    const snapshot = await loadGameSnapshot(tx, gameId);
    return serializeAdminGameState(snapshot, now);
  });
}
