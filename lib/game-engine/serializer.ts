import type {
  AnswerResult,
  Difficulty,
  DrinkEvent,
  Game,
  GameEvent,
  GamePhase,
  GamePlayer,
  GameSettings,
  GameStatus,
  GameWord,
  ScoreEvent,
  StealAttempt,
  StealResult,
  StealStatus,
  Turn,
  TurnStatus,
} from "@/lib/db/schema";
import { rankPlayers } from "@/lib/scoring";
import { getRemainingTimeSeconds, isTimerExpired } from "@/lib/timer";
import {
  formatDrinkAmount,
  getFailedStealDrinks,
  getSuccessfulStealAssignDrinks,
  getTurnMissDrinks,
  normalizeTipsyMode,
  parseDbDrinkDecimal,
  type TipsyModeConfig,
  type TipsyModeType,
} from "@/lib/tipsy";
import { maskSpellingInSentence } from "./masking";
import { computeRoundAdjustmentBounds } from "./rounds";

export interface GameSnapshot {
  game: Game;
  players: GamePlayer[];
  words: GameWord[];
  turns: Turn[];
  steals: StealAttempt[];
  scoreEvents: ScoreEvent[];
  drinkEvents?: DrinkEvent[];
  latestUndoableEvent?: GameEvent | null;
}

export interface PlayerLeaderboardEntry {
  id: string;
  displayName: string;
  playingOrder: number;
  isActive: boolean;
  totalScore: number;
  drinksAssigned: number;
  rank: number;
  correctCount: number;
  incorrectCount: number;
  stealsSucceeded: number;
  stealsFailed: number;
  pointsByRound: Record<number, number>;
}

export interface PublicTurnState {
  id: string;
  roundNumber: number;
  turnStatus: TurnStatus;
  difficulty: Difficulty;
  category: string | null;
  definition: string;
  /** Masked with ______ while isWordRevealed === false; unmasked after reveal. */
  exampleSentence: string | null;
  revealedHints: string[];
  hintsUsed: number;
  isWordRevealed: boolean;
  /** Strictly null until isWordRevealed === true. */
  spelling: string | null;
  /** Passed strictly for TV audio playback; never rendered in DOM before reveal. */
  pronunciationPayload: string;
  pronunciationCount: number;
  answerResult: AnswerResult | null;
  pointsAwarded: number;
}

export interface PublicStealState {
  id: string;
  originalTurnId: string;
  volunteerPlayerId: string | null;
  volunteerPlayerName: string | null;
  status: StealStatus;
  result: StealResult | null;
  pointsAwarded: number;
  timerStartedAt: string | null;
  timerEndsAt: string | null;
  drinkAssignedToPlayerId: string | null;
  drinkAssignedToPlayerName: string | null;
  drinkAssignmentSkipped: boolean;
}

export type ActiveDrinkCalloutKind =
  | "turn_miss"
  | "steal_failed"
  | "steal_assign_pending"
  | "steal_assigned";

export interface ActiveDrinkCallout {
  kind: ActiveDrinkCalloutKind;
  headline: string;
  actorPlayerName: string;
  targetPlayerId: string | null;
  targetPlayerName: string | null;
  amount: number;
  mode: TipsyModeType;
  formattedAmount: string;
}

export interface PublicLobbyPlayer {
  id: string;
  displayName: string;
  playingOrder: number;
  isActive: boolean;
}

export interface PublicGameState {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  phase: GamePhase;
  stateVersion: number;
  currentRound: number;
  totalRounds: number;
  lobbyPlayers: PublicLobbyPlayer[];
  currentPlayer: {
    id: string;
    displayName: string;
    playingOrder: number;
  } | null;
  currentTurn: PublicTurnState | null;
  currentSteal: PublicStealState | null;
  timer: {
    startedAt: string | null;
    endsAt: string | null;
    remainingSeconds: number;
    isPaused: boolean;
    isExpired: boolean;
  };
  speechSettings: {
    rate: number;
    voiceUri: string | null;
  };
  tipsyMode: TipsyModeConfig;
  activeDrinkCallout: ActiveDrinkCallout | null;
  topThreeLeaderboard: PlayerLeaderboardEntry[];
  fullLeaderboard: PlayerLeaderboardEntry[] | null;
  tieBreaker: {
    active: boolean;
    playerIds: string[];
    playerNames: string[];
  };
  remainingWordsCount: number;
}

