import { config } from "dotenv";
import { inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as postAdminAction } from "@/app/api/admin/[code]/actions/route";
import { GET as getAdminState } from "@/app/api/admin/[code]/state/route";
import { POST as postPairClaim } from "@/app/api/admin/pair/claim/route";
import { POST as postHostAuth } from "@/app/api/host/auth/route";
import { GET as getPairingStatus } from "@/app/api/host/games/[code]/pairing-status/route";
import {
  GET as getHostGames,
  POST as postHostGames,
} from "@/app/api/host/games/route";
import { GET as getWordPacks } from "@/app/api/word-packs/route";
import { closeDb, getDb } from "@/lib/db";
import { gamePlayers, games, players, wordPacks } from "@/lib/db/schema";
import { createWordPack } from "@/lib/imports/word-packs";
import {
  getAdminSessionCookieName,
  HOST_SESSION_COOKIE,
} from "@/lib/security/cookies";
import type { WordInput } from "@/lib/validation/schemas";

config({ path: ".env.local" });
config({ path: ".env" });

const createdGameIds: string[] = [];
const createdWordPackIds: string[] = [];

function buildWords(count: number): WordInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    spelling: `Phase4Word${idx + 1}`,
    difficulty: "easy",
    hintOne: `Hint 1 #${idx + 1}`,
    hintTwo: `Hint 2 #${idx + 1}`,
    definition: `Definition #${idx + 1}`,
    exampleSentence: null,
    pronunciationText: null,
    category: "Test",
  }));
}

