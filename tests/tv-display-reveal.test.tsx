import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TvStage } from "@/components/tv-display/tv-stage";
import type { GamePhase } from "@/lib/db/schema";
import type {
  PlayerLeaderboardEntry,
  PublicGameState,
} from "@/lib/game-engine/serializer";
import { DEFAULT_TIPSY_MODE } from "@/lib/tipsy";

const SAMPLE_LEADERBOARD: PlayerLeaderboardEntry[] = [
  {
    id: "gp-1",
    displayName: "Maya",
    playingOrder: 1,
    isActive: true,
    totalScore: 20,
    drinksAssigned: 0,
    rank: 1,
    correctCount: 1,
    incorrectCount: 0,
    stealsSucceeded: 0,
    stealsFailed: 0,
    pointsByRound: { 1: 20 },
  },
  {
    id: "gp-2",
    displayName: "Leo",
    playingOrder: 2,
    isActive: true,
    totalScore: 15,
    drinksAssigned: 2,
    rank: 2,
    correctCount: 0,
    incorrectCount: 1,
    stealsSucceeded: 1,
    stealsFailed: 0,
    pointsByRound: { 1: 15 },
  },
];

function makePublicState(overrides: {
  phase: GamePhase;
  isWordRevealed?: boolean;
  spelling?: string | null;
  revealedHints?: string[];
  hintsUsed?: number;
  status?: PublicGameState["status"];
}): PublicGameState {
  const revealed = overrides.isWordRevealed ?? false;
  const hintsUsed = overrides.hintsUsed ?? 0;

  return {
    gameId: "00000000-0000-0000-0000-000000000001",
    roomCode: "BEE789",
    status: overrides.status ?? "active",
    phase: overrides.phase,
    stateVersion: 7,
    currentRound: overrides.phase === "lobby" ? 0 : 1,
    totalRounds: 10,
    lobbyPlayers: [
      { id: "gp-1", displayName: "Maya", playingOrder: 1, isActive: true },
      { id: "gp-2", displayName: "Leo", playingOrder: 2, isActive: true },
    ],
    currentPlayer:
      overrides.phase === "lobby"
        ? null
        : { id: "gp-1", displayName: "Maya", playingOrder: 1 },
    currentTurn:
      overrides.phase === "lobby" || overrides.phase === "player_announcement"
        ? null
        : {
            id: "turn-1",
            roundNumber: 1,
            turnStatus: "active",
            difficulty: "hard",
            category: "Music",
            definition: "A wooden percussion instrument played with mallets.",
            exampleSentence: revealed
              ? "Maya played the xylophone solo."
              : "Maya played the ______ solo.",
            revealedHints: overrides.revealedHints ?? [],
            hintsUsed,
            isWordRevealed: revealed,
            spelling: overrides.spelling !== undefined ? overrides.spelling : revealed ? "Xylophone" : null,
            pronunciationPayload: "zy-lo-fone",
            pronunciationCount: 2,
            answerResult: overrides.phase === "turn_judged" ? "correct" : null,
            pointsAwarded: overrides.phase === "turn_judged" ? 30 : 0,
          },
    currentSteal:
      overrides.phase === "steal_window" ||
      overrides.phase === "steal_active" ||
      overrides.phase === "steal_judged"
        ? {
            id: "steal-1",
            originalTurnId: "turn-1",
            volunteerPlayerId:
              overrides.phase === "steal_window" ? null : "gp-2",
            volunteerPlayerName:
              overrides.phase === "steal_window" ? null : "Leo",
            status:
              overrides.phase === "steal_window"
                ? "window_open"
                : overrides.phase === "steal_active"
                  ? "active"
                  : "completed",
            result: overrides.phase === "steal_judged" ? "correct" : null,
            pointsAwarded: overrides.phase === "steal_judged" ? 15 : 0,
            timerStartedAt:
              overrides.phase === "steal_active"
                ? "2026-12-08T12:00:00.000Z"
                : null,
            timerEndsAt:
              overrides.phase === "steal_active"
                ? "2026-12-08T12:00:20.000Z"
                : null,
            drinkAssignedToPlayerId: null,
            drinkAssignedToPlayerName: null,
            drinkAssignmentSkipped: false,
          }
        : null,
    timer: {
      startedAt: "2026-12-08T12:00:00.000Z",
      endsAt: "2026-12-08T12:00:45.000Z",
      remainingSeconds: 30,
      isPaused: overrides.status === "paused",
      isExpired: false,
    },
    speechSettings: {
      rate: 0.95,
      voiceUri: null,
    },
    tipsyMode: DEFAULT_TIPSY_MODE,
    activeDrinkCallout: null,
    topThreeLeaderboard: SAMPLE_LEADERBOARD,
    fullLeaderboard:
      overrides.phase === "round_results" ||
      overrides.phase === "tie_breaker" ||
      overrides.phase === "final_results"
        ? SAMPLE_LEADERBOARD
        : null,
    tieBreaker: {
      active: overrides.phase === "tie_breaker",
      playerIds: overrides.phase === "tie_breaker" ? ["gp-1", "gp-2"] : [],
      playerNames: overrides.phase === "tie_breaker" ? ["Maya", "Leo"] : [],
    },
    remainingWordsCount: 18,
  };
}

