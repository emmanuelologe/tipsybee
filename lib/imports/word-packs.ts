import "server-only";

import { asc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { wordPacks, words, type Word, type WordPack } from "@/lib/db/schema";
import {
  createWordPackSchema,
  updateWordSchema,
  wordInputSchema,
  type CreateWordPackInput,
  type UpdateWordInput,
  type WordInput,
} from "@/lib/validation/schemas";

export class WordPackError extends Error {
  readonly code:
    | "WORD_PACK_NOT_FOUND"
    | "WORD_NOT_FOUND"
    | "DUPLICATE_WORD"
    | "VALIDATION_ERROR";
  readonly httpStatus: number;

  constructor(
    code:
      | "WORD_PACK_NOT_FOUND"
      | "WORD_NOT_FOUND"
      | "DUPLICATE_WORD"
      | "VALIDATION_ERROR",
    message: string,
    httpStatus = 400,
  ) {
    super(message);
    this.name = "WordPackError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface WordPackSummary extends WordPack {
  totalWords: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
}

export interface WordPackWithWords extends WordPack {
  words: Word[];
}

function assertNoDuplicateSpellings(
  incomingWords: readonly WordInput[],
  existingSpellings: readonly string[] = [],
): void {
  const seen = new Set(existingSpellings.map((s) => s.trim().toLowerCase()));
  for (const item of incomingWords) {
    const key = item.spelling.trim().toLowerCase();
    if (seen.has(key)) {
      throw new WordPackError(
        "DUPLICATE_WORD",
        `Duplicate word "${item.spelling}" in word pack.`,
        409,
      );
    }
    seen.add(key);
  }
}

export async function createWordPack(
  input: CreateWordPackInput,
): Promise<WordPackWithWords> {
  const parsed = createWordPackSchema.safeParse(input);
  if (!parsed.success) {
    throw new WordPackError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid word pack input.",
      400,
    );
  }

  assertNoDuplicateSpellings(parsed.data.words);

  const db = getDb();
  return db.transaction(async (tx) => {
    const [pack] = await tx
      .insert(wordPacks)
      .values({
        name: parsed.data.name,
        description: parsed.data.description,
      })
      .returning();

    let insertedWords: Word[] = [];
    if (parsed.data.words.length > 0) {
      insertedWords = await tx
        .insert(words)
        .values(
          parsed.data.words.map((w) => ({
            wordPackId: pack.id,
            spelling: w.spelling,
            difficulty: w.difficulty,
            hintOne: w.hintOne,
            hintTwo: w.hintTwo,
            definition: w.definition,
            exampleSentence: w.exampleSentence ?? null,
            pronunciationText: w.pronunciationText ?? null,
            category: w.category ?? null,
          })),
        )
        .returning();
    }

    return { ...pack, words: insertedWords };
  });
}

export async function listWordPacks(): Promise<WordPackSummary[]> {
  const db = getDb();
  const packs = await db
    .select()
    .from(wordPacks)
    .orderBy(asc(wordPacks.name));

  const allWords = await db
    .select({
      wordPackId: words.wordPackId,
      difficulty: words.difficulty,
    })
    .from(words);

  const statsByPack = new Map<
    string,
    { total: number; easy: number; medium: number; hard: number }
  >();

  for (const w of allWords) {
    const entry = statsByPack.get(w.wordPackId) ?? {
      total: 0,
      easy: 0,
      medium: 0,
      hard: 0,
    };
    entry.total += 1;
    entry[w.difficulty] += 1;
    statsByPack.set(w.wordPackId, entry);
  }

  return packs.map((pack) => {
    const stats = statsByPack.get(pack.id) ?? {
      total: 0,
      easy: 0,
      medium: 0,
      hard: 0,
    };
    return {
      ...pack,
      totalWords: stats.total,
      easyCount: stats.easy,
      mediumCount: stats.medium,
      hardCount: stats.hard,
    };
  });
}

export async function getWordPackById(
  wordPackId: string,
): Promise<WordPackWithWords | null> {
  const db = getDb();
  const [pack] = await db
    .select()
    .from(wordPacks)
    .where(eq(wordPacks.id, wordPackId))
    .limit(1);

  if (!pack) {
    return null;
  }

  const packWords = await db
    .select()
    .from(words)
    .where(eq(words.wordPackId, wordPackId))
    .orderBy(asc(words.difficulty), asc(words.spelling));

  return { ...pack, words: packWords };
}

export async function addWordsToPack(
  wordPackId: string,
  incomingWords: WordInput[],
): Promise<Word[]> {
  const validated = incomingWords.map((w) => {
    const parsed = wordInputSchema.safeParse(w);
    if (!parsed.success) {
      throw new WordPackError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid word input.",
        400,
      );
    }
    return parsed.data;
  });

  if (validated.length === 0) {
    return [];
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const [pack] = await tx
      .select()
      .from(wordPacks)
      .where(eq(wordPacks.id, wordPackId))
      .limit(1);

    if (!pack) {
      throw new WordPackError(
        "WORD_PACK_NOT_FOUND",
        "Word pack not found.",
        404,
      );
    }

    const existing = await tx
      .select({ spelling: words.spelling })
      .from(words)
      .where(eq(words.wordPackId, wordPackId));

    assertNoDuplicateSpellings(
      validated,
      existing.map((e) => e.spelling),
    );

    const inserted = await tx
      .insert(words)
      .values(
        validated.map((w) => ({
          wordPackId,
          spelling: w.spelling,
          difficulty: w.difficulty,
          hintOne: w.hintOne,
          hintTwo: w.hintTwo,
          definition: w.definition,
          exampleSentence: w.exampleSentence ?? null,
          pronunciationText: w.pronunciationText ?? null,
          category: w.category ?? null,
        })),
      )
      .returning();

    await tx
      .update(wordPacks)
      .set({ updatedAt: new Date() })
      .where(eq(wordPacks.id, wordPackId));

    return inserted;
  });
}

