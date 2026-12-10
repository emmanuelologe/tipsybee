import React from "react";
import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { GET as getPronunciation } from "@/app/api/pronunciation/route";
import { POST as postWordPacks } from "@/app/api/word-packs/route";
import { DELETE as deleteWordPackById } from "@/app/api/word-packs/[packId]/route";
import { POST as postWordsToPack } from "@/app/api/word-packs/[packId]/words/route";
import { CompactLeaderboard } from "@/components/tv-display/compact-leaderboard";
import { ResultsPodium } from "@/components/tv-display/results-podium";
import { TvStage } from "@/components/tv-display/tv-stage";
import { closeDb, getDb } from "@/lib/db";
import {
  gamePlayers,
  games,
  gameWords,
  players,
  scoreEvents,
  wordPacks,
} from "@/lib/db/schema";
import {
  advanceAfterTurn,
  advanceToNextRound,
  beginTurn,
  createGame,
  getGameResults,
  getPublicGameStateByRoomCode,
  judgeSteal,
  judgeTurn,
  listGameHistory,
  openStealWindow,
  pauseGame,
  resolveTieBreaker,
  resumeGame,
  revealHint,
  revealWord,
  selectStealVolunteer,
  skipSteal,
  skipWord,
  startGame,
  startTurnTimer,
  undoLastAction,
} from "@/lib/game-engine";
import type {
  PlayerLeaderboardEntry,
  PublicGameState,
} from "@/lib/game-engine/serializer";
import { createWordPack } from "@/lib/imports/word-packs";
import { clearDictionaryAudioCache } from "@/lib/pronunciation/dictionary";
import { DEFAULT_TIPSY_MODE } from "@/lib/tipsy";
import type { WordInput } from "@/lib/validation/schemas";

config({ path: ".env.local" });
config({ path: ".env" });

const createdGameIds: string[] = [];
const createdWordPackIds: string[] = [];

function buildMixedPackWords(): WordInput[] {
  const words: WordInput[] = [];

  for (let i = 1; i <= 10; i++) {
    words.push({
      spelling: `EasyPhaseSix${i}`,
      difficulty: "easy",
      hintOne: `Easy hint 1 #${i}`,
      hintTwo: `Easy hint 2 #${i}`,
      definition: `Easy definition for word ${i}`,
      exampleSentence: `Easy sentence ${i}.`,
      pronunciationText: `easy-phase-six-${i}`,
      category: "EasyCat",
    });
  }

  for (let i = 1; i <= 10; i++) {
    words.push({
      spelling: `MediumPhaseSix${i}`,
      difficulty: "medium",
      hintOne: `Medium hint 1 #${i}`,
      hintTwo: `Medium hint 2 #${i}`,
      definition: `Medium definition for word ${i}`,
      exampleSentence: `Medium sentence ${i}.`,
      pronunciationText: `medium-phase-six-${i}`,
      category: "MediumCat",
    });
  }

  for (let i = 1; i <= 8; i++) {
    words.push({
      spelling: `HardPhaseSix${i}`,
      difficulty: "hard",
      hintOne: `Hard hint 1 #${i}`,
      hintTwo: `Hard hint 2 #${i}`,
      definition: `Hard definition for word ${i}`,
      exampleSentence: `Hard sentence ${i}.`,
      pronunciationText: `hard-phase-six-${i}`,
      category: "HardCat",
    });
  }

  return words;
}

const PHASE6_PACK_NAMES = [
  "Phase 6 Full 10-Round Pack",
  "Shared Winner Pack",
  "Pronunciation Route Pack",
];

const PHASE6_SENTINEL_WORDS = [
  "EasyPhaseSix1",
  "SharedTieWord1",
  "serendipityphase1",
];

