import type { Difficulty } from "@/lib/db/schema";

export type TipsyModeType = "shots" | "sips" | "off";

export interface TipsyModeConfig {
  mode: TipsyModeType;
  easyMiss: number;
  mediumMiss: number;
  hardMiss: number;
  failedSteal: number;
  successfulStealAssign: number;
}

export const DEFAULT_TIPSY_MODE: TipsyModeConfig = {
  mode: "shots",
  easyMiss: 2,
  mediumMiss: 1,
  hardMiss: 0.5,
  failedSteal: 1,
  successfulStealAssign: 1,
};

export function toHalfUnit(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.round(value * 2) / 2);
}

/**
 * Serializes a drink delta or total to fixed 1-decimal PostgreSQL `numeric(6, 1)`.
 * Preserves negative sign for `undo_reversal` events.
 */
export function toDbDrinkDecimal(value: number): string {
  if (!Number.isFinite(value)) {
    return "0.0";
  }
  return (Math.round(value * 2) / 2).toFixed(1);
}

export function parseDbDrinkDecimal(
  raw: string | number | null | undefined,
): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw * 2) / 2 : 0;
  }
  if (typeof raw === "string") {
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? Math.round(parsed * 2) / 2 : 0;
  }
  return 0;
}

export function normalizeTipsyMode(
  raw?: Partial<TipsyModeConfig> | null,
): TipsyModeConfig {
  return {
    mode:
      raw?.mode === "shots" || raw?.mode === "sips" || raw?.mode === "off"
        ? raw.mode
        : DEFAULT_TIPSY_MODE.mode,
    easyMiss:
      raw?.easyMiss !== undefined
        ? toHalfUnit(raw.easyMiss)
        : DEFAULT_TIPSY_MODE.easyMiss,
    mediumMiss:
      raw?.mediumMiss !== undefined
        ? toHalfUnit(raw.mediumMiss)
        : DEFAULT_TIPSY_MODE.mediumMiss,
    hardMiss:
      raw?.hardMiss !== undefined
        ? toHalfUnit(raw.hardMiss)
        : DEFAULT_TIPSY_MODE.hardMiss,
    failedSteal:
      raw?.failedSteal !== undefined
        ? toHalfUnit(raw.failedSteal)
        : DEFAULT_TIPSY_MODE.failedSteal,
    successfulStealAssign:
      raw?.successfulStealAssign !== undefined
        ? toHalfUnit(raw.successfulStealAssign)
        : DEFAULT_TIPSY_MODE.successfulStealAssign,
  };
}

export function getTurnMissDrinks(
  difficulty: Difficulty,
  config: TipsyModeConfig,
): number {
  if (config.mode === "off") {
    return 0;
  }
  switch (difficulty) {
    case "easy":
      return toHalfUnit(config.easyMiss);
    case "medium":
      return toHalfUnit(config.mediumMiss);
    case "hard":
      return toHalfUnit(config.hardMiss);
  }
}

export function getFailedStealDrinks(config: TipsyModeConfig): number {
  if (config.mode === "off") {
    return 0;
  }
  return toHalfUnit(config.failedSteal);
}

export function getSuccessfulStealAssignDrinks(
  config: TipsyModeConfig,
): number {
  if (config.mode === "off") {
    return 0;
  }
  return toHalfUnit(config.successfulStealAssign);
}

export function formatDrinkAmount(
  amount: number,
  mode: TipsyModeType,
): string {
  if (mode === "off") {
    return "";
  }

  const rounded = toHalfUnit(amount);
  const whole = Math.floor(rounded);
  const hasHalf = Math.abs(rounded - whole - 0.5) < 1e-6;

  let numStr: string;
  if (rounded === 0.5) {
    numStr = "½";
  } else if (hasHalf) {
    numStr = `${whole}½`;
  } else {
    numStr = `${whole}`;
  }

  const singular = mode === "shots" ? "Shot" : "Sip";
  const plural = mode === "shots" ? "Shots" : "Sips";
  const unit = rounded > 0 && rounded <= 1 ? singular : plural;

  return `${numStr} ${unit}`;
}

export function getMostTipsyPlayers<T extends { drinksAssigned: number }>(
  players: readonly T[],
): T[] {
  let maxDrinks = 0;
  for (const player of players) {
    if (player.drinksAssigned > maxDrinks) {
      maxDrinks = player.drinksAssigned;
    }
  }
  if (maxDrinks <= 0) {
    return [];
  }
  return players.filter((p) => Math.abs(p.drinksAssigned - maxDrinks) < 1e-6);
}
