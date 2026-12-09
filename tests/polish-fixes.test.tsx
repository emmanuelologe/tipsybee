import React from "react";
import { config } from "dotenv";
import { inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as postAdminAction } from "@/app/api/admin/[code]/actions/route";
import { POST as postPairClaim } from "@/app/api/admin/pair/claim/route";
import { GET as getRoomState } from "@/app/api/rooms/[code]/state/route";
import { AdminShell } from "@/components/layout/admin-shell";
import { PublicShell } from "@/components/layout/public-shell";
import { closeDb, getDb } from "@/lib/db";
import { gamePlayers, games, players, wordPacks } from "@/lib/db/schema";
import {
  beginTurn,
  createGame,
  startGame,
  updateGameRounds,
} from "@/lib/game-engine";
import type { AdminGameState, PublicGameState } from "@/lib/game-engine/serializer";
import { createWordPack } from "@/lib/imports/word-packs";
import { getAdminSessionCookieName } from "@/lib/security/cookies";
import type { WordInput } from "@/lib/validation/schemas";

config({ path: ".env.local" });
config({ path: ".env" });

const createdGameIds: string[] = [];
const createdWordPackIds: string[] = [];

function buildWords(prefix: string, count: number): WordInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    spelling: `${prefix}Word${idx + 1}`,
    difficulty: "medium",
    hintOne: `Hint 1 #${idx + 1}`,
    hintTwo: `Hint 2 #${idx + 1}`,
    definition: `Definition #${idx + 1}`,
    exampleSentence: null,
    pronunciationText: null,
    category: "Polish",
  }));
}

beforeAll(() => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set in .env.local.");
  }
});

afterAll(async () => {
  try {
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
  } finally {
    await closeDb();
  }
});

describe("Post-testing polish fixes", () => {
  it("renders clickable home links on PublicShell and AdminShell logos", () => {
    const publicHtml = renderToStaticMarkup(
      <PublicShell>
        <div>Body</div>
      </PublicShell>,
    );
    const adminHtml = renderToStaticMarkup(
      <AdminShell>
        <div>Controls</div>
      </AdminShell>,
    );

    expect(publicHtml).toContain('href="/"');
    expect(publicHtml).toContain('aria-label="TipsyBee Home"');
    expect(adminHtml).toContain('href="/"');
    expect(adminHtml).toContain('aria-label="TipsyBee Home"');
  });

  it("enforces minimum 5 rounds and mid-game round increase/decrease bounds against Neon", async () => {
    const pack = await createWordPack({
      name: "Polish Rounds Pack",
      description: "",
      words: buildWords("Round", 14),
    });
    createdWordPackIds.push(pack.id);

    // Minimum 5 rounds enforced on game creation.
    await expect(
      createGame({
        wordPackId: pack.id,
        playerNames: ["P1", "P2"],
        settings: { rounds: 4 },
      }),
    ).rejects.toMatchObject({ code: "INVALID_OPERATION" });

    // Create 6-round game (14 words: enough for up to 7 rounds, not 8).
    const created = await createGame({
      wordPackId: pack.id,
      playerNames: ["P1", "P2"],
      settings: { rounds: 6, difficulty_mode: "mixed" },
    });
    createdGameIds.push(created.state.gameId);
    expect(created.state.totalRounds).toBe(6);
    expect(created.state.maxSupportedRounds).toBe(7);

    // Claim admin session cookie.
    const claimRes = await postPairClaim(
      new NextRequest("http://localhost:3000/api/admin/pair/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairingToken: created.pairingToken }),
      }),
    );
    const cookieName = getAdminSessionCookieName(created.state.roomCode);
    const cookieHeader = `${cookieName}=${claimRes.cookies.get(cookieName)!.value}`;

    // Start game & begin Round 1 turn (1 word drawn for P1, P2 still needs 1 word in R1).
    let state = await startGame(created.state.gameId, created.state.stateVersion);
    state = await beginTurn(state.gameId, state.stateVersion);
    expect(state.currentRound).toBe(1);
    expect(state.maxSupportedRounds).toBe(7);

    // Lower bound: cannot reduce below 5.
    await expect(
      updateGameRounds(state.gameId, state.stateVersion, 4),
    ).rejects.toMatchObject({ code: "INVALID_OPERATION" });

    // Upper bound: increasing to 8 fails cleanly with maxSupportedRounds message.
    await expect(
      updateGameRounds(state.gameId, state.stateVersion, 8),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_WORD_POOL" });

    // Increasing to 7 succeeds via Admin API and syncs to TV endpoint.
    const incRes = await postAdminAction(
      new NextRequest(
        `http://localhost:3000/api/admin/${state.roomCode}/actions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: cookieHeader,
          },
          body: JSON.stringify({
            action: "update_rounds",
            rounds: 7,
            expectedStateVersion: state.stateVersion,
          }),
        },
      ),
      { params: Promise.resolve({ code: state.roomCode }) },
    );
    expect(incRes.status).toBe(200);
    const incJson = (await incRes.json()) as { state: AdminGameState };
    expect(incJson.state.totalRounds).toBe(7);

    // Decreasing down to 5 succeeds and reflects on TV endpoint.
    const decRes = await postAdminAction(
      new NextRequest(
        `http://localhost:3000/api/admin/${state.roomCode}/actions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: cookieHeader,
          },
          body: JSON.stringify({
            action: "update_rounds",
            rounds: 5,
            expectedStateVersion: incJson.state.stateVersion,
          }),
        },
      ),
      { params: Promise.resolve({ code: state.roomCode }) },
    );
    expect(decRes.status).toBe(200);

    const tvRes = await getRoomState(
      new NextRequest(
        `http://localhost:3000/api/rooms/${state.roomCode}/state`,
      ),
      { params: Promise.resolve({ code: state.roomCode }) },
    );
    const tvJson = (await tvRes.json()) as {
      unchanged: false;
      state: PublicGameState;
    };
    expect(tvJson.state.totalRounds).toBe(5);
  });
});
