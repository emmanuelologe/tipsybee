import { describe, expect, it } from "vitest";

import {
  calculateScheduledTurnPoints,
  calculateStealPoints,
  rankPlayers,
  roundHalfUpRatio,
} from "@/lib/scoring";

describe("scoring rules (TIPSYBEE_PID.md Section 7)", () => {
  it("computes exact Easy, Medium, and Hard points table", () => {
    expect(calculateScheduledTurnPoints("easy", 0)).toBe(10);
    expect(calculateScheduledTurnPoints("easy", 1)).toBe(8);
    expect(calculateScheduledTurnPoints("easy", 2)).toBe(5);
    expect(calculateStealPoints("easy")).toBe(5);

    expect(calculateScheduledTurnPoints("medium", 0)).toBe(20);
    expect(calculateScheduledTurnPoints("medium", 1)).toBe(15);
    expect(calculateScheduledTurnPoints("medium", 2)).toBe(10);
    expect(calculateStealPoints("medium")).toBe(10);

    expect(calculateScheduledTurnPoints("hard", 0)).toBe(30);
    expect(calculateScheduledTurnPoints("hard", 1)).toBe(23);
    expect(calculateScheduledTurnPoints("hard", 2)).toBe(15);
    expect(calculateStealPoints("hard")).toBe(15);
  });

  it("rounds exact .5 halves upward", () => {
    expect(roundHalfUpRatio(10, 3, 4)).toBe(8); // 7.5 -> 8
    expect(roundHalfUpRatio(30, 3, 4)).toBe(23); // 22.5 -> 23
    expect(roundHalfUpRatio(15, 1, 2)).toBe(8); // 7.5 -> 8
    expect(roundHalfUpRatio(13, 3, 4)).toBe(10); // 9.75 -> 10
    expect(roundHalfUpRatio(9, 3, 4)).toBe(7); // 6.75 -> 7
  });

  it("ranks players with competition ties and detects first-place ties", () => {
    const tie = rankPlayers([
      { id: "p1", totalScore: 30 },
      { id: "p2", totalScore: 30 },
      { id: "p3", totalScore: 15 },
    ]);

    expect(tie.isTiedForFirst).toBe(true);
    expect(tie.leaders.map((l) => l.id)).toEqual(["p1", "p2"]);
    expect(tie.ranked.map((r) => [r.id, r.rank])).toEqual([
      ["p1", 1],
      ["p2", 1],
      ["p3", 3],
    ]);

    const soleWinner = rankPlayers([
      { id: "p1", totalScore: 20 },
      { id: "p2", totalScore: 35 },
      { id: "p3", totalScore: 20 },
    ]);

    expect(soleWinner.isTiedForFirst).toBe(false);
    expect(soleWinner.leaders.map((l) => l.id)).toEqual(["p2"]);
    expect(soleWinner.ranked.map((r) => [r.id, r.rank])).toEqual([
      ["p2", 1],
      ["p1", 2],
      ["p3", 2],
    ]);
  });
});
