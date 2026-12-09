import { MAX_GAME_ROUNDS, MIN_GAME_ROUNDS } from "@/lib/validation/schemas";

export interface RoundAdjustmentBounds {
  minAllowedRounds: number;
  maxSupportedRounds: number;
  remainingCurrentRoundTurns: number;
}

export function computeRoundAdjustmentBounds(params: {
  currentRound: number;
  activePlayerCount: number;
  drawnInCurrentRoundCount: number;
  availableWordsCount: number;
}): RoundAdjustmentBounds {
  const {
    currentRound,
    activePlayerCount,
    drawnInCurrentRoundCount,
    availableWordsCount,
  } = params;

  const minAllowedRounds = Math.max(MIN_GAME_ROUNDS, currentRound);

  if (activePlayerCount <= 0) {
    return {
      minAllowedRounds,
      maxSupportedRounds: minAllowedRounds,
      remainingCurrentRoundTurns: 0,
    };
  }

  if (currentRound <= 0) {
    return {
      minAllowedRounds,
      maxSupportedRounds: Math.min(
        MAX_GAME_ROUNDS,
        Math.floor(availableWordsCount / activePlayerCount),
      ),
      remainingCurrentRoundTurns: 0,
    };
  }

  const remainingCurrentRoundTurns = Math.max(
    0,
    activePlayerCount - drawnInCurrentRoundCount,
  );
  const additionalFutureRounds = Math.max(
    0,
    Math.floor(
      (availableWordsCount - remainingCurrentRoundTurns) / activePlayerCount,
    ),
  );

  return {
    minAllowedRounds,
    maxSupportedRounds: Math.min(
      MAX_GAME_ROUNDS,
      currentRound + additionalFutureRounds,
    ),
    remainingCurrentRoundTurns,
  };
}

export function computeRemainingTurnsNeededForRounds(params: {
  currentRound: number;
  newTotalRounds: number;
  activePlayerCount: number;
  remainingCurrentRoundTurns: number;
}): number {
  const {
    currentRound,
    newTotalRounds,
    activePlayerCount,
    remainingCurrentRoundTurns,
  } = params;

  if (currentRound <= 0) {
    return newTotalRounds * activePlayerCount;
  }

  const futureRounds = Math.max(0, newTotalRounds - currentRound);
  return remainingCurrentRoundTurns + futureRounds * activePlayerCount;
}