export interface AdminTurnState {
  id: string;
  roundNumber: number;
  turnStatus: TurnStatus;
  spelling: string;
  difficulty: Difficulty;
  category: string | null;
  definition: string;
  exampleSentence: string | null;
  pronunciationText: string | null;
  hintOne: string;
  hintTwo: string;
  hintsUsed: number;
  isWordRevealed: boolean;
  pronunciationCount: number;
  answerResult: AnswerResult | null;
  pointsAwarded: number;
}

export interface AdminGameState {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  phase: GamePhase;
  stateVersion: number;
  currentRound: number;
  totalRounds: number;
  maxSupportedRounds: number;
  currentPlayer: {
    id: string;
    displayName: string;
    playingOrder: number;
    isActive: boolean;
    totalScore: number;
  } | null;
  completedPlayerIdsThisRound: string[];
  waitingPlayerIdsThisRound: string[];
  remainingWordsCount: number;
  availableWordCountsByDifficulty: Record<Difficulty, number>;
  currentLeader: PlayerLeaderboardEntry | null;
  currentTurn: AdminTurnState | null;
  currentSteal: PublicStealState | null;
  eligibleStealVolunteers: Array<{
    id: string;
    displayName: string;
    totalScore: number;
  }>;
  timer: {
    startedAt: string | null;
    endsAt: string | null;
    remainingSeconds: number;
    isPaused: boolean;
    isExpired: boolean;
  };
  canUndo: boolean;
  settings: GameSettings;
  tipsyMode: TipsyModeConfig;
  activeDrinkCallout: ActiveDrinkCallout | null;
  players: PlayerLeaderboardEntry[];
  tieBreaker: {
    active: boolean;
    playerIds: string[];
    playerNames: string[];
  };
}

export function buildLeaderboard(
  players: readonly GamePlayer[],
  turns: readonly Turn[],
  steals: readonly StealAttempt[],
  scoreEvents: readonly ScoreEvent[],
): PlayerLeaderboardEntry[] {
  const turnRoundMap = new Map<string, number>();
  for (const turn of turns) {
    turnRoundMap.set(turn.id, turn.roundNumber);
  }

  const orderedPlayers = [...players].sort(
    (a, b) => a.playingOrder - b.playingOrder,
  );
  const { ranked } = rankPlayers(orderedPlayers);

  return ranked.map((player) => {
    const playerTurns = turns.filter(
      (t) => t.playerId === player.id && t.turnStatus === "completed",
    );
    const correctCount = playerTurns.filter(
      (t) => t.answerResult === "correct",
    ).length;
    const incorrectCount = playerTurns.filter(
      (t) => t.answerResult === "incorrect" || t.answerResult === "timeout",
    ).length;

    const playerSteals = steals.filter(
      (s) => s.volunteerPlayerId === player.id && s.status === "completed",
    );
    const stealsSucceeded = playerSteals.filter(
      (s) => s.result === "correct",
    ).length;
    const stealsFailed = playerSteals.filter(
      (s) => s.result === "incorrect" || s.result === "timeout",
    ).length;

    const pointsByRound: Record<number, number> = {};
    for (const event of scoreEvents) {
      if (event.playerId !== player.id || !event.turnId) {
        continue;
      }
      const roundNumber = turnRoundMap.get(event.turnId);
      if (roundNumber === undefined) {
        continue;
      }
      pointsByRound[roundNumber] =
        (pointsByRound[roundNumber] ?? 0) + event.points;
    }

    return {
      id: player.id,
      displayName: player.displayNameSnapshot,
      playingOrder: player.playingOrder,
      isActive: player.isActive,
      totalScore: player.totalScore,
      drinksAssigned: parseDbDrinkDecimal(player.drinksAssigned),
      rank: player.rank,
      correctCount,
      incorrectCount,
      stealsSucceeded,
      stealsFailed,
      pointsByRound,
    };
  });
}

function getEligiblePlayerIdsForRound(
  game: Game,
  players: readonly GamePlayer[],
): Set<string> {
  const activePlayers = players.filter((p) => p.isActive);
  const tieIds = game.settings.tie_breaker_player_ids ?? [];
  if (
    (game.phase === "tie_breaker" || game.currentRound > game.settings.rounds) &&
    tieIds.length > 0
  ) {
    const tieSet = new Set(tieIds);
    return new Set(
      activePlayers.filter((p) => tieSet.has(p.id)).map((p) => p.id),
    );
  }
  return new Set(activePlayers.map((p) => p.id));
}

