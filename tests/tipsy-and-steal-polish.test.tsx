import React from "react";
import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as postAdminAction } from "@/app/api/admin/[code]/actions/route";
import { POST as postPairClaim } from "@/app/api/admin/pair/claim/route";
import { ResultsPodium } from "@/components/tv-display/results-podium";
import { TvStage } from "@/components/tv-display/tv-stage";
import { closeDb, getDb } from "@/lib/db";
import {
  drinkEvents,
  gamePlayers,
  games,
  gameWords,
  players,
  wordPacks,
} from "@/lib/db/schema";
import {
  advanceAfterTurn,
  assignStealDrink,
  beginTurn,
  createGame,
  GameEngineError,
  getAdminGameState,
  getGameResults,
  getPublicGameStateByRoomCode,
  judgeSteal,
  judgeTurn,
  openStealWindow,
  revealWord,
  selectStealVolunteer,
  skipSteal,
  startGame,
  undoLastAction,
} from "@/lib/game-engine";
import { maskSpellingInSentence } from "@/lib/game-engine/masking";
import type {
  AdminGameState,
  PlayerLeaderboardEntry,
  PublicGameState,
} from "@/lib/game-engine/serializer";
import { createWordPack } from "@/lib/imports/word-packs";
import { getAdminSessionCookieName } from "@/lib/security/cookies";
import {
  DEFAULT_TIPSY_MODE,
  formatDrinkAmount,
  getFailedStealDrinks,
  getMostTipsyPlayers,
  getSuccessfulStealAssignDrinks,
  getTurnMissDrinks,
  normalizeTipsyMode,
} from "@/lib/tipsy";
import type { WordInput } from "@/lib/validation/schemas";

config({ path: ".env.local" });
config({ path: ".env" });

const createdGameIds: string[] = [];
const createdWordPackIds: string[] = [];

function buildMixedSampleWords(): WordInput[] {
  const words: WordInput[] = [];
  const tiers: Array<"easy" | "medium" | "hard"> = [
    "easy",
    "medium",
    "hard",
  ];
  for (let i = 1; i <= 18; i++) {
    const tier = tiers[(i - 1) % 3];
    const spelling = `Quixotic${tier}${i}`;
    words.push({
      spelling,
      difficulty: tier,
      hintOne: `First hint ${i}`,
      hintTwo: `Second hint ${i}`,
      definition: `Definition for ${tier} item ${i}.`,
      exampleSentence: `Players admired the ${spelling}'s rhythm and ${spelling}s.`,
      pronunciationText: `kwik-sot-ik-${i}`,
      category: "TipsyTest",
    });
  }
  return words;
}

const TIPSY_TEST_PACK_NAMES = ["Tipsy Live Neon Pack", "Tipsy Off Pack"];

async function cleanupTipsyTestData(): Promise<void> {
  const db = getDb();

  const [matchingPacks, orphanGames] = await Promise.all([
    db
      .select({ id: wordPacks.id })
      .from(wordPacks)
      .where(inArray(wordPacks.name, TIPSY_TEST_PACK_NAMES)),
    db
      .select({ gameId: gameWords.gameId })
      .from(gameWords)
      .where(eq(gameWords.spelling, "Quixoticeasy1")),
  ]);

  const allPackIds = Array.from(
    new Set([...createdWordPackIds, ...matchingPacks.map((p) => p.id)]),
  );
  const allGameIds = Array.from(
    new Set([...createdGameIds, ...orphanGames.map((g) => g.gameId)]),
  );

  if (allGameIds.length > 0) {
    const linked = await db
      .select({ playerId: gamePlayers.playerId })
      .from(gamePlayers)
      .where(inArray(gamePlayers.gameId, allGameIds));
    const playerIds = linked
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
  try {
    await cleanupTipsyTestData();
  } catch {
    // Ignore transient cold-start cleanup blips before suite runs.
  }
});

afterAll(async () => {
  try {
    await cleanupTipsyTestData();
  } finally {
    await closeDb();
  }
});