export async function updateWordInPack(
  wordId: string,
  patch: UpdateWordInput,
): Promise<Word> {
  const parsed = updateWordSchema.safeParse(patch);
  if (!parsed.success) {
    throw new WordPackError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid word update.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(words)
      .where(eq(words.id, wordId))
      .limit(1);

    if (!existing) {
      throw new WordPackError("WORD_NOT_FOUND", "Word not found.", 404);
    }

    if (
      parsed.data.spelling &&
      parsed.data.spelling.trim().toLowerCase() !==
        existing.spelling.trim().toLowerCase()
    ) {
      const siblings = await tx
        .select({ spelling: words.spelling })
        .from(words)
        .where(eq(words.wordPackId, existing.wordPackId));

      const duplicate = siblings.some(
        (s) =>
          s.spelling.trim().toLowerCase() ===
          parsed.data.spelling!.trim().toLowerCase(),
      );
      if (duplicate) {
        throw new WordPackError(
          "DUPLICATE_WORD",
          `Word "${parsed.data.spelling}" already exists in this pack.`,
          409,
        );
      }
    }

    const [updated] = await tx
      .update(words)
      .set(parsed.data)
      .where(eq(words.id, wordId))
      .returning();

    await tx
      .update(wordPacks)
      .set({ updatedAt: new Date() })
      .where(eq(wordPacks.id, existing.wordPackId));

    return updated;
  });
}

export async function deleteWordFromPack(wordId: string): Promise<void> {
  const db = getDb();
  const [deleted] = await db
    .delete(words)
    .where(eq(words.id, wordId))
    .returning();

  if (!deleted) {
    throw new WordPackError("WORD_NOT_FOUND", "Word not found.", 404);
  }

  await db
    .update(wordPacks)
    .set({ updatedAt: new Date() })
    .where(eq(wordPacks.id, deleted.wordPackId));
}

export async function deleteWordPack(wordPackId: string): Promise<void> {
  const db = getDb();
  const [deleted] = await db
    .delete(wordPacks)
    .where(eq(wordPacks.id, wordPackId))
    .returning();

  if (!deleted) {
    throw new WordPackError("WORD_PACK_NOT_FOUND", "Word pack not found.", 404);
  }
}