function jsonPostRequest(
  url: string,
  body: unknown,
  cookieHeader?: string,
): NextRequest {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (cookieHeader) {
    headers.set("cookie", cookieHeader);
  }
  return new NextRequest(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function getRequest(url: string, cookieHeader?: string): NextRequest {
  const headers = new Headers();
  if (cookieHeader) {
    headers.set("cookie", cookieHeader);
  }
  return new NextRequest(url, { method: "GET", headers });
}

beforeAll(() => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set in .env.local.");
  }
  if (
    !process.env.HOST_PIN ||
    process.env.HOST_PIN === "change-me-4-to-8-digits"
  ) {
    process.env.HOST_PIN = "2468";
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

describe("Phase 4 HOST_PIN gating, single-use QR pairing, and admin API security", () => {
  it("enforces HOST_PIN auth, single-use QR claim, and admin API session guards", async () => {
    const pack = await createWordPack({
      name: "Phase 4 Security Pack",
      description: "",
      words: buildWords(10),
    });
    createdWordPackIds.push(pack.id);

    // 1. Unauthenticated host/word-pack requests must be rejected with 401.
    const unauthGamesRes = await getHostGames(
      getRequest("http://localhost:3000/api/host/games"),
    );
    expect(unauthGamesRes.status).toBe(401);

    const unauthPacksRes = await getWordPacks(
      getRequest("http://localhost:3000/api/word-packs"),
    );
    expect(unauthPacksRes.status).toBe(401);

    // 2. Wrong HOST_PIN returns 401; valid HOST_PIN issues HTTP-only cookie.
    const badPinRes = await postHostAuth(
      jsonPostRequest("http://localhost:3000/api/host/auth", {
        pin: "0000-wrong",
      }),
    );
    expect(badPinRes.status).toBe(401);

    const goodPinRes = await postHostAuth(
      jsonPostRequest("http://localhost:3000/api/host/auth", {
        pin: process.env.HOST_PIN,
      }),
    );
    expect(goodPinRes.status).toBe(200);
    const hostCookie = goodPinRes.cookies.get(HOST_SESSION_COOKIE);
    expect(hostCookie?.value).toBeTruthy();
    expect(hostCookie?.httpOnly).toBe(true);

    const hostCookieHeader = `${HOST_SESSION_COOKIE}=${hostCookie!.value}`;

    // 3. Authenticated host creates a game -> receives single-use pairingToken.
    const createRes = await postHostGames(
      jsonPostRequest(
        "http://localhost:3000/api/host/games",
        {
          wordPackId: pack.id,
          playerNames: ["Alpha", "Beta"],
          settings: { rounds: 5 },
        },
        hostCookieHeader,
      ),
    );
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      state: { gameId: string; roomCode: string; stateVersion: number };
      pairingToken: string;
    };
    createdGameIds.push(createdJson.state.gameId);

    const roomCode = createdJson.state.roomCode;

    // Before phone claims QR, pairing-status reports claimed: false.
    const preClaimStatus = await getPairingStatus(
      getRequest(
        `http://localhost:3000/api/host/games/${roomCode}/pairing-status`,
        hostCookieHeader,
      ),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(preClaimStatus.status).toBe(200);
    expect(await preClaimStatus.json()).toMatchObject({ claimed: false });

    // 4. Unauthorized admin state & action calls (without admin cookie) MUST be rejected with 401.
    const unauthStateRes = await getAdminState(
      getRequest(`http://localhost:3000/api/admin/${roomCode}/state`),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(unauthStateRes.status).toBe(401);

    const unauthActionRes = await postAdminAction(
      jsonPostRequest(`http://localhost:3000/api/admin/${roomCode}/actions`, {
        action: "start_game",
        expectedStateVersion: createdJson.state.stateVersion,
      }),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(unauthActionRes.status).toBe(401);

    // 5. Phone claims single-use pairing token -> gets HTTP-only per-room admin cookie.
    const claimRes = await postPairClaim(
      jsonPostRequest("http://localhost:3000/api/admin/pair/claim", {
        pairingToken: createdJson.pairingToken,
      }),
    );
    expect(claimRes.status).toBe(200);
    const adminCookieName = getAdminSessionCookieName(roomCode);
    const adminCookie = claimRes.cookies.get(adminCookieName);
    expect(adminCookie?.value).toBeTruthy();
    expect(adminCookie?.httpOnly).toBe(true);

    // Pairing-status now reports claimed: true so laptop transitions to TV lobby.
    const postClaimStatus = await getPairingStatus(
      getRequest(
        `http://localhost:3000/api/host/games/${roomCode}/pairing-status`,
        hostCookieHeader,
      ),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(await postClaimStatus.json()).toMatchObject({ claimed: true });

    // Reusing the same single-use pairingToken MUST fail with 401.
    const replayClaimRes = await postPairClaim(
      jsonPostRequest("http://localhost:3000/api/admin/pair/claim", {
        pairingToken: createdJson.pairingToken,
      }),
    );
    expect(replayClaimRes.status).toBe(401);

    // 6. Authorized admin API succeeds and enforces state_version concurrency.
    const adminCookieHeader = `${adminCookieName}=${adminCookie!.value}`;
    const authStateRes = await getAdminState(
      getRequest(
        `http://localhost:3000/api/admin/${roomCode}/state`,
        adminCookieHeader,
      ),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(authStateRes.status).toBe(200);

    const startRes = await postAdminAction(
      jsonPostRequest(
        `http://localhost:3000/api/admin/${roomCode}/actions`,
        {
          action: "start_game",
          expectedStateVersion: createdJson.state.stateVersion,
        },
        adminCookieHeader,
      ),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(startRes.status).toBe(200);
    const startJson = (await startRes.json()) as {
      state: { phase: string; stateVersion: number };
    };
    expect(startJson.state.phase).toBe("player_announcement");
    expect(startJson.state.stateVersion).toBe(
      createdJson.state.stateVersion + 1,
    );

    // Stale stateVersion must return 409 conflict.
    const staleRes = await postAdminAction(
      jsonPostRequest(
        `http://localhost:3000/api/admin/${roomCode}/actions`,
        {
          action: "begin_turn",
          expectedStateVersion: createdJson.state.stateVersion,
        },
        adminCookieHeader,
      ),
      { params: Promise.resolve({ code: roomCode }) },
    );
    expect(staleRes.status).toBe(409);
  });
});
