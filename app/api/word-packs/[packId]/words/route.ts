import type { NextRequest } from "next/server";
import { z } from "zod";

import { addWordsToPack } from "@/lib/imports/word-packs";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { hasWordBankAccess } from "@/lib/security/cookies";
import { wordInputSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();
const addWordsPayloadSchema = z.object({
  words: z.array(wordInputSchema).min(1, "At least one word is required"),
});

export async function POST(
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = addWordsPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Invalid words payload." },
      400,
    );
  }

  try {
    const inserted = await addWordsToPack(packId, parsed.data.words);
    return jsonNoStore({ words: inserted }, 201);
  } catch (error) {
    return handleApiError(error, "Unable to add words to pack.");
  }
}
