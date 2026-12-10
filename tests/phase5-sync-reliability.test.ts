import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as postAdminAction } from "@/app/api/admin/[code]/actions/route";
import { GET as getAdminState } from "@/app/api/admin/[code]/state/route";
import { POST as postPairClaim } from "@/app/api/admin/pair/claim/route";
import { GET as getRoomState } from "@/app/api/rooms/[code]/state/route";
import { closeDb, getDb } from "@/lib/db";
import {
  gamePlayers,
  games,
  players,
  scoreEvents,
  stealAttempts,
  wordPacks,
} from "@/lib/db/schema";
import { createGame } from "@/lib/game-engine";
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
    spelling: `${prefix}Spell${idx + 1}`,
    difficulty: "medium",
    hintOne: `${prefix} hint 1 #${idx + 1}`,
    hintTwo: `${prefix} hint 2 #${idx + 1}`,
    definition: `${prefix} definition #${idx + 1}`,
    exampleSentence: `${prefix} example #${idx + 1}.`,
    pronunciationText: `${prefix}-pronounce-${idx + 1}`,
    category: "Sync",
  }));
}

function makeActionReq(
  roomCode: string,
  cookieHeader: string,
  body: Record<string, unknown>,
): NextRequest {
  return new NextRequest(
    `http://localhost:3000/api/admin/${roomCode}/actions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: cookieHeader,
      },
      body: JSON.stringify(body),
    },
  );
}

async function pollTv(roomCode: string, stateVersion?: number) {
  const query =
    stateVersion !== undefined ? `?state_version=${stateVersion}` : "";
  const res = await getRoomState(
    new NextRequest(`http://localhost:3000/api/rooms/${roomCode}/state${query}`),
    { params: Promise.resolve({ code: roomCode }) },
  );
  return {
    status: res.status,
    body: (await res.json()) as
      | { unchanged: true; stateVersion: number; serverNow: string }
      | { unchanged: false; state: PublicGameState; serverNow: string },
  };
}

async function pollAdmin(
  roomCode: string,
  cookieHeader: string,
  stateVersion?: number,
) {
  const query =
    stateVersion !== undefined ? `?state_version=${stateVersion}` : "";
  const res = await getAdminState(
    new NextRequest(
      `http://localhost:3000/api/admin/${roomCode}/state${query}`,
      { headers: { cookie: cookieHeader } },
    ),
    { params: Promise.resolve({ code: roomCode }) },
  );
  return {
    status: res.status,
    body: (await res.json()) as
      | { unchanged: true; stateVersion: number; serverNow: string }
      | { unchanged: false; state: AdminGameState; serverNow: string },
  };
}

async function setupClaimedRoom(prefix: string) {
  const pack = await createWordPack({
    name: `${prefix} Pack`,
    description: "",
    words: buildWords(prefix, 10),
  });
  createdWordPackIds.push(pack.id);

  const created = await createGame({
    wordPackId: pack.id,
    playerNames: ["Maya", "Leo"],
    settings: {
      rounds: 5,
      difficulty_mode: "medium",
      turn_timer: 45,
      steal_window: 10,
      steal_timer: 20,
    },
  });
  createdGameIds.push(created.state.gameId);

  const claimRes = await postPairClaim(
    new NextRequest("http://localhost:3000/api/admin/pair/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pairingToken: created.pairingToken }),
    }),
  );
  expect(claimRes.status).toBe(200);

  const cookieName = getAdminSessionCookieName(created.state.roomCode);
  const cookieVal = claimRes.cookies.get(cookieName)?.value;
  expect(cookieVal).toBeTruthy();

  return {
    gameId: created.state.gameId,
    roomCode: created.state.roomCode,
    stateVersion: created.state.stateVersion,
    cookieHeader: `${cookieName}=${cookieVal!}`,
  };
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

