import "server-only";

import { asc, desc, eq } from "drizzle-orm";

import { getDb, type DbClient } from "@/lib/db";
import {
  gameEvents,
  gamePlayers,
  games,
  gameWords,
  scoreEvents,
  stealAttempts,
  turns,
  type GameStatus,
} from "@/lib/db/schema";
import {
  getMostTipsyPlayers,
  normalizeTipsyMode,
  type TipsyModeConfig,
} from "@/lib/tipsy";
import { GameEngineError } from "./errors";
import { resolveExpiredTimerIfNeeded } from "./expiry";
import { needsTimerExpiryResolution } from "@/lib/timer";
import {
  buildLeaderboard,
  serializeAdminGameState,
  serializePublicGameState,
  type AdminGameState,
  type GameSnapshot,
  type PlayerLeaderboardEntry,
  type PublicGameState,
} from "./serializer";

export async function loadGameSnapshot(
  dbClient: DbClient,
  gameId: string,
): Promise<GameSnapshot> {
  const [game] = await dbClient
    .select()
    .from(games)
    .where(eq(games.id, gameId))
    .limit(1);

  if (!game) {
    throw new GameEngineError("GAME_NOT_FOUND", "Game not found.", 404);
  }

  const [players, words, gameTurns, steals, scores, latestEvents] =
    await Promise.all([
      dbClient
        .select()
        .from(gamePlayers)
        .where(eq(gamePlayers.gameId, gameId))
        .orderBy(asc(gamePlayers.playingOrder)),
      dbClient
        .select()
        .from(gameWords)
        .where(eq(gameWords.gameId, gameId)),
      dbClient
        .select()
        .from(turns)
        .where(eq(turns.gameId, gameId)),
      dbClient
        .select()
        .from(stealAttempts)
        .where(eq(stealAttempts.gameId, gameId)),
      dbClient
        .select()
        .from(scoreEvents)
        .where(eq(scoreEvents.gameId, gameId))
        .orderBy(asc(scoreEvents.createdAt)),
      dbClient
        .select()
        .from(gameEvents)
        .where(eq(gameEvents.gameId, gameId))
        .orderBy(desc(gameEvents.createdAt))
        .limit(5),
    ]);

  const latestUndoableEvent =
    latestEvents.find((e) => e.eventType === "word_skipped") ?? null;

  return {
    game,
    players,
    words,
    turns: gameTurns,
    steals,
    scoreEvents: scores,
    latestUndoableEvent,
  };
}

export async function loadGameSnapshotByRoomCode(
  dbClient: DbClient,
  roomCode: string,
): Promise<GameSnapshot> {
  const normalized = roomCode.trim().toUpperCase();
  const [game] = await dbClient
    .select({ id: games.id })
    .from(games)
    .where(eq(games.roomCode, normalized))
    .limit(1);

  if (!game) {
    throw new GameEngineError("GAME_NOT_FOUND", "Room not found.", 404);
  }

  return loadGameSnapshot(dbClient, game.id);
}

export type PublicRoomPollResult =
  | { unchanged: true; stateVersion: number }
  | { unchanged: false; state: PublicGameState };

export async function getPublicGameStateByRoomCode(
  roomCode: string,
  sinceStateVersion?: number,
  now: Date = new Date(),
): Promise<PublicRoomPollResult> {
  const db = getDb();
  const normalized = roomCode.trim().toUpperCase();
  const [gameMeta] = await db
    .select({
      id: games.id,
      status: games.status,
      phase: games.phase,
      stateVersion: games.stateVersion,
      timerEndsAt: games.timerEndsAt,
    })
    .from(games)
    .where(eq(games.roomCode, normalized))
    .limit(1);

  if (!gameMeta) {
    throw new GameEngineError("GAME_NOT_FOUND", "Room not found.", 404);
  }

  let currentVersion = gameMeta.stateVersion;
  if (
    needsTimerExpiryResolution({
      status: gameMeta.status,
      phase: gameMeta.phase,
      timerEndsAt: gameMeta.timerEndsAt,
      now,
    })
  ) {
    const transitioned = await resolveExpiredTimerIfNeeded(gameMeta.id, now);
    if (transitioned) {
      currentVersion = gameMeta.stateVersion + 1;
    }
  }

  if (
    sinceStateVersion !== undefined &&
    currentVersion === sinceStateVersion
  ) {
    return { unchanged: true, stateVersion: currentVersion };
  }

  const snapshot = await loadGameSnapshot(db, gameMeta.id);
  return {
    unchanged: false,
    state: serializePublicGameState(snapshot, now),
  };
}

