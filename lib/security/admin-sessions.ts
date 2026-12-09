import "server-only";

import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";

import { getDb, type DbClient } from "@/lib/db";
import { adminSessions } from "@/lib/db/schema";
import { generateRandomToken, hashToken } from "./index";

export type SecurityErrorCode =
  | "INVALID_OR_EXPIRED_PAIRING_TOKEN"
  | "INVALID_ADMIN_SESSION"
  | "HOST_PIN_NOT_CONFIGURED";

export class SecurityError extends Error {
  readonly code: SecurityErrorCode;
  readonly httpStatus: number;

  constructor(code: SecurityErrorCode, message: string, httpStatus = 401) {
    super(message);
    this.name = "SecurityError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface CreatedPairingSession {
  sessionId: string;
  pairingToken: string;
  expiresAt: Date;
}

export interface ClaimedAdminSession {
  sessionId: string;
  gameId: string;
  sessionToken: string;
  expiresAt: Date;
}

/**
 * Creates a single-use pairing token record for a game, storing only its hash.
 */
export async function createAdminPairingSession(
  dbClient: DbClient,
  gameId: string,
  ttlMinutes = 15,
  now: Date = new Date(),
): Promise<CreatedPairingSession> {
  const pairingToken = generateRandomToken(32);
  const pairingTokenHash = hashToken(pairingToken);
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

  const [created] = await dbClient
    .insert(adminSessions)
    .values({
      gameId,
      pairingTokenHash,
      sessionTokenHash: null,
      expiresAt,
    })
    .returning();

  return {
    sessionId: created.id,
    pairingToken,
    expiresAt,
  };
}

/**
 * Atomically exchanges a single-use pairing token for a durable admin session
 * token, clearing `pairing_token_hash` so the QR token can never be reused.
 */
export async function claimAdminPairingToken(
  pairingToken: string,
  sessionTtlHours = 24,
  now: Date = new Date(),
): Promise<ClaimedAdminSession> {
  const trimmed = pairingToken.trim();
  if (!trimmed) {
    throw new SecurityError(
      "INVALID_OR_EXPIRED_PAIRING_TOKEN",
      "Pairing token is missing.",
      401,
    );
  }

  const pairingHash = hashToken(trimmed);
  const sessionToken = generateRandomToken(32);
  const sessionTokenHash = hashToken(sessionToken);
  const sessionExpiresAt = new Date(
    now.getTime() + sessionTtlHours * 60 * 60 * 1000,
  );

  const db = getDb();
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(adminSessions)
      .set({
        pairingTokenHash: null,
        sessionTokenHash,
        claimedAt: now,
        expiresAt: sessionExpiresAt,
      })
      .where(
        and(
          eq(adminSessions.pairingTokenHash, pairingHash),
          isNull(adminSessions.claimedAt),
          isNull(adminSessions.revokedAt),
          gt(adminSessions.expiresAt, now),
        ),
      )
      .returning();

    if (!claimed) {
      throw new SecurityError(
        "INVALID_OR_EXPIRED_PAIRING_TOKEN",
        "Pairing token is invalid, expired, or has already been claimed.",
        401,
      );
    }

    return {
      sessionId: claimed.id,
      gameId: claimed.gameId,
      sessionToken,
      expiresAt: sessionExpiresAt,
    };
  });
}

/**
 * Verifies a game-scoped admin session token against hashed records in Neon.
 */
export async function verifyAdminSessionToken(
  gameId: string,
  sessionToken: string,
  now: Date = new Date(),
): Promise<{ valid: boolean; sessionId?: string }> {
  const trimmed = sessionToken.trim();
  if (!trimmed) {
    return { valid: false };
  }

  const sessionHash = hashToken(trimmed);
  const db = getDb();
  const [session] = await db
    .select({ id: adminSessions.id })
    .from(adminSessions)
    .where(
      and(
        eq(adminSessions.gameId, gameId),
        eq(adminSessions.sessionTokenHash, sessionHash),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!session) {
    return { valid: false };
  }

  return { valid: true, sessionId: session.id };
}

/**
 * Revokes all active admin sessions for a given game.
 */
export async function revokeAdminSessionsForGame(
  gameId: string,
  now: Date = new Date(),
): Promise<void> {
  const db = getDb();
  await db
    .update(adminSessions)
    .set({ revokedAt: now })
    .where(
      and(
        eq(adminSessions.gameId, gameId),
        isNull(adminSessions.revokedAt),
      ),
    );
}

/**
 * Returns true if at least one unclaimed-pairing has already been claimed
 * and remains unrevoked for the given game.
 */
export async function isGamePairingClaimed(gameId: string): Promise<boolean> {
  const db = getDb();
  const [claimed] = await db
    .select({ id: adminSessions.id })
    .from(adminSessions)
    .where(
      and(
        eq(adminSessions.gameId, gameId),
        isNotNull(adminSessions.claimedAt),
        isNull(adminSessions.revokedAt),
      ),
    )
    .limit(1);

  return Boolean(claimed);
}

/**
 * Issues a claimed admin session directly (used only after HOST_PIN verification
 * for controller recovery or resuming a game from /history).
 */
export async function createClaimedAdminSession(
  gameId: string,
  sessionTtlHours = 24,
  now: Date = new Date(),
): Promise<ClaimedAdminSession> {
  const sessionToken = generateRandomToken(32);
  const sessionTokenHash = hashToken(sessionToken);
  const expiresAt = new Date(
    now.getTime() + sessionTtlHours * 60 * 60 * 1000,
  );

  const db = getDb();
  const [created] = await db
    .insert(adminSessions)
    .values({
      gameId,
      pairingTokenHash: null,
      sessionTokenHash,
      claimedAt: now,
      expiresAt,
    })
    .returning();

  return {
    sessionId: created.id,
    gameId,
    sessionToken,
    expiresAt,
  };
}
