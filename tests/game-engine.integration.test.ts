import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeDb, getDb } from "@/lib/db";
import {
  gamePlayers,
  games,
  gameWords,
  players,
  scoreEvents,
  stealAttempts,
  turns,
  wordPacks,
} from "@/lib/db/schema";
import {
  advanceAfterTurn,
  advanceToNextRound,
  beginTurn,
  createGame,
  GameEngineError,
  getAdminGameState,
  getGameResults,
  getPublicGameStateByRoomCode,
  judgeSteal,
  judgeTurn,
  listGameHistory,
  openStealWindow,
  pauseGame,
  replayPronunciation,
  resolveTieBreaker,
  resumeGame,
  revealHint,
  revealWord,
  selectStealVolunteer,
  skipWord,
  startGame,
  startTurnTimer,
  togglePlayerActive,
  undoLastAction,
} from "@/lib/game-engine";
import {
  createWordPack,
  deleteWordPack,
  updateWordInPack,
} from "@/lib/imports/word-packs";
import {
  signHostSessionToken,
  verifyHostPin,
  verifyHostSessionToken,
} from "@/lib/security";
import {
  claimAdminPairingToken,
  SecurityError,
  verifyAdminSessionToken,
} from "@/lib/security/admin-sessions";
import type { WordInput } from "@/lib/validation/schemas";

config({ path: ".env.local" });
config({ path: ".env" });

const createdGameIds: string[] = [];
const createdWordPackIds: string[] = [];

function buildSampleWords(
  prefix: string,
  count: number,
  difficulty: "easy" | "medium" | "hard" = "medium",
): WordInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    spelling: `${prefix}Word${idx + 1}`,
    difficulty,
    hintOne: `Hint one for ${prefix} ${idx + 1}`,
    hintTwo: `Hint two for ${prefix} ${idx + 1}`,
    definition: `Definition for ${prefix} word ${idx + 1}`,
    exampleSentence: `Example sentence for ${prefix} ${idx + 1}.`,
    pronunciationText: `${prefix}-word-${idx + 1}`,
    category: "General",
  }));
}

async function cleanupTestData(): Promise<void> {
  const db = getDb();

  if (createdGameIds.length > 0) {
    const linkedPlayers = await db
      .select({ playerId: gamePlayers.playerId })
      .from(gamePlayers)
      .where(inArray(gamePlayers.gameId, createdGameIds));

    const playerIds = linkedPlayers
      .map((p) => p.playerId)
      .filter((id): id is string => Boolean(id));

    await db.delete(games).where(inArray(games.id, createdGameIds));

    if (playerIds.length > 0) {
      await db.delete(players).where(inArray(players.id, playerIds));
    }
  }

  if (createdWordPackIds.length > 0) {
    await db
      .delete(wordPacks)
      .where(inArray(wordPacks.id, createdWordPackIds));
  }
}

beforeAll(() => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set in .env.local for integration tests.");
  }
});

afterAll(async () => {
  try {
    await cleanupTestData();
  } finally {
    await closeDb();
  }
});