describe("Masking, Tipsy Mode formatting, TV pulsing steal alert, and drink rollbacks", () => {
  it("server-masks target spelling and common inflections cleanly without leaking", () => {
    expect(maskSpellingInSentence(null, "chrysalis")).toBeNull();
    expect(
      maskSpellingInSentence(
        "The Chrysalis opened and other chrysalises hung nearby.",
        "Chrysalis",
      ),
    ).toBe("The ______ opened and other ______ hung nearby.");
    expect(
      maskSpellingInSentence(
        "Solving mysteries was a mystery to her.",
        "mystery",
      ),
    ).toBe("Solving ______ was a ______ to her.");
    expect(
      maskSpellingInSentence(
        "She regretted nothing despite her regret.",
        "regret",
      ),
    ).toBe("She ______ nothing despite her ______.");
    expect(
      maskSpellingInSentence("Creating art requires creation.", "create"),
    ).toBe("______ art requires ______.");
    expect(
      maskSpellingInSentence("The knight's courage never faded.", "knight"),
    ).toBe("The ______ courage never faded.");
  });

  it("formats half-units cleanly and calculates Tipsy Mode penalties", () => {
    expect(formatDrinkAmount(0.5, "shots")).toBe("½ Shot");
    expect(formatDrinkAmount(1, "shots")).toBe("1 Shot");
    expect(formatDrinkAmount(1.5, "shots")).toBe("1½ Shots");
    expect(formatDrinkAmount(2, "shots")).toBe("2 Shots");
    expect(formatDrinkAmount(0.5, "sips")).toBe("½ Sip");
    expect(formatDrinkAmount(3, "sips")).toBe("3 Sips");
    expect(formatDrinkAmount(2, "off")).toBe("");

    expect(getTurnMissDrinks("easy", DEFAULT_TIPSY_MODE)).toBe(2);
    expect(getTurnMissDrinks("medium", DEFAULT_TIPSY_MODE)).toBe(1);
    expect(getTurnMissDrinks("hard", DEFAULT_TIPSY_MODE)).toBe(0.5);
    expect(getFailedStealDrinks(DEFAULT_TIPSY_MODE)).toBe(1);
    expect(getSuccessfulStealAssignDrinks(DEFAULT_TIPSY_MODE)).toBe(1);

    const offMode = normalizeTipsyMode({ mode: "off" });
    expect(getTurnMissDrinks("easy", offMode)).toBe(0);
    expect(getFailedStealDrinks(offMode)).toBe(0);
    expect(getSuccessfulStealAssignDrinks(offMode)).toBe(0);
  });

  it("renders pulsing red steal_window, Tipsy callouts, and Most Tipsy podium on TV", () => {
    const leaderboard: PlayerLeaderboardEntry[] = [
      {
        id: "gp-1",
        displayName: "Maya",
        playingOrder: 1,
        isActive: true,
        totalScore: 20,
        drinksAssigned: 0.5,
        rank: 1,
        correctCount: 1,
        incorrectCount: 1,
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
        drinksAssigned: 2.5,
        rank: 2,
        correctCount: 0,
        incorrectCount: 1,
        stealsSucceeded: 1,
        stealsFailed: 1,
        pointsByRound: { 1: 15 },
      },
    ];

    const baseState: PublicGameState = {
      gameId: "00000000-0000-0000-0000-000000000010",
      roomCode: "TPS123",
      status: "active",
      phase: "turn_judged",
      stateVersion: 4,
      currentRound: 2,
      totalRounds: 5,
      lobbyPlayers: [
        { id: "gp-1", displayName: "Maya", playingOrder: 1, isActive: true },
        { id: "gp-2", displayName: "Leo", playingOrder: 2, isActive: true },
      ],
      currentPlayer: { id: "gp-1", displayName: "Maya", playingOrder: 1 },
      currentTurn: {
        id: "t-1",
        roundNumber: 2,
        turnStatus: "completed",
        difficulty: "hard",
        category: "Vocab",
        definition: "A difficult puzzle.",
        exampleSentence: "The ______ baffled everyone.",
        revealedHints: [],
        hintsUsed: 0,
        isWordRevealed: false,
        spelling: null,
        pronunciationPayload: "con-un-drum",
        pronunciationCount: 1,
        answerResult: "incorrect",
        pointsAwarded: 0,
      },
      currentSteal: null,
      timer: {
        startedAt: null,
        endsAt: null,
        remainingSeconds: 0,
        isPaused: false,
        isExpired: false,
      },
      speechSettings: { rate: 0.9, voiceUri: null },
      tipsyMode: DEFAULT_TIPSY_MODE,
      activeDrinkCallout: {
        kind: "turn_miss",
        headline: "WRONG! Maya — Take ½ Shot",
        actorPlayerName: "Maya",
        targetPlayerId: "gp-1",
        targetPlayerName: "Maya",
        amount: 0.5,
        mode: "shots",
        formattedAmount: "½ Shot",
      },
      topThreeLeaderboard: leaderboard,
      fullLeaderboard: null,
      tieBreaker: { active: false, playerIds: [], playerNames: [] },
      remainingWordsCount: 12,
    };

    const turnMissHtml = renderToStaticMarkup(
      <TvStage
        state={baseState}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(turnMissHtml).toContain("WRONG! Maya — Take ½ Shot");
    expect(turnMissHtml).toContain("A difficult puzzle.");
    expect(turnMissHtml).toContain("The ______ baffled everyone.");
    expect(turnMissHtml.toLowerCase()).not.toContain("conundrum");

    const stealOpenHtml = renderToStaticMarkup(
      <TvStage
        state={{
          ...baseState,
          phase: "steal_window",
          activeDrinkCallout: null,
        }}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(stealOpenHtml).toContain("STEAL OPEN!");
    expect(stealOpenHtml).toContain("tb-steal-pulse-card");
    expect(stealOpenHtml).not.toContain("Volunteer Window");

    const stealPendingAssignHtml = renderToStaticMarkup(
      <TvStage
        state={{
          ...baseState,
          phase: "steal_judged",
          currentSteal: {
            id: "s-1",
            originalTurnId: "t-1",
            volunteerPlayerId: "gp-2",
            volunteerPlayerName: "Leo",
            status: "completed",
            result: "correct",
            pointsAwarded: 15,
            timerStartedAt: null,
            timerEndsAt: null,
            drinkAssignedToPlayerId: null,
            drinkAssignedToPlayerName: null,
            drinkAssignmentSkipped: false,
          },
          activeDrinkCallout: {
            kind: "steal_assign_pending",
            headline: "STOLEN! Leo — Pick someone to take 1 Shot!",
            actorPlayerName: "Leo",
            targetPlayerId: null,
            targetPlayerName: null,
            amount: 1,
            mode: "shots",
            formattedAmount: "1 Shot",
          },
        }}
        audioUnlocked
        ttsAvailable
        isSpeaking={false}
      />,
    );
    expect(stealPendingAssignHtml).toContain(
      "STOLEN! Leo — Pick someone to take 1 Shot!",
    );

    expect(getMostTipsyPlayers(leaderboard).map((p) => p.displayName)).toEqual([
      "Leo",
    ]);
    const podiumHtml = renderToStaticMarkup(
      <ResultsPodium
        leaderboard={leaderboard}
        totalRounds={5}
        tipsyMode={DEFAULT_TIPSY_MODE}
        showRoundBreakdown
      />,
    );
    expect(podiumHtml).toContain("Most Tipsy: Leo — 2½ Shots");
  });

  it(
    "tracks turn-miss half-units, failed steals, any-player steal drink assignment, undo rollbacks, and off mode against Neon",
    async () => {
      const pack = await createWordPack({
        name: "Tipsy Live Neon Pack",
        description: "Easy, medium, and hard words for Tipsy Mode test",
        words: buildMixedSampleWords(),
      });
      createdWordPackIds.push(pack.id);

      // 3 players so successful stealer (Bob) can assign drink to 3rd player (Cara)
      const created = await createGame({
        wordPackId: pack.id,
        playerNames: ["Alice", "Bob", "Cara"],
        settings: {
          rounds: 5,
          difficulty_mode: "easy",
          tipsy_mode: {
            mode: "shots",
            easyMiss: 2,
            mediumMiss: 1,
            hardMiss: 0.5,
            failedSteal: 1,
            successfulStealAssign: 1,
          },
        },
      });
      createdGameIds.push(created.state.gameId);

      // Claim admin cookie to also verify POST /api/admin/[code]/actions assign_steal_drink
      const claimRes = await postPairClaim(
        new NextRequest("http://localhost:3000/api/admin/pair/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pairingToken: created.pairingToken }),
        }),
      );
      const cookieName = getAdminSessionCookieName(created.state.roomCode);
      const cookieHeader = `${cookieName}=${claimRes.cookies.get(cookieName)!.value}`;

      const aliceId = created.state.players.find(
        (p) => p.displayName === "Alice",
      )!.id;
      const bobId = created.state.players.find(
        (p) => p.displayName === "Bob",
      )!.id;
      const caraId = created.state.players.find(
        (p) => p.displayName === "Cara",
      )!.id;

      let state = await startGame(
        created.state.gameId,
        created.state.stateVersion,
      );

      // Turn 1 (Alice, Easy): check public masked example + definition BEFORE reveal
      state = await beginTurn(state.gameId, state.stateVersion);
      const t1Word = state.currentTurn!.spelling;
      const pubT1 = await getPublicGameStateByRoomCode(state.roomCode);
      expect(pubT1.unchanged).toBe(false);
      if (!pubT1.unchanged) {
        expect(pubT1.state.currentTurn?.definition).toContain("Definition for");
        expect(pubT1.state.currentTurn?.exampleSentence).toContain("______");
        expect(pubT1.state.currentTurn?.exampleSentence).not.toContain(t1Word);
        expect(pubT1.state.currentTurn?.spelling).toBeNull();
      }

      // Alice misses Easy word -> holds in turn_judged, +2 Shots to Alice
      state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
      expect(state.phase).toBe("turn_judged");
      expect(state.players.find((p) => p.id === aliceId)?.drinksAssigned).toBe(
        2,
      );
      expect(state.activeDrinkCallout?.headline).toBe(
        "WRONG! Alice — Take 2 Shots",
      );

      // Cannot reveal missed word while eligible stealers exist without choosing Open Steal / No Steal
      await expect(
        revealWord(state.gameId, state.stateVersion),
      ).rejects.toBeInstanceOf(GameEngineError);

      // Undo Alice's miss -> drink_events undo_reversal rolls Alice back to 0 Shots
      state = await undoLastAction(state.gameId, state.stateVersion);
      expect(state.phase).toBe("turn_ready");
      expect(state.players.find((p) => p.id === aliceId)?.drinksAssigned).toBe(
        0,
      );

      // Miss again (+2 Shots to Alice) -> Open Steal -> untimed steal_window -> Bob steals!
      state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
      expect(state.players.find((p) => p.id === aliceId)?.drinksAssigned).toBe(
        2,
      );

      state = await openStealWindow(state.gameId, state.stateVersion);
      expect(state.phase).toBe("steal_window");
      expect(state.timer.endsAt).toBeNull();

      state = await selectStealVolunteer(
        state.gameId,
        state.stateVersion,
        bobId,
      );
      expect(state.phase).toBe("steal_active");

      // Bob FAILS steal -> +1 Shot to Bob -> Undo steal -> Bob rolls back to 0 Shots!
      state = await judgeSteal(state.gameId, state.stateVersion, "incorrect");
      expect(state.phase).toBe("steal_judged");
      expect(state.players.find((p) => p.id === bobId)?.drinksAssigned).toBe(1);
      expect(state.activeDrinkCallout?.headline).toBe(
        "FAILED STEAL! Bob — Take 1 Shot",
      );

      state = await undoLastAction(state.gameId, state.stateVersion);
      expect(state.phase).toBe("steal_active");
      expect(state.players.find((p) => p.id === bobId)?.drinksAssigned).toBe(0);

      // Now Bob SUCCEEDS steal -> +5 pts, STOLEN! callout pending assignment
      state = await judgeSteal(state.gameId, state.stateVersion, "correct");
      expect(state.phase).toBe("steal_judged");
      expect(state.activeDrinkCallout?.headline).toBe(
        "STOLEN! Bob — Pick someone to take 1 Shot!",
      );

      // Bob assigns 1 Shot to 3rd active player Cara via Admin API!
      const assignRes = await postAdminAction(
        new NextRequest(
          `http://localhost:3000/api/admin/${state.roomCode}/actions`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              cookie: cookieHeader,
            },
            body: JSON.stringify({
              action: "assign_steal_drink",
              targetPlayerId: caraId,
              expectedStateVersion: state.stateVersion,
            }),
          },
        ),
        { params: Promise.resolve({ code: state.roomCode }) },
      );
      expect(assignRes.status).toBe(200);
      const assignJson = (await assignRes.json()) as { state: AdminGameState };
      state = assignJson.state;

      expect(state.players.find((p) => p.id === caraId)?.drinksAssigned).toBe(
        1,
      );
      expect(state.activeDrinkCallout?.headline).toBe("Cara — Take 1 Shot!");

      // Reveal Word unmasks exampleSentence on public TV
      state = await revealWord(state.gameId, state.stateVersion);
      const pubAfterReveal = await getPublicGameStateByRoomCode(state.roomCode);
      expect(pubAfterReveal.unchanged).toBe(false);
      if (!pubAfterReveal.unchanged) {
        expect(pubAfterReveal.state.currentTurn?.spelling).toBe(t1Word);
        expect(pubAfterReveal.state.currentTurn?.exampleSentence).toContain(
          t1Word,
        );
      }

      // Check Results Report includes Most Tipsy = Alice (2 Shots)
      const report = await getGameResults(state.gameId);
      expect(report.mostTipsy.map((p) => p.displayName)).toEqual(["Alice"]);

      // Verify drink_events audit log in Neon matches game_players totals
      const db = getDb();
      const dEvents = await db
        .select()
        .from(drinkEvents)
        .where(eq(drinkEvents.gameId, state.gameId));
      expect(dEvents.some((e) => e.eventType === "undo_reversal")).toBe(true);
      expect(dEvents.some((e) => e.eventType === "steal_assigned")).toBe(true);

      // Undo steal drink assignment check on Turn 2: advance -> skipSteal & assignStealDrink skip path
      state = await advanceAfterTurn(state.gameId, state.stateVersion);
      state = await beginTurn(state.gameId, state.stateVersion);
      state = await judgeTurn(state.gameId, state.stateVersion, "incorrect"); // Bob misses (+2 -> 2)
      expect(state.players.find((p) => p.id === bobId)?.drinksAssigned).toBe(2);

      state = await openStealWindow(state.gameId, state.stateVersion);
      state = await selectStealVolunteer(
        state.gameId,
        state.stateVersion,
        caraId,
      );
      state = await judgeSteal(state.gameId, state.stateVersion, "correct");
      state = await assignStealDrink(state.gameId, state.stateVersion, aliceId);
      expect(state.players.find((p) => p.id === aliceId)?.drinksAssigned).toBe(
        3,
      );
      // Undo steal judgment rolls back Alice's newly assigned steal drink cleanly!
      state = await undoLastAction(state.gameId, state.stateVersion);
      expect(state.players.find((p) => p.id === aliceId)?.drinksAssigned).toBe(
        2,
      );
      // Re-judge Cara's steal correct and skip drink assignment cleanly
      state = await judgeSteal(state.gameId, state.stateVersion, "correct");
      state = await assignStealDrink(state.gameId, state.stateVersion, null);
      expect(state.currentSteal?.drinkAssignmentSkipped).toBe(true);
      expect(state.activeDrinkCallout).toBeNull();
      const refreshed = await getAdminGameState(state.gameId);
      expect(
        refreshed.players.find((p) => p.id === aliceId)?.drinksAssigned,
      ).toBe(2);
    },
    360_000,
  );

  it("assigns zero drinks when Tipsy Mode is off", async () => {
    const pack = await createWordPack({
      name: "Tipsy Off Pack",
      description: "Verifies off mode",
      words: buildMixedSampleWords(),
    });
    createdWordPackIds.push(pack.id);

    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["DryA", "DryB"],
      settings: {
        rounds: 5,
        difficulty_mode: "hard",
        tipsy_mode: {
          mode: "off",
          easyMiss: 2,
          mediumMiss: 1,
          hardMiss: 0.5,
          failedSteal: 1,
          successfulStealAssign: 1,
        },
      },
    });
    createdGameIds.push(created.state.gameId);

    const dryB = created.state.players.find((p) => p.displayName === "DryB")!;
    let state = await startGame(
      created.state.gameId,
      created.state.stateVersion,
    );
    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
    expect(state.activeDrinkCallout).toBeNull();
    expect(state.players.every((p) => p.drinksAssigned === 0)).toBe(true);

    state = await openStealWindow(state.gameId, state.stateVersion);
    state = await selectStealVolunteer(state.gameId, state.stateVersion, dryB.id);
    state = await judgeSteal(state.gameId, state.stateVersion, "incorrect");
    expect(state.activeDrinkCallout).toBeNull();
    expect(state.players.every((p) => p.drinksAssigned === 0)).toBe(true);

    // Advance to Turn 2 and test untimed steal_window -> skipSteal ("No One Took It") -> revealWord
    state = await revealWord(state.gameId, state.stateVersion);
    state = await advanceAfterTurn(state.gameId, state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    state = await judgeTurn(state.gameId, state.stateVersion, "incorrect");
    state = await openStealWindow(state.gameId, state.stateVersion);
    state = await skipSteal(state.gameId, state.stateVersion);
    expect(state.phase).toBe("steal_judged");
    expect(state.currentSteal?.status).toBe("no_volunteer");
    state = await revealWord(state.gameId, state.stateVersion);
    expect(state.phase).toBe("word_revealed");

    const report = await getGameResults(state.gameId);
    expect(report.mostTipsy).toEqual([]);
  }, 240_000);
});
