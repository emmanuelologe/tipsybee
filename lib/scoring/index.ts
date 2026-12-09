import type { Difficulty, ScoringConfig } from "@/lib/db/schema";

export const DEFAULT_SCORING_CONFIG: Readonly<ScoringConfig> = {
  easy: 10,
  medium: 20,
  hard: 30,
};

/**
 * Rounds (base * numerator / denominator) to nearest whole integer,
 * rounding exact halves (.5) upward per TIPSYBEE_PID.md Section 7.
 */
export function roundHalfUpRatio(
  base: number,
  numerator: number,
  denominator: number,
): number {
  return Math.floor(
    (base * numerator + Math.floor(denominator / 2)) / denominator,
  );
}

/**
 * Returns base points for a given difficulty tier.
 */
export function getBasePoints(
  difficulty: Difficulty,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  return config[difficulty];
}

/**
 * Calculates points awarded for a correct scheduled turn:
 * - 0 hints: 100%
 * - 1 hint: 75% (rounded half-up)
 * - 2 hints: 50% (rounded half-up)
 */
export function calculateScheduledTurnPoints(
  difficulty: Difficulty,
  hintsUsed: number,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  const base = getBasePoints(difficulty, config);

  if (hintsUsed <= 0) {
    return base;
  }
  if (hintsUsed === 1) {
    return roundHalfUpRatio(base, 3, 4);
  }
  return roundHalfUpRatio(base, 1, 2);
}

/**
 * Calculates points awarded for a successful steal:
 * flat 50% of base points, unaffected by prior hints revealed on the turn.
 */
export function calculateStealPoints(
  difficulty: Difficulty,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  const base = getBasePoints(difficulty, config);
  return roundHalfUpRatio(base, 1, 2);
}

export interface RankedPlayerResult<T extends { id: string; totalScore: number }> {
  ranked: Array<T & { rank: number }>;
  leaders: Array<T & { rank: number }>;
  isTiedForFirst: boolean;
}

/**
 * Sorts players descending by score (preserving input order for ties) and
 * computes competition ranking (1, 1, 3) plus first-place tie status.
 */
export function rankPlayers<T extends { id: string; totalScore: number }>(
  players: readonly T[],
): RankedPlayerResult<T> {
  if (players.length === 0) {
    return { ranked: [], leaders: [], isTiedForFirst: false };
  }

  const sorted = [...players].sort((a, b) => b.totalScore - a.totalScore);
  const ranked: Array<T & { rank: number }> = [];

  let currentRank = 1;
  for (let i = 0; i < sorted.length; i += 1) {
    const player = sorted[i];
    if (i > 0 && player.totalScore < sorted[i - 1].totalScore) {
      currentRank = i + 1;
    }
    ranked.push({ ...player, rank: currentRank });
  }

  const leaders = ranked.filter((entry) => entry.rank === 1);
  return {
    ranked,
    leaders,
    isTiedForFirst: leaders.length > 1,
  };
}