function serializeStealState(
  steal: StealAttempt | undefined,
  playersById: Map<string, GamePlayer>,
): PublicStealState | null {
  if (!steal) {
    return null;
  }

  const volunteer = steal.volunteerPlayerId
    ? playersById.get(steal.volunteerPlayerId)
    : undefined;
  const drinkTarget = steal.drinkAssignedToPlayerId
    ? playersById.get(steal.drinkAssignedToPlayerId)
    : undefined;

  return {
    id: steal.id,
    originalTurnId: steal.originalTurnId,
    volunteerPlayerId: steal.volunteerPlayerId ?? null,
    volunteerPlayerName: volunteer?.displayNameSnapshot ?? null,
    status: steal.status,
    result: steal.result ?? null,
    pointsAwarded: steal.pointsAwarded,
    timerStartedAt: steal.timerStartedAt
      ? steal.timerStartedAt.toISOString()
      : null,
    timerEndsAt: steal.timerEndsAt ? steal.timerEndsAt.toISOString() : null,
    drinkAssignedToPlayerId: steal.drinkAssignedToPlayerId ?? null,
    drinkAssignedToPlayerName: drinkTarget?.displayNameSnapshot ?? null,
    drinkAssignmentSkipped: Boolean(steal.drinkAssignmentSkipped),
  };
}

function buildActiveDrinkCallout(params: {
  phase: GamePhase;
  currentTurn: Turn | undefined;
  currentWord: GameWord | undefined;
  currentPlayer: GamePlayer | undefined;
  currentSteal: StealAttempt | undefined;
  playersById: Map<string, GamePlayer>;
  tipsyMode: TipsyModeConfig;
}): ActiveDrinkCallout | null {
  const {
    phase,
    currentTurn,
    currentWord,
    currentPlayer,
    currentSteal,
    playersById,
    tipsyMode,
  } = params;

  if (tipsyMode.mode === "off") {
    return null;
  }

  if (
    phase === "turn_judged" &&
    currentTurn &&
    currentWord &&
    currentPlayer &&
    (currentTurn.answerResult === "incorrect" ||
      currentTurn.answerResult === "timeout")
  ) {
    const amount = getTurnMissDrinks(currentWord.difficulty, tipsyMode);
    if (amount <= 0) {
      return null;
    }
    const formattedAmount = formatDrinkAmount(amount, tipsyMode.mode);
    const actorName = currentPlayer.displayNameSnapshot;
    const prefix =
      currentTurn.answerResult === "timeout" ? "TIME'S UP!" : "WRONG!";
    return {
      kind: "turn_miss",
      headline: `${prefix} ${actorName} — Take ${formattedAmount}`,
      actorPlayerName: actorName,
      targetPlayerId: currentPlayer.id,
      targetPlayerName: actorName,
      amount,
      mode: tipsyMode.mode,
      formattedAmount,
    };
  }

  if (
    phase === "steal_judged" &&
    currentSteal &&
    currentSteal.status === "completed" &&
    currentSteal.volunteerPlayerId
  ) {
    const stealer = playersById.get(currentSteal.volunteerPlayerId);
    const stealerName = stealer?.displayNameSnapshot ?? "Stealer";

    if (
      currentSteal.result === "incorrect" ||
      currentSteal.result === "timeout"
    ) {
      const amount = getFailedStealDrinks(tipsyMode);
      if (amount <= 0) {
        return null;
      }
      const formattedAmount = formatDrinkAmount(amount, tipsyMode.mode);
      return {
        kind: "steal_failed",
        headline: `FAILED STEAL! ${stealerName} — Take ${formattedAmount}`,
        actorPlayerName: stealerName,
        targetPlayerId: currentSteal.volunteerPlayerId,
        targetPlayerName: stealerName,
        amount,
        mode: tipsyMode.mode,
        formattedAmount,
      };
    }

    if (currentSteal.result === "correct") {
      const amount = getSuccessfulStealAssignDrinks(tipsyMode);
      if (amount <= 0) {
        return null;
      }
      const formattedAmount = formatDrinkAmount(amount, tipsyMode.mode);

      if (currentSteal.drinkAssignedToPlayerId) {
        const target = playersById.get(currentSteal.drinkAssignedToPlayerId);
        const targetName = target?.displayNameSnapshot ?? "Player";
        return {
          kind: "steal_assigned",
          headline: `${targetName} — Take ${formattedAmount}!`,
          actorPlayerName: stealerName,
          targetPlayerId: currentSteal.drinkAssignedToPlayerId,
          targetPlayerName: targetName,
          amount,
          mode: tipsyMode.mode,
          formattedAmount,
        };
      }

      if (!currentSteal.drinkAssignmentSkipped) {
        return {
          kind: "steal_assign_pending",
          headline: `STOLEN! ${stealerName} — Pick someone to take ${formattedAmount}!`,
          actorPlayerName: stealerName,
          targetPlayerId: null,
          targetPlayerName: null,
          amount,
          mode: tipsyMode.mode,
          formattedAmount,
        };
      }
    }
  }

  return null;
}