describe("TV display hidden-word DOM safety & 12 display states", () => {
  const hiddenPhases: GamePhase[] = [
    "lobby",
    "player_announcement",
    "turn_ready",
    "turn_active",
    "turn_judged",
    "steal_window",
    "steal_active",
    "steal_judged",
  ];

  it("never renders spelling or pronunciationPayload in the DOM when isWordRevealed is false", () => {
    for (const phase of hiddenPhases) {
      const html = renderToStaticMarkup(
        <TvStage
          state={makePublicState({
            phase,
            isWordRevealed: false,
            spelling: "Xylophone",
            revealedHints: phase === "turn_active" ? ["Starts with X"] : [],
            hintsUsed: phase === "turn_active" ? 1 : 0,
          })}
          audioUnlocked
          ttsAvailable
          isSpeaking={false}
        />,
      );

      expect(html.toLowerCase()).not.toContain("xylophone");
      expect(html.toLowerCase()).not.toContain("zy-lo-fone");
    }

    // Defense-in-depth: even if phase === "word_revealed" while isWordRevealed === false, do not render spelling.
    const unrevealedGuardHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "word_revealed",
          isWordRevealed: false,
          spelling: "Xylophone",
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(unrevealedGuardHtml.toLowerCase()).not.toContain("xylophone");
  });

  it("renders lobby audio unlock gate, revealed hints, steal details, and answer reveal accurately", () => {
    const lobbyHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({ phase: "lobby" })}
        audioUnlocked={false}
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(lobbyHtml).toContain("BEE789");
    expect(lobbyHtml).toContain("Click to Enable Audio / Ready TV");
    expect(lobbyHtml).toContain("Maya");
    expect(lobbyHtml).toContain("Leo");

    const hintHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "turn_active",
          isWordRevealed: false,
          revealedHints: ["Starts with X"],
          hintsUsed: 1,
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking
      />,
    );
    expect(hintHtml).toContain("Starts with X");
    expect(hintHtml).toContain("aria-label=\"Word hidden\"");
    expect(hintHtml).toContain("bg-tb-navy");
    expect(hintHtml).not.toContain("bg-tb-navy/20");
    expect(hintHtml).not.toContain(">—<");
    expect(hintHtml).toContain("Definition");
    expect(hintHtml).toContain("wooden percussion instrument");
    expect(hintHtml).toContain("Maya played the ______ solo.");
    expect(hintHtml).toContain("Pronouncing word...");

    const readyHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "turn_ready",
          isWordRevealed: false,
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(readyHtml).toContain("Timer will start when the host is ready.");
    expect(readyHtml.indexOf("Timer will start when the host is ready.")).toBeGreaterThan(
      readyHtml.indexOf("Pronunciation ready"),
    );

    const stealWindowHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "steal_window",
          isWordRevealed: false,
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(stealWindowHtml).toContain("STEAL OPEN!");
    expect(stealWindowHtml).toContain("tb-steal-pulse-card");
    expect(stealWindowHtml).not.toContain("Volunteer Window");

    const stealHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "steal_active",
          isWordRevealed: false,
          revealedHints: ["Starts with X"],
          hintsUsed: 1,
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(stealHtml).toContain("Steal Attempt");
    expect(stealHtml).toContain("Leo");
    expect(stealHtml).toContain("Starts with X");

    const revealHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({
          phase: "word_revealed",
          isWordRevealed: true,
          spelling: "Xylophone",
        })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(revealHtml).toContain("Xylophone");
    expect(revealHtml).toContain("wooden percussion instrument");
    expect(revealHtml).toContain("Maya played the xylophone solo.");
  });

  it("renders round results, tie-breaker, final results podium, and pause banner", () => {
    const roundHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({ phase: "round_results", status: "paused" })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(roundHtml).toContain("Round 1 of 10 Standings");
    expect(roundHtml).toContain("Game Paused");

    const tieHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({ phase: "tie_breaker" })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(tieHtml).toContain("Sudden-Death Tie-Breaker!");
    expect(tieHtml).toContain("Maya vs. Leo");

    const finalHtml = renderToStaticMarkup(
      <TvStage
        state={makePublicState({ phase: "final_results" })}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(finalHtml).toContain("Spelling Champion");
    expect(finalHtml).toContain("View Full Breakdown");
  });
});