export async function getAdminGameState(
  gameId: string,
  now: Date = new Date(),
): Promise<AdminGameState> {
  const db = getDb();
  const [gameMeta] = await db
    .select({
      id: games.id,
      status: games.status,
      phase: games.phase,
      timerEndsAt: games.timerEndsAt,
    })
    .from(games)
    .where(eq(games.id, gameId))
    .limit(1);

  if (
    gameMeta &&
    needsTimerExpiryResolution({
      status: gameMeta.status,
      phase: gameMeta.phase,
      timerEndsAt: gameMeta.timerEndsAt,
      now,
    })
  ) {
    await resolveExpiredTimerIfNeeded(gameMeta.id, now);
  }

  const snapshot = await loadGameSnapshot(db, gameId);
  return serializeAdminGameState(snapshot, now);
}

export interface GameHistorySummary {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  currentRound: number;
  totalRounds: number;
  playerCount: number;
  winnerNames: string[];
  totalWordsAttempted: number;
  createdAt: Date;
  completedAt: Date | null;
}

export async function listGameHistory(): Promise<GameHistorySummary[]> {
  const db = getDb();
  const allGames = await db
    .select()
    .from(games)
    .orderBy(desc(games.createdAt));

  if (allGames.length === 0) {
    return [];
  }

  const [allPlayers, allTurns] = await Promise.all([
    db.select().from(gamePlayers),
    db.select().from(turns),
  ]);

  const playersByGame = new Map<string, typeof allPlayers>();
  for (const p of allPlayers) {
    const list = playersByGame.get(p.gameId) ?? [];
    list.push(p);
    playersByGame.set(p.gameId, list);
  }

  const turnsByGame = new Map<string, typeof allTurns>();
  for (const t of allTurns) {
    const list = turnsByGame.get(t.gameId) ?? [];
    list.push(t);
    turnsByGame.set(t.gameId, list);
  }

  return allGames.map((game) => {
    const gPlayers = playersByGame.get(game.id) ?? [];
    const gTurns = turnsByGame.get(game.id) ?? [];
    const maxScore = gPlayers.reduce(
      (max, p) => Math.max(max, p.totalScore),
      Number.NEGATIVE_INFINITY,
    );
    const winners =
      game.status === "completed" && gPlayers.length > 0
        ? gPlayers
            .filter((p) => p.totalScore === maxScore)
            .map((p) => p.displayNameSnapshot)
        : [];

    return {
      gameId: game.id,
      roomCode: game.roomCode,
      status: game.status,
      currentRound: game.currentRound,
      totalRounds: game.settings.rounds,
      playerCount: gPlayers.length,
      winnerNames: winners,
      totalWordsAttempted: gTurns.filter((t) => t.turnStatus === "completed")
        .length,
      createdAt: game.createdAt,
      completedAt: game.completedAt ?? null,
    };
  });
}

export interface GameResultsReport {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  totalRounds: number;
  totalWordsAttempted: number;
  tipsyMode: TipsyModeConfig;
  winners: PlayerLeaderboardEntry[];
  mostTipsy: PlayerLeaderboardEntry[];
  leaderboard: PlayerLeaderboardEntry[];
  createdAt: Date;
  completedAt: Date | null;
}

export async function getGameResults(
  gameId: string,
): Promise<GameResultsReport> {
  const db = getDb();
  const snapshot = await loadGameSnapshot(db, gameId);
  const tipsyMode = normalizeTipsyMode(snapshot.game.settings.tipsy_mode);
  const leaderboard = buildLeaderboard(
    snapshot.players,
    snapshot.turns,
    snapshot.steals,
    snapshot.scoreEvents,
  );
  const mostTipsy =
    tipsyMode.mode === "off" ? [] : getMostTipsyPlayers(leaderboard);

  return {
    gameId: snapshot.game.id,
    roomCode: snapshot.game.roomCode,
    status: snapshot.game.status,
    totalRounds: snapshot.game.settings.rounds,
    totalWordsAttempted: snapshot.turns.filter(
      (t) => t.turnStatus === "completed",
    ).length,
    tipsyMode,
    winners: leaderboard.filter((p) => p.rank === 1),
    mostTipsy,
    leaderboard,
    createdAt: snapshot.game.createdAt,
    completedAt: snapshot.game.completedAt ?? null,
  };
}
