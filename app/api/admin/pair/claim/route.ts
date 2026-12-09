import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { getDb } from "@/lib/db";
import { games } from "@/lib/db/schema";
import { claimAdminPairingToken } from "@/lib/security/admin-sessions";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import {
  getAdminSessionCookieName,
  getCookieSecurityOptions,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

const claimSchema = z.object({
  pairingToken: z.string().trim().min(1, "Pairing token is required"),
});

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = claimSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Pairing token required." },
      400,
    );
  }

  try {
    const claimed = await claimAdminPairingToken(parsed.data.pairingToken);
    const db = getDb();
    const [game] = await db
      .select({ roomCode: games.roomCode })
      .from(games)
      .where(eq(games.id, claimed.gameId))
      .limit(1);

    if (!game) {
      return jsonNoStore({ error: "Game not found." }, 404);
    }

    const response = jsonNoStore(
      {
        gameId: claimed.gameId,
        roomCode: game.roomCode,
      },
      200,
    );

    response.cookies.set(
      getAdminSessionCookieName(game.roomCode),
      claimed.sessionToken,
      getCookieSecurityOptions(24 * 60 * 60),
    );

    return response;
  } catch (error) {
    return handleApiError(error, "Unable to claim pairing token.");
  }
}
