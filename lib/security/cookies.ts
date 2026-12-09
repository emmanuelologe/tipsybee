import "server-only";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { getDb } from "@/lib/db";
import { games, type GamePhase, type GameStatus } from "@/lib/db/schema";
import { verifyAdminSessionToken } from "./admin-sessions";
import { verifyHostSessionToken } from "./index";

export const HOST_SESSION_COOKIE = "tipsybee_host_session";

export function getAdminSessionCookieName(roomCode: string): string {
  return `tipsybee_admin_${roomCode.trim().toUpperCase()}`;
}

export function getCookieSecurityOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

async function readCookieValue(
  cookieName: string,
  request?: NextRequest,
): Promise<string | undefined> {
  if (request) {
    return request.cookies.get(cookieName)?.value;
  }

  const cookieStore = await cookies();
  return cookieStore.get(cookieName)?.value;
}

export async function hasValidHostSession(
  request?: NextRequest,
): Promise<boolean> {
  const token = await readCookieValue(HOST_SESSION_COOKIE, request);
  if (!token) {
    return false;
  }
  return verifyHostSessionToken(token);
}

export interface GameMeta {
  id: string;
  roomCode: string;
  status: GameStatus;
  phase: GamePhase;
  stateVersion: number;
  timerEndsAt: Date | null;
}

export async function resolveGameMetaByRoomCode(
  roomCode: string,
): Promise<GameMeta | null> {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const db = getDb();
  const [game] = await db
    .select({
      id: games.id,
      roomCode: games.roomCode,
      status: games.status,
      phase: games.phase,
      stateVersion: games.stateVersion,
      timerEndsAt: games.timerEndsAt,
    })
    .from(games)
    .where(eq(games.roomCode, normalized))
    .limit(1);

  return game ?? null;
}

export type AdminRoomAccessResult =
  | {
      authorized: true;
      gameId: string;
      roomCode: string;
      sessionId: string;
      game: GameMeta;
    }
  | {
      authorized: false;
      gameNotFound: boolean;
      gameId?: string;
      roomCode?: string;
    };

export async function verifyAdminRoomAccess(
  roomCode: string,
  request?: NextRequest,
): Promise<AdminRoomAccessResult> {
  const game = await resolveGameMetaByRoomCode(roomCode);
  if (!game) {
    return { authorized: false, gameNotFound: true };
  }

  const cookieName = getAdminSessionCookieName(game.roomCode);
  const sessionToken = await readCookieValue(cookieName, request);
  if (!sessionToken) {
    return {
      authorized: false,
      gameNotFound: false,
      gameId: game.id,
      roomCode: game.roomCode,
    };
  }

  const verification = await verifyAdminSessionToken(game.id, sessionToken);
  if (!verification.valid || !verification.sessionId) {
    return {
      authorized: false,
      gameNotFound: false,
      gameId: game.id,
      roomCode: game.roomCode,
    };
  }

  return {
    authorized: true,
    gameId: game.id,
    roomCode: game.roomCode,
    sessionId: verification.sessionId,
    game,
  };
}

export async function hasWordBankAccess(
  request?: NextRequest,
  roomCode?: string,
): Promise<boolean> {
  if (await hasValidHostSession(request)) {
    return true;
  }

  if (roomCode && roomCode.trim().length > 0) {
    const access = await verifyAdminRoomAccess(roomCode, request);
    return access.authorized;
  }

  return false;
}
