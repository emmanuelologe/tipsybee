import type { NextRequest } from "next/server";
import { z } from "zod";

import { endGameEarly } from "@/lib/game-engine";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import {
  hasValidHostSession,
  resolveGameMetaByRoomCode,
} from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

const endGameBodySchema = z
  .object({
    finalStatus: z.enum(["completed", "abandoned"]).optional(),
  })
  .optional();

export async function POST(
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
  let finalStatus: "completed" | "abandoned" = "completed";

  try {
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      const parsed = endGameBodySchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        return jsonNoStore({ error: "Invalid end-game payload." }, 400);
      }
      if (parsed.data?.finalStatus) {
        finalStatus = parsed.data.finalStatus;
      }
    }
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  try {
    const game = await resolveGameMetaByRoomCode(code);
    if (!game) {
      return jsonNoStore({ error: "Game room not found." }, 404);
    }

    const state = await endGameEarly(game.id, game.stateVersion, finalStatus);
    return jsonNoStore({ state });
  } catch (error) {
    return handleApiError(error, "Unable to end game.");
  }
}
