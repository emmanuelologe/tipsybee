import { describe, expect, it } from "vitest";

import {
  serializePublicGameState,
  type GameSnapshot,
} from "@/lib/game-engine/serializer";

function buildSnapshot(overrides: {
  isWordRevealed: boolean;
  hintsUsed: number;
  phase?: GameSnapshot["game"]["phase"];
}): GameSnapshot {
  const now = new Date("2026-12-08T12:00:00.000Z");

  return {
    game: {
      id: "game-1",
      roomCode: "BEE123",
      status: "active",
      phase: overrides.phase ?? "turn_judged",
      stateVersion: 5,
      currentRound: 1,
      currentPlayerId: "gp-1",
      currentTurnId: "turn-1",
      timerStartedAt: null,
      timerEndsAt: null,
      pausedAt: null,
      remainingTimeSeconds: null,
      settings: {
        rounds: 10,
        turn_timer: 45,
        steal_window: 10,
        steal_timer: 20,
        difficulty_mode: "mixed",
        scoring_config: { easy: 10, medium: 20, hard: 30 },
        speech_rate: 0.95,
        voice_uri: null,
      },
      createdAt: now,
      completedAt: null,
    },
    players: [
      {
        id: "gp-1",
        gameId: "game-1",
        playerId: "p-1",
        displayNameSnapshot: "Maya",
        playingOrder: 1,
        isActive: true,
        totalScore: 8,
        drinksAssigned: "0.0",
        createdAt: now,
      },
      {
        id: "gp-2",
        gameId: "game-1",
        playerId: "p-2",
        displayNameSnapshot: "Leo",
        playingOrder: 2,
        isActive: true,
        totalScore: 0,
        drinksAssigned: "0.0",
        createdAt: now,
      },
    ],
    words: [
      {
        id: "gw-1",
        gameId: "game-1",
        originalWordId: null,
        spelling: "Chrysalis",
        difficulty: "hard",
        hintOne: "Starts with Ch",
        hintTwo: "Butterfly pupa",
        definition: "A quiescent insect pupa.",
        exampleSentence: "A butterfly emerged from the chrysalis.",
        pronunciationText: "kris-uh-lis",
        category: "Nature",
        status: "used",
        usedAt: now,
      },
      {
        id: "gw-2",
        gameId: "game-1",
        originalWordId: null,
        spelling: "SecretFutureWord",
        difficulty: "easy",
        hintOne: "Hidden",
        hintTwo: "Hidden 2",
        definition: "Should never leak to public state",
        exampleSentence: null,
        pronunciationText: null,
        category: null,
        status: "available",
        usedAt: null,
      },
    ],
    turns: [
      {
        id: "turn-1",
        gameId: "game-1",
        playerId: "gp-1",
        gameWordId: "gw-1",
        roundNumber: 1,
        turnStatus: "completed",
        isWordRevealed: overrides.isWordRevealed,
        pronunciationCount: 2,
        startedAt: now,
        endedAt: now,
        answerResult: "correct",
        hintsUsed: overrides.hintsUsed,
        pointsAwarded: 23,
      },
    ],
    steals: [],
    scoreEvents: [],
    latestUndoableEvent: null,
  };
}

describe("public TV payload sanitizer", () => {
  it("never exposes spelling or unrevealed hints while server-masking exampleSentence when isWordRevealed is false", () => {
    const publicState = serializePublicGameState(
      buildSnapshot({ isWordRevealed: false, hintsUsed: 1 }),
    );

    expect(publicState.currentTurn?.isWordRevealed).toBe(false);
    expect(publicState.currentTurn?.spelling).toBeNull();
    expect(publicState.currentTurn?.definition).toBe("A quiescent insect pupa.");
    expect(publicState.currentTurn?.exampleSentence).toBe(
      "A butterfly emerged from the ______.",
    );
    expect(publicState.currentTurn?.revealedHints).toEqual(["Starts with Ch"]);
    expect(publicState.currentTurn?.pronunciationPayload).toBe("kris-uh-lis");
    expect(publicState.fullLeaderboard).toBeNull();

    const serializedJson = JSON.stringify(publicState);
    expect(serializedJson).not.toContain("SecretFutureWord");
    expect(serializedJson).not.toContain("Butterfly pupa");
    expect(serializedJson).not.toContain("Chrysalis");
    expect(serializedJson).not.toContain("chrysalis");
    expect(serializedJson).toContain("quiescent insect pupa");
  });

  it("exposes spelling and unmasked exampleSentence once isWordRevealed is true", () => {
    const publicState = serializePublicGameState(
      buildSnapshot({
        isWordRevealed: true,
        hintsUsed: 2,
        phase: "word_revealed",
      }),
    );

    expect(publicState.currentTurn?.isWordRevealed).toBe(true);
    expect(publicState.currentTurn?.spelling).toBe("Chrysalis");
    expect(publicState.currentTurn?.definition).toBe("A quiescent insect pupa.");
    expect(publicState.currentTurn?.exampleSentence).toBe(
      "A butterfly emerged from the chrysalis.",
    );
    expect(publicState.currentTurn?.revealedHints).toEqual([
      "Starts with Ch",
      "Butterfly pupa",
    ]);
  });
});
