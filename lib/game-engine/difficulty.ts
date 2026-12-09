import type { Difficulty, DifficultyMode } from "@/lib/db/schema";

const FALLBACK_ORDER: Record<Difficulty, readonly Difficulty[]> = {
  easy: ["easy", "medium", "hard"],
  medium: ["medium", "easy", "hard"],
  hard: ["hard", "medium", "easy"],
};

/**
 * Determines the target difficulty tier for a round.
 * In `mixed` mode, all players in the same round share the same tier:
 * - Rounds 1-3 of 10 (<= 30%): easy
 * - Rounds 4-7 of 10 (<= 70%): medium
 * - Rounds 8-10 of 10 (> 70%): hard
 * - Tie-breaker rounds (> totalRounds): hard
 */
export function getTargetDifficultyForRound(
  mode: DifficultyMode,
  currentRound: number,
  totalRounds: number,
): Difficulty {
  if (mode !== "mixed") {
    return mode;
  }

  if (currentRound > totalRounds || totalRounds <= 0) {
    return "hard";
  }

  const ratio = currentRound / totalRounds;
  if (ratio <= 0.3) {
    return "easy";
  }
  if (ratio <= 0.7) {
    return "medium";
  }
  return "hard";
}

/**
 * Picks the target difficulty if available words exist, otherwise falls back
 * cleanly to remaining difficulty tiers. Returns null if the pool is empty.
 */
export function resolveAvailableDifficulty(
  target: Difficulty,
  availableCounts: Record<Difficulty, number>,
): Difficulty | null {
  for (const tier of FALLBACK_ORDER[target]) {
    if (availableCounts[tier] > 0) {
      return tier;
    }
  }
  return null;
}
