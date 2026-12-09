import type { NextRequest } from "next/server";
import { z } from "zod";

import { deleteWordPack, getWordPackById } from "@/lib/imports/word-packs";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { hasWordBankAccess } from "@/lib/security/cookies";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ packId: string }> },
) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  const { packId } = await context.params;
  if (!uuidSchema.safeParse(packId).success) {
    return jsonNoStore({ error: "Invalid word pack ID." }, 400);
  }

  try {
    const pack = await getWordPackById(packId);
    if (!pack) {
      return jsonNoStore({ error: "Word pack not found." }, 404);
    }
    return jsonNoStore({ pack });
  } catch (error) {
    return handleApiError(error, "Unable to load word pack.");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ packId: string }> },
) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  const { packId } = await context.params;
  if (!uuidSchema.safeParse(packId).success) {
    return jsonNoStore({ error: "Invalid word pack ID." }, 400);
  }

  try {
    await deleteWordPack(packId);
    return jsonNoStore({ deleted: true });
  } catch (error) {
    return handleApiError(error, "Unable to delete word pack.");
  }
}