async function cleanupPhase6Data(): Promise<void> {
  const db = getDb();

  const matchingPacks = await db
    .select({ id: wordPacks.id })
    .from(wordPacks)
    .where(inArray(wordPacks.name, PHASE6_PACK_NAMES));

  const allPackIds = Array.from(
    new Set([...createdWordPackIds, ...matchingPacks.map((p) => p.id)]),
  );

  const orphanGames = await db
    .select({ gameId: gameWords.gameId })
    .from(gameWords)
    .where(inArray(gameWords.spelling, PHASE6_SENTINEL_WORDS));

  const allGameIds = Array.from(
    new Set([...createdGameIds, ...orphanGames.map((g) => g.gameId)]),
  );

  if (allGameIds.length > 0) {
    const linkedPlayers = await db
      .select({ playerId: gamePlayers.playerId })
      .from(gamePlayers)
      .where(inArray(gamePlayers.gameId, allGameIds));

    const playerIds = linkedPlayers
      .map((p) => p.playerId)
      .filter((id): id is string => Boolean(id));

    await db.delete(games).where(inArray(games.id, allGameIds));

    if (playerIds.length > 0) {
      await db.delete(players).where(inArray(players.id, playerIds));
    }
  }

  if (allPackIds.length > 0) {
    await db.delete(wordPacks).where(inArray(wordPacks.id, allPackIds));
  }
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set in .env.local.");
  }
  if (
    !process.env.HOST_PIN ||
    process.env.HOST_PIN === "change-me-4-to-8-digits"
  ) {
    process.env.HOST_PIN = "2468";
  }
  try {
    await cleanupPhase6Data();
  } catch {
    // Ignore transient cold-start cleanup blips before suite runs.
  }
});

afterAll(async () => {
  try {
    await cleanupPhase6Data();
  } finally {
    await closeDb();
  }
});

