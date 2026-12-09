import type { NextRequest } from "next/server";

import { isGamePairingClaimed } from "@/lib/security/admin-sessions";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import {
  hasValidHostSession,
  resolveGameMetaByRoomCode,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  if (!(await hasValidHostSession(request))) {
    return jsonNoStore(
      { error: "Host authentication required.", code: "HOST_AUTH_REQUIRED" },
      401,
    );
  }

  const { code } = await context.params;
  try {
    const game = await resolveGameMetaByRoomCode(code);
    if (!game) {
      return jsonNoStore({ error: "Game room not found." }, 404);
    }

    const claimed = await isGamePairingClaimed(game.id);
    return jsonNoStore({
      gameId: game.id,
      roomCode: game.roomCode,
      claimed,
    });
  } catch (error) {
    return handleApiError(error, "Unable to check pairing status.");
  }
}