function canUndoSnapshot(snapshot: GameSnapshot): boolean {
  const { game, turns, latestUndoableEvent } = snapshot;
  if (game.status === "paused") {
    return false;
  }

  if (
    game.phase === "turn_judged" ||
    game.phase === "steal_window" ||
    game.phase === "steal_judged"
  ) {
    return Boolean(game.currentTurnId);
  }

  if (game.phase === "turn_ready" && game.currentTurnId) {
    const currentTurn = turns.find((t) => t.id === game.currentTurnId);
    if (!currentTurn || currentTurn.hintsUsed > 0) {
      return false;
    }

    if (
      latestUndoableEvent?.eventType === "word_skipped" &&
      latestUndoableEvent.eventData?.replacementTurnId === game.currentTurnId
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Serializes a game snapshot for the public TV display.
 * Guarantees that `spelling` remains strictly `null` until `isWordRevealed === true`,
 * server-masks `exampleSentence` while hidden, and omits unrevealed hints, upcoming words,
 * and admin secrets.
 */
export function serializePublicGameState(
  snapshot: GameSnapshot,
  now: Date = new Date(),
): PublicGameState {
  const { game, players, words, turns, steals, scoreEvents } = snapshot;
  const playersById = new Map(players.map((p) => [p.id, p]));
  const wordsById = new Map(words.map((w) => [w.id, w]));
  const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);

  const currentPlayer = game.currentPlayerId
    ? playersById.get(game.currentPlayerId)
    : undefined;
  const currentTurn = game.currentTurnId
    ? turns.find((t) => t.id === game.currentTurnId)
    : undefined;
  const currentWord = currentTurn
    ? wordsById.get(currentTurn.gameWordId)
    : undefined;
  const currentSteal = currentTurn
    ? steals.find((s) => s.originalTurnId === currentTurn.id)
    : undefined;

  const isPaused = game.status === "paused";
  const remainingSeconds = getRemainingTimeSeconds({
    timerEndsAt: game.timerEndsAt,
    remainingTimeSeconds: game.remainingTimeSeconds,
    isPaused,
    now,
  });
  const expired = isTimerExpired({
    timerEndsAt: game.timerEndsAt,
    isPaused,
    now,
  });

  let publicTurn: PublicTurnState | null = null;
  if (currentTurn && currentWord) {
    const revealedHints: string[] = [];
    if (currentTurn.hintsUsed >= 1) {
      revealedHints.push(currentWord.hintOne);
    }
    if (currentTurn.hintsUsed >= 2) {
      revealedHints.push(currentWord.hintTwo);
    }

    const rawExample = currentWord.exampleSentence ?? null;
    const safeExample = currentTurn.isWordRevealed
      ? rawExample
      : maskSpellingInSentence(rawExample, currentWord.spelling);

    publicTurn = {
      id: currentTurn.id,
      roundNumber: currentTurn.roundNumber,
      turnStatus: currentTurn.turnStatus,
      difficulty: currentWord.difficulty,
      category: currentWord.category ?? null,
      definition: currentWord.definition,
      exampleSentence: safeExample,
      revealedHints,
      hintsUsed: currentTurn.hintsUsed,
      isWordRevealed: currentTurn.isWordRevealed,
      spelling: currentTurn.isWordRevealed ? currentWord.spelling : null,
      pronunciationPayload:
        currentWord.pronunciationText || currentWord.spelling,
      pronunciationCount: currentTurn.pronunciationCount,
      answerResult: currentTurn.answerResult ?? null,
      pointsAwarded: currentTurn.pointsAwarded,
    };
  }

  const activeDrinkCallout = buildActiveDrinkCallout({
    phase: game.phase,
    currentTurn,
    currentWord,
    currentPlayer,
    currentSteal,
    playersById,
    tipsyMode,
  });

  const leaderboard = buildLeaderboard(players, turns, steals, scoreEvents);
  const showFullLeaderboard =
    game.phase === "round_results" ||
    game.phase === "tie_breaker" ||
    game.phase === "final_results";

  const tieIds = game.settings.tie_breaker_player_ids ?? [];
  const tieNames = tieIds
    .map((id) => playersById.get(id)?.displayNameSnapshot)
    .filter((name): name is string => Boolean(name));

  const lobbyPlayers: PublicLobbyPlayer[] = [...players]
    .sort((a, b) => a.playingOrder - b.playingOrder)
    .map((p) => ({
      id: p.id,
      displayName: p.displayNameSnapshot,
      playingOrder: p.playingOrder,
      isActive: p.isActive,
    }));

  return {
    gameId: game.id,
    roomCode: game.roomCode,
    status: game.status,
    phase: game.phase,
    stateVersion: game.stateVersion,
    currentRound: game.currentRound,
    totalRounds: game.settings.rounds,
    lobbyPlayers,
    currentPlayer: currentPlayer
      ? {
          id: currentPlayer.id,
          displayName: currentPlayer.displayNameSnapshot,
          playingOrder: currentPlayer.playingOrder,
        }
      : null,
    currentTurn: publicTurn,
    currentSteal: serializeStealState(currentSteal, playersById),
    timer: {
      startedAt: game.timerStartedAt ? game.timerStartedAt.toISOString() : null,
      endsAt: game.timerEndsAt ? game.timerEndsAt.toISOString() : null,
      remainingSeconds,
      isPaused,
      isExpired: expired,
    },
    speechSettings: {
      rate: game.settings.speech_rate ?? 0.9,
      voiceUri: game.settings.voice_uri ?? null,
    },
    tipsyMode,
    activeDrinkCallout,
    topThreeLeaderboard: leaderboard.slice(0, 3),
    fullLeaderboard: showFullLeaderboard ? leaderboard : null,
    tieBreaker: {
      active:
        game.phase === "tie_breaker" ||
        (game.currentRound > game.settings.rounds && tieIds.length > 0),
      playerIds: tieIds,
      playerNames: tieNames,
    },
    remainingWordsCount: words.filter((w) => w.status === "available").length,
  };
}

/**
 * Serializes the full authoritative game state for the private admin controller.
 */
export function serializeAdminGameState(
  snapshot: GameSnapshot,
  now: Date = new Date(),
): AdminGameState {
  const { game, players, words, turns, steals, scoreEvents } = snapshot;
  const playersById = new Map(players.map((p) => [p.id, p]));
  const wordsById = new Map(words.map((w) => [w.id, w]));
  const tipsyMode = normalizeTipsyMode(game.settings.tipsy_mode);

  const currentPlayer = game.currentPlayerId
    ? playersById.get(game.currentPlayerId)
    : undefined;
  const currentTurn = game.currentTurnId
    ? turns.find((t) => t.id === game.currentTurnId)
    : undefined;
  const currentWord = currentTurn
    ? wordsById.get(currentTurn.gameWordId)
    : undefined;
  const currentSteal = currentTurn
    ? steals.find((s) => s.originalTurnId === currentTurn.id)
    : undefined;

  const isPaused = game.status === "paused";
  const remainingSeconds = getRemainingTimeSeconds({
    timerEndsAt: game.timerEndsAt,
    remainingTimeSeconds: game.remainingTimeSeconds,
    isPaused,
    now,
  });
  const expired = isTimerExpired({
    timerEndsAt: game.timerEndsAt,
    isPaused,
    now,
  });

  const eligibleIds = getEligiblePlayerIdsForRound(game, players);
  const completedThisRoundSet = new Set(
    turns
      .filter(
        (t) =>
          t.roundNumber === game.currentRound && t.turnStatus === "completed",
      )
      .map((t) => t.playerId),
  );

  const orderedActiveEligible = [...players]
    .filter((p) => eligibleIds.has(p.id))
    .sort((a, b) => a.playingOrder - b.playingOrder);

  const completedPlayerIdsThisRound = orderedActiveEligible
    .filter((p) => completedThisRoundSet.has(p.id))
    .map((p) => p.id);

  const waitingPlayerIdsThisRound = orderedActiveEligible
    .filter((p) => !completedThisRoundSet.has(p.id))
    .map((p) => p.id);

  const availableWords = words.filter((w) => w.status === "available");
  const availableWordCountsByDifficulty: Record<Difficulty, number> = {
    easy: availableWords.filter((w) => w.difficulty === "easy").length,
    medium: availableWords.filter((w) => w.difficulty === "medium").length,
    hard: availableWords.filter((w) => w.difficulty === "hard").length,
  };

  const leaderboard = buildLeaderboard(players, turns, steals, scoreEvents);
  const eligibleStealVolunteers = [...players]
    .filter(
      (p) => p.isActive && (!currentTurn || p.id !== currentTurn.playerId),
    )
    .sort((a, b) => a.playingOrder - b.playingOrder)
    .map((p) => ({
      id: p.id,
      displayName: p.displayNameSnapshot,
      totalScore: p.totalScore,
    }));

  const activePlayers = players.filter((p) => p.isActive);
  const activePlayerIdsSet = new Set(activePlayers.map((p) => p.id));
  const drawnInCurrentRoundCount = new Set(
    turns
      .filter(
        (t) =>
          t.roundNumber === game.currentRound &&
          t.turnStatus !== "skipped" &&
          activePlayerIdsSet.has(t.playerId),
      )
      .map((t) => t.playerId),
  ).size;

  const { maxSupportedRounds } = computeRoundAdjustmentBounds({
    currentRound: game.currentRound,
    activePlayerCount: activePlayers.length,
    drawnInCurrentRoundCount,
    availableWordsCount: availableWords.length,
  });

  const tieIds = game.settings.tie_breaker_player_ids ?? [];
  const tieNames = tieIds
    .map((id) => playersById.get(id)?.displayNameSnapshot)
    .filter((name): name is string => Boolean(name));

  const activeDrinkCallout = buildActiveDrinkCallout({
    phase: game.phase,
    currentTurn,
    currentWord,
    currentPlayer,
    currentSteal,
    playersById,
    tipsyMode,
  });

  return {
    gameId: game.id,
    roomCode: game.roomCode,
    status: game.status,
    phase: game.phase,
    stateVersion: game.stateVersion,
    currentRound: game.currentRound,
    totalRounds: game.settings.rounds,
    maxSupportedRounds,
    currentPlayer: currentPlayer
      ? {
          id: currentPlayer.id,
          displayName: currentPlayer.displayNameSnapshot,
          playingOrder: currentPlayer.playingOrder,
          isActive: currentPlayer.isActive,
          totalScore: currentPlayer.totalScore,
        }
      : null,
    completedPlayerIdsThisRound,
    waitingPlayerIdsThisRound,
    remainingWordsCount: availableWords.length,
    availableWordCountsByDifficulty,
    currentLeader: leaderboard[0] ?? null,
    currentTurn:
      currentTurn && currentWord
        ? {
            id: currentTurn.id,
            roundNumber: currentTurn.roundNumber,
            turnStatus: currentTurn.turnStatus,
            spelling: currentWord.spelling,
            difficulty: currentWord.difficulty,
            category: currentWord.category ?? null,
            definition: currentWord.definition,
            exampleSentence: currentWord.exampleSentence ?? null,
            pronunciationText: currentWord.pronunciationText ?? null,
            hintOne: currentWord.hintOne,
            hintTwo: currentWord.hintTwo,
            hintsUsed: currentTurn.hintsUsed,
            isWordRevealed: currentTurn.isWordRevealed,
            pronunciationCount: currentTurn.pronunciationCount,
            answerResult: currentTurn.answerResult ?? null,
            pointsAwarded: currentTurn.pointsAwarded,
          }
        : null,
    currentSteal: serializeStealState(currentSteal, playersById),
    eligibleStealVolunteers,
    timer: {
      startedAt: game.timerStartedAt ? game.timerStartedAt.toISOString() : null,
      endsAt: game.timerEndsAt ? game.timerEndsAt.toISOString() : null,
      remainingSeconds,
      isPaused,
      isExpired: expired,
    },
    canUndo: canUndoSnapshot(snapshot),
    settings: game.settings,
    tipsyMode,
    activeDrinkCallout,
    players: leaderboard,
    tieBreaker: {
      active:
        game.phase === "tie_breaker" ||
        (game.currentRound > game.settings.rounds && tieIds.length > 0),
      playerIds: tieIds,
      playerNames: tieNames,
    },
  };
}
