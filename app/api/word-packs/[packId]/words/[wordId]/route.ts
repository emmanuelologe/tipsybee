import type { NextRequest } from "next/server";
import { z } from "zod";

import { deleteWordFromPack, updateWordInPack } from "@/lib/imports/word-packs";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { hasWordBankAccess } from "@/lib/security/cookies";
import { updateWordSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ packId: string; wordId: string }> },
) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  const { wordId } = await context.params;
  if (!uuidSchema.safeParse(wordId).success) {
    return jsonNoStore({ error: "Invalid word ID." }, 400);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = updateWordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Invalid word update." },
      400,
    );
  }

  try {
    const word = await updateWordInPack(wordId, parsed.data);
    return jsonNoStore({ word });
  } catch (error) {
    return handleApiError(error, "Unable to update word.");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ packId: string; wordId: string }> },
) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  const { wordId } = await context.params;
  if (!uuidSchema.safeParse(wordId).success) {
    return jsonNoStore({ error: "Invalid word ID." }, 400);
  }

  try {
    await deleteWordFromPack(wordId);
    return jsonNoStore({ deleted: true });
  } catch (error) {
    return handleApiError(error, "Unable to delete word.");
  }
}
