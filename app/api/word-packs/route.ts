import type { NextRequest } from "next/server";

import { createWordPack, listWordPacks } from "@/lib/imports/word-packs";
import { handleApiError, jsonNoStore } from "@/lib/security/api-response";
import { hasWordBankAccess } from "@/lib/security/cookies";
import { createWordPackSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  try {
    const packs = await listWordPacks();
    return jsonNoStore({ packs });
  } catch (error) {
    return handleApiError(error, "Unable to list word packs.");
  }
}

export async function POST(request: NextRequest) {
  const roomCode = request.nextUrl.searchParams.get("roomCode") ?? undefined;
  if (!(await hasWordBankAccess(request, roomCode))) {
    return jsonNoStore(
      { error: "Host or admin authorization required.", code: "UNAUTHORIZED" },
      401,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON body." }, 400);
  }

  const parsed = createWordPackSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: parsed.error.issues[0]?.message ?? "Invalid word pack payload." },
      400,
    );
  }

  try {
    const pack = await createWordPack(parsed.data);
    return jsonNoStore({ pack }, 201);
  } catch (error) {
    return handleApiError(error, "Unable to create word pack.");
  }
}