describe("Phase 5 synchronisation and reliability", () => {
  it("returns lightweight unchanged responses and blocks concurrent double-tap mutations with 409", async () => {
    const { gameId, roomCode, stateVersion, cookieHeader } =
      await setupClaimedRoom("DupTap");

    // Initial unchanged polls on both TV and Admin endpoints.
    const tvUnchanged = await pollTv(roomCode, stateVersion);
    expect(tvUnchanged.status).toBe(200);
    expect(tvUnchanged.body.unchanged).toBe(true);

    const adminUnchanged = await pollAdmin(roomCode, cookieHeader, stateVersion);
    expect(adminUnchanged.status).toBe(200);
    expect(adminUnchanged.body.unchanged).toBe(true);

    // Advance to turn_ready.
    const startRes = await postAdminAction(
      makeActionReq(roomCode, cookieHeader, {
        action: "start_game",
        expectedStateVersion: stateVersion,
      }),
      { params: Promise.resolve({ code: roomCode }) },
    );
    const afterStart = (await startRes.json()) as { state: AdminGameState };

    const beginRes = await postAdminAction(
      makeActionReq(roomCode, cookieHeader, {
        action: "begin_turn",
        expectedStateVersion: afterStart.state.stateVersion,
      }),
      { params: Promise.resolve({ code: roomCode }) },
    );
    const afterBegin = (await beginRes.json()) as { state: AdminGameState };

    // Fire two simultaneous judge_turn("correct") requests with the SAME state_version.
    const [resA, resB] = await Promise.all([
      postAdminAction(
        makeActionReq(roomCode, cookieHeader, {
          action: "judge_turn",
          result: "correct",
          expectedStateVersion: afterBegin.state.stateVersion,
        }),
        { params: Promise.resolve({ code: roomCode }) },
      ),
      postAdminAction(
        makeActionReq(roomCode, cookieHeader, {
          action: "judge_turn",
          result: "correct",
          expectedStateVersion: afterBegin.state.stateVersion,
        }),
        { params: Promise.resolve({ code: roomCode }) },
      ),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const db = getDb();
    const events = await db
      .select()
      .from(scoreEvents)
      .where(eq(scoreEvents.gameId, gameId));
    expect(events).toHaveLength(1);
    expect(events[0].points).toBe(20);
  });

  it("auto-resolves expired timers while disconnected and preserves pause/resume identically on TV and Admin", async () => {
    const { gameId, roomCode, stateVersion, cookieHeader } =
      await setupClaimedRoom("Expiry");

    const runAction = async (
      version: number,
      payload: Record<string, unknown>,
    ): Promise<AdminGameState> => {
      const res = await postAdminAction(
        makeActionReq(roomCode, cookieHeader, {
          ...payload,
          expectedStateVersion: version,
        }),
        { params: Promise.resolve({ code: roomCode }) },
      );
      expect(res.status).toBe(200);
      const data = (await res.json()) as { state: AdminGameState };
      return data.state;
    };

    let adminState = await runAction(stateVersion, { action: "start_game" });
    adminState = await runAction(adminState.stateVersion, {
      action: "begin_turn",
    });
    adminState = await runAction(adminState.stateVersion, {
      action: "start_turn_timer",
    });
    expect(adminState.phase).toBe("turn_active");

    // Simulate disconnect past turn timer expiry.
    const db = getDb();
    const pastTime = new Date(Date.now() - 5000);
    await db
      .update(games)
      .set({ timerEndsAt: pastTime })
      .where(eq(games.id, gameId));

    // TV poll passing stale stateVersion must auto-expire turn_active -> turn_judged (NOT steal_window) and NOT return unchanged.
    const tvAfterTurnExpiry = await pollTv(roomCode, adminState.stateVersion);
    expect(tvAfterTurnExpiry.body.unchanged).toBe(false);
    if (!tvAfterTurnExpiry.body.unchanged) {
      expect(tvAfterTurnExpiry.body.state.phase).toBe("turn_judged");
      expect(tvAfterTurnExpiry.body.state.currentTurn?.answerResult).toBe(
        "timeout",
      );
      expect(tvAfterTurnExpiry.body.state.currentTurn?.isWordRevealed).toBe(
        false,
      );
      expect(tvAfterTurnExpiry.body.state.currentTurn?.spelling).toBeNull();
      adminState = {
        ...adminState,
        stateVersion: tvAfterTurnExpiry.body.state.stateVersion,
      };
    }

    // Host opens untimed pulsing steal_window -> verify it NEVER auto-expires on poll.
    adminState = await runAction(adminState.stateVersion, {
      action: "open_steal_window",
    });
    expect(adminState.phase).toBe("steal_window");
    expect(adminState.timer.endsAt).toBeNull();

    const adminStealPoll = await pollAdmin(
      roomCode,
      cookieHeader,
      adminState.stateVersion,
    );
    expect(adminStealPoll.body.unchanged).toBe(true);

    // Host clicks No One Took It -> steal_judged (no_volunteer).
    adminState = await runAction(adminState.stateVersion, {
      action: "skip_steal",
    });
    expect(adminState.phase).toBe("steal_judged");
    expect(adminState.currentSteal?.status).toBe("no_volunteer");
    expect(adminState.currentTurn?.isWordRevealed).toBe(false);

    // Reveal + advance to Turn 2, then test steal_active expiry AND pause/resume consistency.
    adminState = await runAction(adminState.stateVersion, {
      action: "reveal_word",
    });
    adminState = await runAction(adminState.stateVersion, {
      action: "advance_after_turn",
    });
    adminState = await runAction(adminState.stateVersion, {
      action: "begin_turn",
    });
    adminState = await runAction(adminState.stateVersion, {
      action: "start_turn_timer",
    });

    // Pause turn timer, then set timerEndsAt in the past to verify paused games NEVER auto-expire.
    adminState = await runAction(adminState.stateVersion, {
      action: "pause_game",
    });
    const pausedRemaining = adminState.timer.remainingSeconds;
    expect(adminState.status).toBe("paused");
    expect(pausedRemaining).toBeGreaterThan(0);

    await db
      .update(games)
      .set({ timerEndsAt: pastTime })
      .where(eq(games.id, gameId));

    const tvPaused = await pollTv(roomCode);
    const adminPaused = await pollAdmin(roomCode, cookieHeader);
    expect(tvPaused.body.unchanged).toBe(false);
    expect(adminPaused.body.unchanged).toBe(false);
    if (!tvPaused.body.unchanged && !adminPaused.body.unchanged) {
      expect(tvPaused.body.state.status).toBe("paused");
      expect(tvPaused.body.state.phase).toBe("turn_active");
      expect(tvPaused.body.state.timer.remainingSeconds).toBe(pausedRemaining);
      expect(adminPaused.body.state.timer.remainingSeconds).toBe(
        pausedRemaining,
      );
    }

    // Resume and verify matching resumed endsAt across TV and Admin.
    adminState = await runAction(adminState.stateVersion, {
      action: "resume_game",
    });
    const tvResumed = await pollTv(roomCode);
    expect(tvResumed.body.unchanged).toBe(false);
    if (!tvResumed.body.unchanged) {
      expect(tvResumed.body.state.status).toBe("active");
      expect(tvResumed.body.state.timer.endsAt).toBe(adminState.timer.endsAt);
    }

    // Judge Turn 2 incorrect -> host opens steal_window -> select volunteer -> expire steal_active while disconnected.
    adminState = await runAction(adminState.stateVersion, {
      action: "judge_turn",
      result: "incorrect",
    });
    adminState = await runAction(adminState.stateVersion, {
      action: "open_steal_window",
    });
    const volunteerId = adminState.eligibleStealVolunteers[0].id;
    adminState = await runAction(adminState.stateVersion, {
      action: "select_steal_volunteer",
      volunteerPlayerId: volunteerId,
    });
    expect(adminState.phase).toBe("steal_active");

    await db
      .update(games)
      .set({ timerEndsAt: pastTime })
      .where(eq(games.id, gameId));
    await db
      .update(stealAttempts)
      .set({ timerEndsAt: pastTime })
      .where(eq(stealAttempts.originalTurnId, adminState.currentTurn!.id));

    const tvAfterStealExpiry = await pollTv(roomCode, adminState.stateVersion);
    expect(tvAfterStealExpiry.body.unchanged).toBe(false);
    if (!tvAfterStealExpiry.body.unchanged) {
      expect(tvAfterStealExpiry.body.state.phase).toBe("steal_judged");
      expect(tvAfterStealExpiry.body.state.currentSteal?.result).toBe(
        "timeout",
      );
      expect(tvAfterStealExpiry.body.state.currentSteal?.pointsAwarded).toBe(0);
      expect(tvAfterStealExpiry.body.state.currentTurn?.isWordRevealed).toBe(
        false,
      );
    }
  });

  it("maintains TV and Admin consistency across a full turn -> miss -> steal -> Reveal Word cycle", async () => {
    const { roomCode, stateVersion, cookieHeader } =
      await setupClaimedRoom("Cycle");

    const stepAndVerifySync = async (
      version: number,
      payload: Record<string, unknown>,
      expectRevealed: boolean,
    ): Promise<AdminGameState> => {
      const actionRes = await postAdminAction(
        makeActionReq(roomCode, cookieHeader, {
          ...payload,
          expectedStateVersion: version,
        }),
        { params: Promise.resolve({ code: roomCode }) },
      );
      expect(actionRes.status).toBe(200);

      const [tvRes, adminRes] = await Promise.all([
        pollTv(roomCode),
        pollAdmin(roomCode, cookieHeader),
      ]);

      expect(tvRes.body.unchanged).toBe(false);
      expect(adminRes.body.unchanged).toBe(false);

      if (tvRes.body.unchanged || adminRes.body.unchanged) {
        throw new Error("Expected full state payload");
      }

      const tv = tvRes.body.state;
      const admin = adminRes.body.state;

      expect(tv.stateVersion).toBe(admin.stateVersion);
      expect(tv.phase).toBe(admin.phase);
      expect(tv.currentRound).toBe(admin.currentRound);

      if (admin.currentTurn) {
        expect(tv.currentTurn?.pronunciationCount).toBe(
          admin.currentTurn.pronunciationCount,
        );
        expect(tv.currentTurn?.hintsUsed).toBe(admin.currentTurn.hintsUsed);
        expect(tv.currentTurn?.isWordRevealed).toBe(expectRevealed);

        if (expectRevealed) {
          expect(tv.currentTurn?.spelling).toBe(admin.currentTurn.spelling);
        } else {
          expect(tv.currentTurn?.spelling).toBeNull();
        }
      }

      return admin;
    };

    let state = await stepAndVerifySync(
      stateVersion,
      { action: "start_game" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "begin_turn" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "replay_pronunciation" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "start_turn_timer" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "reveal_hint", hintNumber: 1 },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "judge_turn", result: "incorrect" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "open_steal_window" },
      false,
    );
    const stealerId = state.eligibleStealVolunteers[0].id;
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "select_steal_volunteer", volunteerPlayerId: stealerId },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "judge_steal", result: "correct" },
      false,
    );
    state = await stepAndVerifySync(
      state.stateVersion,
      { action: "reveal_word" },
      true,
    );

    expect(state.players.find((p) => p.id === stealerId)?.totalScore).toBe(10);
  });
});
