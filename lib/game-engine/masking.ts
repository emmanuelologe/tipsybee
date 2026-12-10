function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildMaskingRegexes(spelling: string): RegExp[] {
  const clean = spelling.trim();
  if (!clean) {
    return [];
  }

  const lower = clean.toLowerCase();
  const variants = new Set<string>();

  // Base word + regular suffixes/possessives.
  variants.add(
    `${escapeRegex(clean)}(?:['’]s|s|es|ed|d|ing|er|ers|est|ly|ness|ment|ion|ions)?`,
  );

  // Consonant + y -> ies, ied, ier, iest, ily (e.g., mystery -> mysteries, happy -> happier)
  if (lower.length >= 4 && lower.endsWith("y")) {
    const stem = clean.slice(0, -1);
    variants.add(`${escapeRegex(stem)}i(?:es|ed|er|est|ly)`);
  }

  // Trailing silent e -> ing, ed, er, ers, ion, ions (e.g., create -> creating)
  if (lower.length >= 4 && lower.endsWith("e")) {
    const stem = clean.slice(0, -1);
    variants.add(`${escapeRegex(stem)}(?:ing|ed|er|ers|ion|ions)`);
  }

  // Doubled final consonant (e.g., regret -> regretting, regretted)
  if (lower.length >= 4) {
    const lastChar = lower[lower.length - 1];
    if (/[bcdfghjklmnpqrstvwxyz]/.test(lastChar)) {
      variants.add(
        `${escapeRegex(clean)}${escapeRegex(lastChar)}(?:ing|ed|er|ers)`,
      );
    }
  }

  const union = Array.from(variants).join("|");
  return [new RegExp(`(?<![A-Za-z])(?:${union})(?![A-Za-z])`, "gi")];
}

/**
 * Masks every case-insensitive occurrence (and common English inflections)
 * of `spelling` in an example sentence with `______` so the spelling never leaks
 * on the public TV before explicit answer reveal.
 */
export function maskSpellingInSentence(
  sentence: string | null | undefined,
  spelling: string,
): string | null {
  if (!sentence) {
    return null;
  }

  const trimmedSpelling = spelling.trim();
  if (!trimmedSpelling) {
    return sentence;
  }

  let masked = sentence;
  for (const pattern of buildMaskingRegexes(trimmedSpelling)) {
    masked = masked.replace(pattern, "______");
  }
  return masked;
}