describe("Phase 6 v1.0 release end-to-end verification", () => {
  it(
    "completes a full 10-round mixed-difficulty game with scoring audit, results, and history persistence",
    async () => {
      const pack = await createWordPack({
        name: "Phase 6 Full 10-Round Pack",
        description: "28 words across easy, medium, and hard",
        words: buildMixedPackWords(),
      });
      createdWordPackIds.push(pack.id);

      const created = await createGame({
        wordPackId: pack.id,
        playerNames: ["Alice", "Bob"],
        settings: {
          rounds: 10,
          difficulty_mode: "mixed",
          turn_timer: 45,
          steal_window: 10,
          steal_timer: 20,
        },
      });
      createdGameIds.push(created.state.gameId);

      const aliceId = created.state.players.find(
        (p) => p.displayName === "Alice",
      )!.id;

      let state = await startGame(
        created.state.gameId,
        created.state.stateVersion,
      );

      // Helper for standard clean turn: beginTurn -> assert expected tier & optional hidden public state -> judge -> reveal -> advance
      async function playStandardTurn(options: {
        expectedRound: number;
        expectedTier: "easy" | "medium" | "hard";
        hints?: 0 | 1 | 2;
        result: "correct" | "incorrect";
        stealAction?: "alice_steals" | "skip";
        checkPublicState?: boolean;
      }) {
        state = await beginTurn(state.gameId, state.stateVersion);
        expect(state.currentRound).toBe(options.expectedRound);
        expect(state.currentTurn?.difficulty).toBe(options.expectedTier);
        expect(state.currentTurn?.isWordRevealed).toBe(false);

        if ((options.hints ?? 0) >= 1) {
          state = await revealHint(state.gameId, state.stateVersion, 1);
        }
        if ((options.hints ?? 0) >= 2) {
          state = await revealHint(state.gameId, state.stateVersion, 2);
        }

        if (options.checkPublicState) {
          // Public poll before reveal must keep spelling strictly null, expose definition, and mask exampleSentence.
          const publicBefore = await getPublicGameStateByRoomCode(state.roomCode);
          expect(publicBefore.unchanged).toBe(false);
          if (!publicBefore.unchanged) {
            expect(publicBefore.state.currentTurn?.spelling).toBeNull();
            expect(publicBefore.state.currentTurn?.isWordRevealed).toBe(false);
            expect(publicBefore.state.currentTurn?.definition).toBeTruthy();
            expect(
              "exampleSentence" in (publicBefore.state.currentTurn ?? {}),
            ).toBe(true);
          }
        }

        state = await judgeTurn(state.gameId, state.stateVersion, options.result);

        if (options.result === "incorrect") {
          if (options.stealAction === "alice_steals") {
            state = await openStealWindow(state.gameId, state.stateVersion);
            state = await selectStealVolunteer(
              state.gameId,
              state.stateVersion,
              aliceId,
            );
            state = await judgeSteal(state.gameId, state.stateVersion, "correct");
          } else {
            state = await skipSteal(state.gameId, state.stateVersion);
          }
        }

        // Still hidden until explicit revealWord.
        expect(state.currentTurn?.isWordRevealed).toBe(false);
        state = await revealWord(state.gameId, state.stateVersion);
        expect(state.phase).toBe("word_revealed");
        expect(state.currentTurn?.isWordRevealed).toBe(true);

        state = await advanceAfterTurn(state.gameId, state.stateVersion);
      }

      // Round 1 (Easy):
      // Turn 1 (Alice): test skipWord -> judge -> undoLastAction -> re-judge -> reveal -> blocked undo
      state = await beginTurn(state.gameId, state.stateVersion);
      expect(state.currentTurn?.difficulty).toBe("easy");
      const skippedSpelling = state.currentTurn?.spelling;
      state = await skipWord(state.gameId, state.stateVersion);
      expect(state.currentTurn?.difficulty).toBe("easy");
      expect(state.currentTurn?.spelling).not.toBe(skippedSpelling);

      state = await judgeTurn(state.gameId, state.stateVersion, "correct");
      expect(state.currentTurn?.pointsAwarded).toBe(10);
      state = await undoLastAction(state.gameId, state.stateVersion);
      expect(state.phase).toBe("turn_ready");
      expect(state.players.find((p) => p.id === aliceId)?.totalScore).toBe(0);

      state = await judgeTurn(state.gameId, state.stateVersion, "correct");
      state = await revealWord(state.gameId, state.stateVersion);
      await expect(
        undoLastAction(state.gameId, state.stateVersion),
      ).rejects.toMatchObject({ code: "UNDO_NOT_ALLOWED" });
      state = await advanceAfterTurn(state.gameId, state.stateVersion);

      // Turn 2 (Bob): test timer pause/resume + 1 hint (+8 Easy)
      state = await beginTurn(state.gameId, state.stateVersion);
      expect(state.currentTurn?.difficulty).toBe("easy");
      const pauseBase = new Date();
      state = await startTurnTimer(state.gameId, state.stateVersion, pauseBase);
      state = await pauseGame(
        state.gameId,
        state.stateVersion,
        new Date(pauseBase.getTime() + 10_000),
      );
      expect(state.timer.remainingSeconds).toBe(35);
      state = await resumeGame(
        state.gameId,
        state.stateVersion,
        new Date(pauseBase.getTime() + 20_000),
      );
      state = await revealHint(state.gameId, state.stateVersion, 1);
      state = await judgeTurn(state.gameId, state.stateVersion, "correct");
      expect(state.currentTurn?.pointsAwarded).toBe(8);
      state = await revealWord(state.gameId, state.stateVersion);
      state = await advanceAfterTurn(state.gameId, state.stateVersion);
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 2 (Easy): Alice 2 hints (+5), Bob 2 hints miss -> Alice steals (+5 flat)
      await playStandardTurn({
        expectedRound: 2,
        expectedTier: "easy",
        hints: 2,
        result: "correct",
        checkPublicState: true,
      });
      await playStandardTurn({
        expectedRound: 2,
        expectedTier: "easy",
        hints: 2,
        result: "incorrect",
        stealAction: "alice_steals",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 3 (Easy): Alice miss (skipSteal = 0), Bob clean (+10)
      await playStandardTurn({
        expectedRound: 3,
        expectedTier: "easy",
        result: "incorrect",
        stealAction: "skip",
      });
      await playStandardTurn({
        expectedRound: 3,
        expectedTier: "easy",
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 4 (Medium): Alice clean (+20), Bob 1 hint (+15)
      await playStandardTurn({
        expectedRound: 4,
        expectedTier: "medium",
        result: "correct",
        checkPublicState: true,
      });
      await playStandardTurn({
        expectedRound: 4,
        expectedTier: "medium",
        hints: 1,
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 5 (Medium): Alice 2 hints (+10), Bob clean (+20)
      await playStandardTurn({
        expectedRound: 5,
        expectedTier: "medium",
        hints: 2,
        result: "correct",
      });
      await playStandardTurn({
        expectedRound: 5,
        expectedTier: "medium",
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 6 (Medium): Alice clean (+20), Bob clean (+20)
      await playStandardTurn({
        expectedRound: 6,
        expectedTier: "medium",
        result: "correct",
      });
      await playStandardTurn({
        expectedRound: 6,
        expectedTier: "medium",
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 7 (Medium): Alice clean (+20), Bob miss (skip = 0)
      await playStandardTurn({
        expectedRound: 7,
        expectedTier: "medium",
        result: "correct",
      });
      await playStandardTurn({
        expectedRound: 7,
        expectedTier: "medium",
        result: "incorrect",
        stealAction: "skip",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 8 (Hard): Alice clean (+30), Bob 1 hint (+23 rounded up)
      await playStandardTurn({
        expectedRound: 8,
        expectedTier: "hard",
        result: "correct",
        checkPublicState: true,
      });
      await playStandardTurn({
        expectedRound: 8,
        expectedTier: "hard",
        hints: 1,
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 9 (Hard): Alice 2 hints (+15), Bob clean (+30)
      await playStandardTurn({
        expectedRound: 9,
        expectedTier: "hard",
        hints: 2,
        result: "correct",
      });
      await playStandardTurn({
        expectedRound: 9,
        expectedTier: "hard",
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      // Round 10 (Hard): Alice clean (+30), Bob clean (+30) -> final_results
      await playStandardTurn({
        expectedRound: 10,
        expectedTier: "hard",
        result: "correct",
      });
      await playStandardTurn({
        expectedRound: 10,
        expectedTier: "hard",
        result: "correct",
      });
      expect(state.phase).toBe("round_results");
      state = await advanceToNextRound(state.gameId, state.stateVersion);

      expect(state.status).toBe("completed");
      expect(state.phase).toBe("final_results");
      expect(state.currentRound).toBe(10);

      const finalAlice = state.players.find((p) => p.displayName === "Alice")!;
      const finalBob = state.players.find((p) => p.displayName === "Bob")!;
      expect(finalAlice.totalScore).toBe(165);
      expect(finalBob.totalScore).toBe(156);

      // Audit score_events sum equals game_players.totalScore for both players
      const db = getDb();
      const events = await db
        .select()
        .from(scoreEvents)
        .where(eq(scoreEvents.gameId, state.gameId));
      const sumByPlayer = new Map<string, number>();
      for (const ev of events) {
        sumByPlayer.set(
          ev.playerId,
          (sumByPlayer.get(ev.playerId) ?? 0) + ev.points,
        );
      }
      expect(sumByPlayer.get(finalAlice.id)).toBe(165);
      expect(sumByPlayer.get(finalBob.id)).toBe(156);
      expect(events.some((e) => e.eventType === "undo_reversal")).toBe(true);

      // Verify /results/[gameId] report and /history persistence
      const results = await getGameResults(state.gameId);
      expect(results.status).toBe("completed");
      expect(results.totalRounds).toBe(10);
      expect(results.winners.map((w) => w.displayName)).toEqual(["Alice"]);
      expect(results.leaderboard[0]?.pointsByRound[10]).toBe(30);

      const history = await listGameHistory();
      const historyEntry = history.find((h) => h.gameId === state.gameId);
      expect(historyEntry?.status).toBe("completed");
      expect(historyEntry?.totalRounds).toBe(10);
      expect(historyEntry?.playerCount).toBe(2);
      expect(historyEntry?.winnerNames).toEqual(["Alice"]);
    },
    960_000,
  );

  it("resolves 1st-place tie with shared_winner decision and crowns multiple champions", async () => {
    const pack = await createWordPack({
      name: "Shared Winner Pack",
      description: "",
      words: Array.from({ length: 12 }, (_, idx) => ({
        spelling: `SharedTieWord${idx + 1}`,
        difficulty: "easy",
        hintOne: `H1 ${idx + 1}`,
        hintTwo: `H2 ${idx + 1}`,
        definition: `Def ${idx + 1}`,
        exampleSentence: null,
        pronunciationText: null,
        category: "Tie",
      })),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["SharedA", "SharedB"],
      settings: { rounds: 5, difficulty_mode: "easy" },
    });
    createdGameIds.push(created.state.gameId);

    let state = await startGame(created.state.gameId, created.state.stateVersion);
    const db = getDb();
    await db
      .update(games)
      .set({ currentRound: 5 })
      .where(eq(games.id, state.gameId));

    // Both players earn 10 pts in final round
    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);

    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "correct");
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);

    state = await advanceToNextRound(state.gameId, state.stateVersion);
    expect(state.phase).toBe("tie_breaker");

    state = await resolveTieBreaker(
      state.gameId,
      state.stateVersion,
      "shared_winner",
    );
    expect(state.phase).toBe("final_results");
    expect(state.status).toBe("completed");

    const results = await getGameResults(state.gameId);
    expect(results.winners.map((w) => w.displayName)).toEqual([
      "SharedA",
      "SharedB",
    ]);
    expect(results.leaderboard.every((entry) => entry.rank === 1)).toBe(true);
  });

  it("validates GET /api/pronunciation with word hits, misses, invalid queries, and private turnId lookup", async () => {
    clearDictionaryAudioCache();

    // Invalid missing query params -> 400
    const badReq = new NextRequest("http://localhost:3000/api/pronunciation");
    const badRes = await getPronunciation(badReq);
    expect(badRes.status).toBe(400);

    // Create a real turn in Neon first (before stubbing global fetch)
    const pack = await createWordPack({
      name: "Pronunciation Route Pack",
      description: "",
      words: Array.from({ length: 10 }, (_, idx) => ({
        spelling: `serendipityphase${idx + 1}`,
        difficulty: "medium",
        hintOne: "Happy accident",
        hintTwo: "Starts with S",
        definition: "A fortunate discovery",
        exampleSentence: null,
        pronunciationText: "ser-en-dip-i-ty",
        category: "Vocab",
      })),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["VoiceOne", "VoiceTwo"],
      settings: { rounds: 5, difficulty_mode: "medium" },
    });
    createdGameIds.push(created.state.gameId);

    let state = await startGame(created.state.gameId, created.state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    const turnId = state.currentTurn!.id;
    const turnSpelling = state.currentTurn!.spelling;

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith("/ubiquitoustestword")) {
          return new Response(
            JSON.stringify([
              {
                word: "ubiquitoustestword",
                phonetics: [
                  {
                    audio:
                      "https://api.dictionaryapi.dev/media/pronunciations/en/ubiquitous-us.mp3",
                  },
                ],
              },
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.endsWith(`/${turnSpelling.toLowerCase()}`)) {
          return new Response(
            JSON.stringify([
              {
                word: turnSpelling,
                phonetics: [
                  {
                    audio:
                      "https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-uk.mp3",
                  },
                ],
              },
            ]),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response("Not Found", { status: 404 });
      }) as typeof fetch;

      const hitRes = await getPronunciation(
        new NextRequest(
          "http://localhost:3000/api/pronunciation?word=ubiquitoustestword",
        ),
      );
      expect(hitRes.status).toBe(200);
      expect(await hitRes.json()).toEqual({
        audioUrl:
          "https://api.dictionaryapi.dev/media/pronunciations/en/ubiquitous-us.mp3",
      });

      const missRes = await getPronunciation(
        new NextRequest(
          "http://localhost:3000/api/pronunciation?word=missingdictionarywordxyz",
        ),
      );
      expect(missRes.status).toBe(200);
      expect(await missRes.json()).toEqual({ audioUrl: null });

      const turnRes = await getPronunciation(
        new NextRequest(
          `http://localhost:3000/api/pronunciation?turnId=${encodeURIComponent(turnId)}`,
        ),
      );
      expect(turnRes.status).toBe(200);
      const turnJsonText = await turnRes.text();
      expect(JSON.parse(turnJsonText)).toEqual({
        audioUrl:
          "https://api.dictionaryapi.dev/media/pronunciations/en/serendipity-uk.mp3",
      });
      // Route must NEVER leak the word spelling in its JSON payload
      expect(turnJsonText).not.toContain(turnSpelling);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("rejects unauthenticated Word Bank mutations with 401", async () => {
    const fakePackId = "00000000-0000-0000-0000-000000000099";

    const createPackRes = await postWordPacks(
      new NextRequest("http://localhost:3000/api/word-packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Unauthorized Pack", words: [] }),
      }),
    );
    expect(createPackRes.status).toBe(401);

    const deletePackRes = await deleteWordPackById(
      new NextRequest(`http://localhost:3000/api/word-packs/${fakePackId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ packId: fakePackId }) },
    );
    expect(deletePackRes.status).toBe(401);

    const addWordsRes = await postWordsToPack(
      new NextRequest(
        `http://localhost:3000/api/word-packs/${fakePackId}/words`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: [] }),
        },
      ),
      { params: Promise.resolve({ packId: fakePackId }) },
    );
    expect(addWordsRes.status).toBe(401);
  });

  it("renders long names and ultra-long revealed words safely on TV with zero hidden-word leaks", () => {
    const longName = "Alexandria Bartholomew-Wellington III";
    const ultraLongWord = "Supercalifragilisticexpialidocious";

    const leaderboard: PlayerLeaderboardEntry[] = [
      {
        id: "gp-1",
        displayName: longName,
        playingOrder: 1,
        isActive: true,
        totalScore: 95,
        drinksAssigned: 1.5,
        rank: 1,
        correctCount: 4,
        incorrectCount: 0,
        stealsSucceeded: 1,
        stealsFailed: 0,
        pointsByRound: { 1: 30, 2: 35, 3: 30 },
      },
    ];

    const basePublic: PublicGameState = {
      gameId: "00000000-0000-0000-0000-000000000002",
      roomCode: "LNG123",
      status: "active",
      phase: "turn_active",
      stateVersion: 12,
      currentRound: 8,
      totalRounds: 10,
      lobbyPlayers: [
        { id: "gp-1", displayName: longName, playingOrder: 1, isActive: true },
      ],
      currentPlayer: { id: "gp-1", displayName: longName, playingOrder: 1 },
      currentTurn: {
        id: "turn-long",
        roundNumber: 8,
        turnStatus: "active",
        difficulty: "hard",
        category: "Classic Musicals",
        definition: "Extraordinarily good or wonderful.",
        exampleSentence: "The finale was ______!",
        revealedHints: [],
        hintsUsed: 0,
        isWordRevealed: false,
        spelling: null,
        pronunciationPayload: "soo-per-cal-i-frag-il-is-tic",
        pronunciationCount: 1,
        answerResult: null,
        pointsAwarded: 0,
      },
      currentSteal: null,
      timer: {
        startedAt: "2026-12-09T12:00:00.000Z",
        endsAt: "2026-12-09T12:00:45.000Z",
        remainingSeconds: 45,
        isPaused: false,
        isExpired: false,
      },
      speechSettings: { rate: 0.9, voiceUri: null },
      tipsyMode: DEFAULT_TIPSY_MODE,
      activeDrinkCallout: null,
      topThreeLeaderboard: leaderboard,
      fullLeaderboard: null,
      tieBreaker: { active: false, playerIds: [], playerNames: [] },
      remainingWordsCount: 14,
    };

    const hiddenHtml = renderToStaticMarkup(
      <TvStage
        state={basePublic}
        audioUnlocked={true}
        ttsAvailable={true}
        isSpeaking={false}
      />,
    );

    expect(hiddenHtml).not.toContain(ultraLongWord);
    expect(hiddenHtml).not.toContain("soo-per-cal-i-frag-il-is-tic");
    expect(hiddenHtml).toContain("aria-label=\"Word hidden\"");
    expect(hiddenHtml).toContain("bg-tb-navy");
    expect(hiddenHtml).toContain("truncate");

    const revealedHtml = renderToStaticMarkup(
      <TvStage
        state={{
          ...basePublic,
          phase: "word_revealed",
          currentTurn: {
            ...basePublic.currentTurn!,
            isWordRevealed: true,
            spelling: ultraLongWord,
          },
        }}
        audioUnlocked={true}
        ttsAvailable={true}
        isSpeaking={false}
      />,
    );
    expect(revealedHtml).toContain(ultraLongWord);
    expect(revealedHtml).toContain("word-reveal-display");
    expect(revealedHtml).toContain("break-words");

    const compactHtml = renderToStaticMarkup(
      <CompactLeaderboard players={leaderboard} currentPlayerId="gp-1" />,
    );
    expect(compactHtml).toContain(longName);
    expect(compactHtml).toContain("truncate");

    const podiumHtml = renderToStaticMarkup(
      <ResultsPodium
        leaderboard={leaderboard}
        totalRounds={10}
        showRoundBreakdown={true}
      />,
    );
    expect(podiumHtml).toContain(longName);
    expect(podiumHtml).toContain("break-words");
  });
});
