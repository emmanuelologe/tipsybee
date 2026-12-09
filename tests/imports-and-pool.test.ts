import { describe, expect, it } from "vitest";

import {
  getTargetDifficultyForRound,
  resolveAvailableDifficulty,
} from "@/lib/game-engine/difficulty";
import {
  parseWordImportText,
  validateWordPoolSize,
} from "@/lib/imports/parser";

describe("CSV/paste import parser, pool validation, and mixed difficulty", () => {
  it("parses CSV with quoted fields, optional columns, and detects duplicates", () => {
    const csv = [
      "spelling,difficulty,hint_one,hint_two,definition,example_sentence,category",
      '"Accommodate",hard,"Double c and double m","11 letters","Provide lodging or space for","This hall can accommodate 200 guests.",Vocabulary',
      "accommodate,hard,Repeat,11 letters,Duplicate entry,,",
      "ExistingWord,easy,Hint 1,Hint 2,Already in pack,,",
      "BadRow,invalid_tier,Hint 1,Hint 2,Bad difficulty,,",
      "Rhythm,medium,No standard vowels,Starts with Rh,A strong regular repeated pattern,,Music",
    ].join("\r\n");

    const result = parseWordImportText(csv, ["existingword"]);
    expect(result.delimiter).toBe(",");
    expect(result.validWords).toHaveLength(2);
    expect(result.validWords.map((w) => w.spelling)).toEqual([
      "Accommodate",
      "Rhythm",
    ]);
    expect(result.duplicateSpellings).toEqual(["accommodate", "ExistingWord"]);
    expect(result.errors).toHaveLength(3);
  });

  it("parses tab-separated pasted data", () => {
    const tsv = [
      "spelling\tdifficulty\thint_one\thint_two\tdefinition",
      "Honeycomb\teasy\tMade by bees\t9 letters\tHexagonal wax cells",
    ].join("\n");

    const result = parseWordImportText(tsv);
    expect(result.delimiter).toBe("\t");
    expect(result.validWords).toHaveLength(1);
    expect(result.validWords[0].spelling).toBe("Honeycomb");
    expect(result.errors).toHaveLength(0);
  });

  it("accepts both snake_case and camelCase CSV headers identically", () => {
    const snakeCsv = [
      "spelling,difficulty,hint_one,hint_two,definition,example_sentence,pronunciation_text,category",
      "Nectar,easy,Sweet liquid,6 letters,Sugary fluid produced by flowers.,Bees collect nectar.,nek-tar,Nature",
    ].join("\n");

    const camelCsv = [
      "spelling,difficulty,hintOne,hintTwo,definition,exampleSentence,pronunciationText,category",
      "Nectar,easy,Sweet liquid,6 letters,Sugary fluid produced by flowers.,Bees collect nectar.,nek-tar,Nature",
    ].join("\n");

    const snakeResult = parseWordImportText(snakeCsv);
    const camelResult = parseWordImportText(camelCsv);

    expect(snakeResult.errors).toHaveLength(0);
    expect(camelResult.errors).toHaveLength(0);
    expect(camelResult.validWords).toEqual(snakeResult.validWords);
  });

  it("validates word pool size and < 5 buffer warning", () => {
    const tooSmall = validateWordPoolSize(19, 2, 10);
    expect(tooSmall.isValid).toBe(false);
    expect(tooSmall.requiredWords).toBe(20);

    const lowBuffer = validateWordPoolSize(24, 2, 10);
    expect(lowBuffer.isValid).toBe(true);
    expect(lowBuffer.bufferWords).toBe(4);
    expect(lowBuffer.hasLowBufferWarning).toBe(true);

    const healthy = validateWordPoolSize(25, 2, 10);
    expect(healthy.isValid).toBe(true);
    expect(healthy.bufferWords).toBe(5);
    expect(healthy.hasLowBufferWarning).toBe(false);
  });

  it("assigns round-matched Mixed difficulty and falls back cleanly", () => {
    expect(getTargetDifficultyForRound("mixed", 1, 10)).toBe("easy");
    expect(getTargetDifficultyForRound("mixed", 3, 10)).toBe("easy");
    expect(getTargetDifficultyForRound("mixed", 4, 10)).toBe("medium");
    expect(getTargetDifficultyForRound("mixed", 7, 10)).toBe("medium");
    expect(getTargetDifficultyForRound("mixed", 8, 10)).toBe("hard");
    expect(getTargetDifficultyForRound("mixed", 10, 10)).toBe("hard");
    expect(getTargetDifficultyForRound("mixed", 11, 10)).toBe("hard");

    expect(
      resolveAvailableDifficulty("medium", { easy: 3, medium: 0, hard: 2 }),
    ).toBe("easy");
    expect(
      resolveAvailableDifficulty("hard", { easy: 1, medium: 0, hard: 0 }),
    ).toBe("easy");
    expect(
      resolveAvailableDifficulty("easy", { easy: 0, medium: 0, hard: 0 }),
    ).toBeNull();
  });
});
