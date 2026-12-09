import { wordInputSchema, type WordInput } from "@/lib/validation/schemas";

export interface ParsedWordRow {
  rowNumber: number;
  raw: Record<string, string>;
  data: WordInput | null;
  errors: string[];
  isDuplicate: boolean;
  duplicateReason?: string;
}

export interface WordImportParseResult {
  delimiter: "," | "\t";
  rows: ParsedWordRow[];
  validWords: WordInput[];
  duplicateSpellings: string[];
  errors: Array<{ rowNumber: number; messages: string[] }>;
}

export interface WordPoolValidationResult {
  isValid: boolean;
  requiredWords: number;
  availableWordCount: number;
  bufferWords: number;
  hasLowBufferWarning: boolean;
  message: string;
}

const HEADER_ALIASES: Record<string, keyof WordInput> = {
  spelling: "spelling",
  word: "spelling",
  difficulty: "difficulty",
  level: "difficulty",
  hint_one: "hintOne",
  "hint one": "hintOne",
  hintone: "hintOne",
  hint1: "hintOne",
  hint_1: "hintOne",
  "hint 1": "hintOne",
  hint_two: "hintTwo",
  "hint two": "hintTwo",
  hinttwo: "hintTwo",
  hint2: "hintTwo",
  hint_2: "hintTwo",
  "hint 2": "hintTwo",
  definition: "definition",
  meaning: "definition",
  example_sentence: "exampleSentence",
  "example sentence": "exampleSentence",
  examplesentence: "exampleSentence",
  example: "exampleSentence",
  pronunciation_text: "pronunciationText",
  "pronunciation text": "pronunciationText",
  pronunciationtext: "pronunciationText",
  pronunciation: "pronunciationText",
  category: "category",
  topic: "category",
};

function parseDelimitedRecords(
  input: string,
  delimiter: "," | "\t",
): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  const text = input.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
      continue;
    }

    if (char === "\r" && nextChar === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      i += 1;
      continue;
    }

    if (char === "\n" || char === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      continue;
    }

    currentField += char;
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function detectDelimiter(rawText: string): "," | "\t" {
  const firstLine =
    rawText
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0) ?? "";
  return firstLine.includes("\t") ? "\t" : ",";
}

/**
 * Parses CSV or tab-separated pasted word lists, validates fields via Zod,
 * and flags duplicates within the file and against existing spellings.
 */
export function parseWordImportText(
  rawText: string,
  existingSpellings: readonly string[] = [],
): WordImportParseResult {
  const delimiter = detectDelimiter(rawText);
  const records = parseDelimitedRecords(rawText, delimiter);

  if (records.length === 0) {
    return {
      delimiter,
      rows: [],
      validWords: [],
      duplicateSpellings: [],
      errors: [{ rowNumber: 1, messages: ["Import text is empty."] }],
    };
  }

  const headerCells = records[0].map((header) =>
    header.trim().toLowerCase().replace(/\s+/g, " "),
  );
  const mappedHeaders = headerCells.map((h) => HEADER_ALIASES[h] ?? null);

  const hasSpellingHeader = mappedHeaders.includes("spelling");
  if (!hasSpellingHeader) {
    return {
      delimiter,
      rows: [],
      validWords: [],
      duplicateSpellings: [],
      errors: [
        {
          rowNumber: 1,
          messages: [
            "Missing required header column 'spelling' (required: spelling, difficulty, hint_one, hint_two, definition).",
          ],
        },
      ],
    };
  }

  const seenExisting = new Set(
    existingSpellings.map((s) => s.trim().toLowerCase()),
  );
  const seenInImport = new Set<string>();
  const rows: ParsedWordRow[] = [];
  const validWords: WordInput[] = [];
  const duplicateSpellings: string[] = [];
  const errors: Array<{ rowNumber: number; messages: string[] }> = [];

  for (let rowIndex = 1; rowIndex < records.length; rowIndex += 1) {
    const cells = records[rowIndex];
    const rowNumber = rowIndex + 1;
    const raw: Record<string, string> = {};
    const candidate: Record<string, unknown> = {};

    for (let col = 0; col < headerCells.length; col += 1) {
      const value = cells[col] ?? "";
      const originalHeader = headerCells[col] || `col_${col + 1}`;
      raw[originalHeader] = value;

      const mappedKey = mappedHeaders[col];
      if (mappedKey) {
        candidate[mappedKey] =
          mappedKey === "difficulty" ? value.trim().toLowerCase() : value;
      }
    }

    const parsed = wordInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      });
      rows.push({
        rowNumber,
        raw,
        data: null,
        errors: messages,
        isDuplicate: false,
      });
      errors.push({ rowNumber, messages });
      continue;
    }

    const normalizedSpelling = parsed.data.spelling.trim().toLowerCase();
    let isDuplicate = false;
    let duplicateReason: string | undefined;

    if (seenExisting.has(normalizedSpelling)) {
      isDuplicate = true;
      duplicateReason = `"${parsed.data.spelling}" already exists in this word pack.`;
    } else if (seenInImport.has(normalizedSpelling)) {
      isDuplicate = true;
      duplicateReason = `"${parsed.data.spelling}" appears multiple times in this import.`;
    }

    if (isDuplicate) {
      duplicateSpellings.push(parsed.data.spelling);
      const messages = [duplicateReason!];
      rows.push({
        rowNumber,
        raw,
        data: parsed.data,
        errors: messages,
        isDuplicate: true,
        duplicateReason,
      });
      errors.push({ rowNumber, messages });
      continue;
    }

    seenInImport.add(normalizedSpelling);
    validWords.push(parsed.data);
    rows.push({
      rowNumber,
      raw,
      data: parsed.data,
      errors: [],
      isDuplicate: false,
    });
  }

  return {
    delimiter,
    rows,
    validWords,
    duplicateSpellings,
    errors,
  };
}

/**
 * Validates that a word pack has at least `playerCount * rounds` words,
 * and warns if fewer than 5 extra buffer words remain for skips.
 */
export function validateWordPoolSize(
  availableWordCount: number,
  playerCount: number,
  rounds: number,
): WordPoolValidationResult {
  const requiredWords = Math.max(0, playerCount) * Math.max(0, rounds);
  const bufferWords = availableWordCount - requiredWords;
  const isValid = availableWordCount >= requiredWords && requiredWords > 0;
  const hasLowBufferWarning = isValid && bufferWords < 5;

  let message: string;
  if (!isValid) {
    message = `Word pool too small: need at least ${requiredWords} words (${playerCount} players × ${rounds} rounds), but only ${availableWordCount} available.`;
  } else if (hasLowBufferWarning) {
    message = `Word pool meets the ${requiredWords}-word minimum, with only ${bufferWords} extra word(s) for skips (recommended buffer: 5+).`;
  } else {
    message = `Word pool ready: ${availableWordCount} words available (${bufferWords} buffer words for skips).`;
  }

  return {
    isValid,
    requiredWords,
    availableWordCount,
    bufferWords,
    hasLowBufferWarning,
    message,
  };
}