describe("TipsyBee Neon + Game Engine integration", () => {
  it("blocks game creation on undersized pool and preserves immutable game_words snapshots", async () => {
    const pack = await createWordPack({
      name: "Integration Snapshot Pack",
      description: "Test pack",
      words: buildSampleWords("Snap", 10, "easy"),
    });
    createdWordPackIds.push(pack.id);

    // 2 players * 6 rounds = 12 required > 10 available -> blocked
    await expect(
      createGame({
        wordPackId: pack.id,
        playerNames: ["Alice", "Bob"],
        settings: { rounds: 6 },
      }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_WORD_POOL" });

    // 2 players * 5 rounds = 10 required -> succeeds with low buffer warning
    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["Alice", "Bob"],
      settings: { rounds: 5, difficulty_mode: "easy" },
    });
    createdGameIds.push(created.state.gameId);
    expect(created.lowBufferWarning).toBe(true);

    // Mutate and delete original reusable word pack; game_words must stay intact.
    const firstPackWord = pack.words[0];
    await updateWordInPack(firstPackWord.id, {
      spelling: "MutatedSpelling",
      definition: "Mutated definition",
    });
    await deleteWordPack(pack.id);

    const db = getDb();
    const snapshotWords = await db
      .select()
      .from(gameWords)
      .where(eq(gameWords.gameId, created.state.gameId));

    expect(snapshotWords).toHaveLength(10);
    expect(snapshotWords.some((w) => w.spelling === "MutatedSpelling")).toBe(
      false,
    );
    expect(snapshotWords.some((w) => w.spelling === "SnapWord1")).toBe(true);
  });

  it("verifies HOST_PIN and enforces single-use QR pairing token exchange", async () => {
    const pack = await createWordPack({
      name: "Security Test Pack",
      description: "",
      words: buildSampleWords("Sec", 10, "easy"),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["Host1", "Host2"],
      settings: { rounds: 5 },
    });
    createdGameIds.push(created.state.gameId);

    if (process.env.HOST_PIN && process.env.HOST_PIN !== "change-me-4-to-8-digits") {
      expect(verifyHostPin(process.env.HOST_PIN)).toBe(true);
      expect(verifyHostPin("wrong-pin-0000")).toBe(false);
      const hostToken = signHostSessionToken(60);
      expect(verifyHostSessionToken(hostToken)).toBe(true);
    }

    const claimed = await claimAdminPairingToken(created.pairingToken);
    expect(claimed.gameId).toBe(created.state.gameId);

    const verified = await verifyAdminSessionToken(
      created.state.gameId,
      claimed.sessionToken,
    );
    expect(verified.valid).toBe(true);

    // Second claim attempt with same single-use pairing token MUST fail.
    await expect(
      claimAdminPairingToken(created.pairingToken),
    ).rejects.toBeInstanceOf(SecurityError);
  });

  it("enforces hidden-word reveal gate, pronunciation count, and state_version concurrency", async () => {
    const pack = await createWordPack({
      name: "Reveal Gate Pack",
      description: "",
      words: buildSampleWords("Gate", 10, "medium"),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["Maya", "Leo"],
      settings: { rounds: 5, difficulty_mode: "medium" },
    });
    createdGameIds.push(created.state.gameId);

    let state = await startGame(created.state.gameId, created.state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    expect(state.currentTurn?.pronunciationCount).toBe(1);
    expect(state.currentTurn?.isWordRevealed).toBe(false);

    // Replay pronunciation increments counter & state_version.
    state = await replayPronunciation(state.gameId, state.stateVersion);
    expect(state.currentTurn?.pronunciationCount).toBe(2);

    // Stale state_version must be rejected with STATE_VERSION_CONFLICT.
    await expect(
      startTurnTimer(state.gameId, state.stateVersion - 1),
    ).rejects.toMatchObject({ code: "STATE_VERSION_CONFLICT" });

    state = await startTurnTimer(state.gameId, state.stateVersion);
    expect(state.phase).toBe("turn_active");

    state = await revealHint(state.gameId, state.stateVersion, 1);
    expect(state.currentTurn?.hintsUsed).toBe(1);

    // Judge Correct -> word MUST remain hidden until explicit revealWord.
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    expect(state.phase).toBe("turn_judged");
    expect(state.currentTurn?.isWordRevealed).toBe(false);
    expect(state.currentTurn?.pointsAwarded).toBe(15); // Medium 75%

    // Public poll before revealWord must keep spelling strictly null.
    const pollBeforeReveal = await getPublicGameStateByRoomCode(state.roomCode);
    expect(pollBeforeReveal.unchanged).toBe(false);
    if (!pollBeforeReveal.unchanged) {
      expect(pollBeforeReveal.state.currentTurn?.isWordRevealed).toBe(false);
      expect(pollBeforeReveal.state.currentTurn?.spelling).toBeNull();
      expect(pollBeforeReveal.state.currentTurn?.revealedHints).toHaveLength(1);
    }

    // Cannot advance before revealWord.
    await expect(
      advanceAfterTurn(state.gameId, state.stateVersion),
    ).rejects.toBeInstanceOf(GameEngineError);

    // Explicit revealWord reveals spelling on public state.
    state = await revealWord(state.gameId, state.stateVersion);
    expect(state.phase).toBe("word_revealed");
    expect(state.currentTurn?.isWordRevealed).toBe(true);

    const pollAfterReveal = await getPublicGameStateByRoomCode(state.roomCode);
    expect(pollAfterReveal.unchanged).toBe(false);
    if (!pollAfterReveal.unchanged) {
      expect(pollAfterReveal.state.currentTurn?.spelling).toBe(
        state.currentTurn?.spelling,
      );
    }

    // Passing current state_version returns lightweight unchanged payload.
    const pollUnchanged = await getPublicGameStateByRoomCode(
      state.roomCode,
      state.stateVersion,
    );
    expect(pollUnchanged).toEqual({
      unchanged: true,
      stateVersion: state.stateVersion,
    });
  });

  it("handles same-word steals with flat 50% scoring regardless of prior hints", async () => {
    const pack = await createWordPack({
      name: "Steal Flow Pack",
      description: "",
      words: buildSampleWords("Steal", 10, "hard"),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["Noah", "Zara"],
      settings: { rounds: 5, difficulty_mode: "hard", steal_window: 10, steal_timer: 20 },
    });
    createdGameIds.push(created.state.gameId);

    let state = await startGame(created.state.gameId, created.state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    const originalPlayerId = state.currentPlayer!.id;
    const originalSpelling = state.currentTurn!.spelling;
    const originalTurnId = state.currentTurn!.id;

    // Reveal BOTH hints on original turn.
    state = await revealHint(state.gameId, state.stateVersion, 1);
    state = await revealHint(state.gameId, state.stateVersion, 2);
    state = await startTurnTimer(state.gameId, state.stateVersion);

    // Incorrect -> holds in turn_judged with word hidden, then host triggers untimed steal_window.
    state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
    expect(state.phase).toBe("turn_judged");
    expect(state.currentTurn?.isWordRevealed).toBe(false);
    expect(state.remainingWordsCount).toBe(9);
    expect(state.players.find((p) => p.id === originalPlayerId)?.drinksAssigned).toBe(0.5);

    state = await openStealWindow(state.gameId, state.stateVersion);
    expect(state.phase).toBe("steal_window");
    expect(state.timer.endsAt).toBeNull();
    expect(state.currentTurn?.isWordRevealed).toBe(false);

    // Original player cannot volunteer to steal their own word.
    await expect(
      selectStealVolunteer(state.gameId, state.stateVersion, originalPlayerId),
    ).rejects.toMatchObject({ code: "INVALID_STEAL_VOLUNTEER" });

    const stealer = state.eligibleStealVolunteers[0];
    state = await selectStealVolunteer(
      state.gameId,
      state.stateVersion,
      stealer.id,
    );
    expect(state.phase).toBe("steal_active");
    expect(state.currentSteal?.originalTurnId).toBe(originalTurnId);
    expect(state.currentTurn?.spelling).toBe(originalSpelling);
    expect(state.remainingWordsCount).toBe(9); // No new word drawn.

    // Correct steal awards flat 50% of Hard (15 pts), word still hidden until revealWord.
    state = await judgeSteal(state.gameId, state.stateVersion, "correct");
    expect(state.phase).toBe("steal_judged");
    expect(state.currentTurn?.isWordRevealed).toBe(false);
    expect(state.currentSteal?.pointsAwarded).toBe(15);

    const db = getDb();
    const [stealRow] = await db
      .select()
      .from(stealAttempts)
      .where(eq(stealAttempts.originalTurnId, originalTurnId));
    expect(stealRow.volunteerPlayerId).toBe(stealer.id);
    expect(stealRow.pointsAwarded).toBe(15);

    state = await revealWord(state.gameId, state.stateVersion);
    expect(state.currentTurn?.isWordRevealed).toBe(true);
    expect(state.players.find((p) => p.id === stealer.id)?.totalScore).toBe(15);
  });

  it("supports timer pause/resume, skipWord, bounded undo with audit reversals, and mid-game player toggle", async () => {
    const pack = await createWordPack({
      name: "Pause Skip Undo Pack",
      description: "",
      words: buildSampleWords("Psu", 15, "easy"),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["P1", "P2", "P3"],
      settings: { rounds: 5, difficulty_mode: "easy", turn_timer: 45 },
    });
    createdGameIds.push(created.state.gameId);

    let state = await startGame(created.state.gameId, created.state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    const firstTurnId = state.currentTurn!.id;
    const firstSpelling = state.currentTurn!.spelling;

    // Skip word -> draws replacement for same player.
    state = await skipWord(state.gameId, state.stateVersion);
    expect(state.phase).toBe("turn_ready");
    expect(state.currentTurn!.id).not.toBe(firstTurnId);
    expect(state.currentTurn!.spelling).not.toBe(firstSpelling);
    expect(state.canUndo).toBe(true);

    // Undo skip -> restores original turn and frees replacement word.
    state = await undoLastAction(state.gameId, state.stateVersion);
    expect(state.phase).toBe("turn_ready");
    expect(state.currentTurn!.id).toBe(firstTurnId);
    expect(state.currentTurn!.spelling).toBe(firstSpelling);
    expect(state.remainingWordsCount).toBe(14);

    // Start timer, pause mid-turn, verify remainingTimeSeconds, then resume.
    const t0 = new Date("2026-12-08T12:00:00.000Z");
    state = await startTurnTimer(state.gameId, state.stateVersion, t0);
    const pauseAt = new Date("2026-12-08T12:00:15.000Z");
    state = await pauseGame(state.gameId, state.stateVersion, pauseAt);
    expect(state.status).toBe("paused");
    expect(state.timer.isPaused).toBe(true);
    expect(state.timer.remainingSeconds).toBe(30);

    // Gameplay actions blocked while paused.
    await expect(
      judgeTurn(state.gameId, state.stateVersion, "correct"),
    ).rejects.toMatchObject({ code: "GAME_PAUSED" });

    const resumeAt = new Date("2026-12-08T12:02:00.000Z");
    state = await resumeGame(state.gameId, state.stateVersion, resumeAt);
    expect(state.status).toBe("active");
    expect(state.timer.isPaused).toBe(false);
    expect(state.timer.endsAt).toBe("2026-12-08T12:02:30.000Z");

    // Judge Correct -> undo creates compensating undo_reversal score_event without deleting history.
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    expect(state.players.find((p) => p.id === state.currentPlayer!.id)?.totalScore).toBe(10);

    state = await undoLastAction(state.gameId, state.stateVersion);
    expect(state.phase).toBe("turn_ready");
    expect(state.players.find((p) => p.id === state.currentPlayer!.id)?.totalScore).toBe(0);

    const db = getDb();
    const events = await db
      .select()
      .from(scoreEvents)
      .where(eq(scoreEvents.turnId, firstTurnId));
    expect(events.map((e) => [e.eventType, e.points])).toEqual([
      ["turn_correct", 10],
      ["undo_reversal", -10],
    ]);

    // Judge Correct again -> revealWord -> undo must be rejected after reveal.
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    expect(state.canUndo).toBe(false);
    await expect(
      undoLastAction(state.gameId, state.stateVersion),
    ).rejects.toMatchObject({ code: "UNDO_NOT_ALLOWED" });

    // Disable P2 mid-game; advancing from P1 should land on P3 cleanly while preserving playingOrder.
    const p2 = state.players.find((p) => p.displayName === "P2")!;
    state = await togglePlayerActive(state.gameId, state.stateVersion, p2.id, false);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);
    expect(state.phase).toBe("player_announcement");
    expect(state.currentPlayer?.displayName).toBe("P3");
    expect(state.players.find((p) => p.id === p2.id)?.playingOrder).toBe(2);
  });

  it("detects first-place tie and resolves sudden-death tie-breaker to final_results", async () => {
    const pack = await createWordPack({
      name: "Tie Breaker Pack",
      description: "",
      words: buildSampleWords("Tie", 12, "easy"),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["TieA", "TieB"],
      settings: { rounds: 5, difficulty_mode: "easy" },
    });
    createdGameIds.push(created.state.gameId);

    // Start game and advance directly to final scheduled round (Round 5) to test tie-breaker detection cleanly.
    let state = await startGame(created.state.gameId, created.state.stateVersion);
    const db = getDb();
    await db
      .update(games)
      .set({ currentRound: 5 })
      .where(eq(games.id, state.gameId));

    // Round 5: both TieA and TieB answer correctly (10 pts each).
    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);

    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);
    expect(state.phase).toBe("round_results");

    state = await advanceToNextRound(state.gameId, state.stateVersion);
    expect(state.phase).toBe("tie_breaker");
    expect(state.tieBreaker.active).toBe(true);
    expect(state.tieBreaker.playerNames).toEqual(["TieA", "TieB"]);

    // Start sudden death (Round 6): TieA scores, TieB misses (no steal) -> TieA wins.
    state = await resolveTieBreaker(
      state.gameId,
      state.stateVersion,
      "sudden_death",
    );
    expect(state.phase).toBe("player_announcement");
    expect(state.currentRound).toBe(6);

    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);

    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
    // Skip steal for TieB's missed word so TieA stays sole leader.
    const { skipSteal } = await import("@/lib/game-engine");
    state = await skipSteal(state.gameId, state.stateVersion);
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);
    expect(state.phase).toBe("round_results");

    state = await advanceToNextRound(state.gameId, state.stateVersion);
    expect(state.status).toBe("completed");
    expect(state.phase).toBe("final_results");

    const results = await getGameResults(state.gameId);
    expect(results.winners.map((w) => w.displayName)).toEqual(["TieA"]);

    const history = await listGameHistory();
    const entry = history.find((h) => h.gameId === state.gameId);
    expect(entry?.status).toBe("completed");
    expect(entry?.winnerNames).toEqual(["TieA"]);

    const refreshedAdmin = await getAdminGameState(state.gameId);
    expect(refreshedAdmin.phase).toBe("final_results");

    // Verify turns rows exist cleanly.
    const gameTurns = await db
      .select()
      .from(turns)
      .where(eq(turns.gameId, state.gameId));
    expect(gameTurns).toHaveLength(4);
  });
});
