import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { TipsyModeConfig } from "@/lib/tipsy";

export const gameStatusEnum = pgEnum("game_status", [
  "lobby",
  "active",
  "paused",
  "completed",
  "abandoned",
]);

export const gamePhaseEnum = pgEnum("game_phase", [
  "lobby",
  "player_announcement",
  "turn_ready",
  "turn_active",
  "turn_judged",
  "steal_window",
  "steal_active",
  "steal_judged",
  "word_revealed",
  "round_results",
  "tie_breaker",
  "final_results",
]);

export const difficultyEnum = pgEnum("difficulty", ["easy", "medium", "hard"]);

export const gameWordStatusEnum = pgEnum("game_word_status", [
  "available",
  "used",
  "skipped",
]);

export const turnStatusEnum = pgEnum("turn_status", [
  "pending",
  "active",
  "completed",
  "skipped",
]);

export const answerResultEnum = pgEnum("answer_result", [
  "correct",
  "incorrect",
  "timeout",
  "skipped",
]);

export const stealStatusEnum = pgEnum("steal_status", [
  "window_open",
  "active",
  "completed",
  "no_volunteer",
]);

export const stealResultEnum = pgEnum("steal_result", [
  "correct",
  "incorrect",
  "timeout",
]);

export const scoreEventTypeEnum = pgEnum("score_event_type", [
  "turn_correct",
  "steal_correct",
  "manual_adjustment",
  "undo_reversal",
]);

export const drinkEventTypeEnum = pgEnum("drink_event_type", [
  "turn_miss",
  "steal_failed",
  "steal_assigned",
  "undo_reversal",
]);

export interface ScoringConfig {
  easy: number;
  medium: number;
  hard: number;
}

export type DifficultyMode = "easy" | "medium" | "hard" | "mixed";

export interface GameSettings {
  rounds: number;
  turn_timer: number;
  /** Deprecated: steal window is now untimed and host-triggered. */
  steal_window?: number;
  steal_timer: number;
  difficulty_mode: DifficultyMode;
  scoring_config: ScoringConfig;
  tipsy_mode?: TipsyModeConfig;
  speech_rate?: number;
  voice_uri?: string | null;
  tie_breaker_player_ids?: string[];
}

export const games = pgTable(
  "games",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roomCode: varchar("room_code", { length: 16 }).notNull(),
    status: gameStatusEnum("status").notNull().default("lobby"),
    phase: gamePhaseEnum("phase").notNull().default("lobby"),
    stateVersion: integer("state_version").notNull().default(1),
    currentRound: integer("current_round").notNull().default(0),
    currentPlayerId: uuid("current_player_id").references(
      (): AnyPgColumn => gamePlayers.id,
      { onDelete: "set null" },
    ),
    currentTurnId: uuid("current_turn_id").references(
      (): AnyPgColumn => turns.id,
      { onDelete: "set null" },
    ),
    timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
    timerEndsAt: timestamp("timer_ends_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    remainingTimeSeconds: integer("remaining_time_seconds"),
    settings: jsonb("settings").$type<GameSettings>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("games_room_code_unique").on(table.roomCode),
    index("games_status_idx").on(table.status),
    index("games_created_at_idx").on(table.createdAt),
  ],
);

export const players = pgTable("players", {
  id: uuid("id").defaultRandom().primaryKey(),
  displayName: varchar("display_name", { length: 80 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const gamePlayers = pgTable(
  "game_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: uuid("player_id").references(() => players.id, {
      onDelete: "set null",
    }),
    displayNameSnapshot: varchar("display_name_snapshot", {
      length: 80,
    }).notNull(),
    playingOrder: integer("playing_order").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    totalScore: integer("total_score").notNull().default(0),
    drinksAssigned: numeric("drinks_assigned", { precision: 6, scale: 1 })
      .notNull()
      .default("0.0"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("game_players_game_order_unique").on(
      table.gameId,
      table.playingOrder,
    ),
    index("game_players_game_id_idx").on(table.gameId),
  ],
);

export const wordPacks = pgTable(
  "word_packs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("word_packs_name_idx").on(table.name)],
);

export const words = pgTable(
  "words",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    wordPackId: uuid("word_pack_id")
      .notNull()
      .references(() => wordPacks.id, { onDelete: "cascade" }),
    spelling: varchar("spelling", { length: 120 }).notNull(),
    difficulty: difficultyEnum("difficulty").notNull(),
    hintOne: text("hint_one").notNull(),
    hintTwo: text("hint_two").notNull(),
    definition: text("definition").notNull(),
    exampleSentence: text("example_sentence"),
    pronunciationText: text("pronunciation_text"),
    category: varchar("category", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("words_pack_spelling_unique").on(
      table.wordPackId,
      table.spelling,
    ),
    index("words_pack_difficulty_idx").on(table.wordPackId, table.difficulty),
  ],
);

export const gameWords = pgTable(
  "game_words",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    originalWordId: uuid("original_word_id"),
    spelling: varchar("spelling", { length: 120 }).notNull(),
    difficulty: difficultyEnum("difficulty").notNull(),
    hintOne: text("hint_one").notNull(),
    hintTwo: text("hint_two").notNull(),
    definition: text("definition").notNull(),
    exampleSentence: text("example_sentence"),
    pronunciationText: text("pronunciation_text"),
    category: varchar("category", { length: 80 }),
    status: gameWordStatusEnum("status").notNull().default("available"),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("game_words_game_spelling_unique").on(
      table.gameId,
      table.spelling,
    ),
    index("game_words_game_status_diff_idx").on(
      table.gameId,
      table.status,
      table.difficulty,
    ),
  ],
);

export const turns = pgTable(
  "turns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    gameWordId: uuid("game_word_id")
      .notNull()
      .references(() => gameWords.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    turnStatus: turnStatusEnum("turn_status").notNull().default("pending"),
    isWordRevealed: boolean("is_word_revealed").notNull().default(false),
    pronunciationCount: integer("pronunciation_count").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    answerResult: answerResultEnum("answer_result"),
    hintsUsed: integer("hints_used").notNull().default(0),
    pointsAwarded: integer("points_awarded").notNull().default(0),
  },
  (table) => [
    uniqueIndex("turns_game_word_unique").on(table.gameId, table.gameWordId),
    index("turns_game_round_idx").on(table.gameId, table.roundNumber),
    index("turns_game_player_idx").on(table.gameId, table.playerId),
  ],
);

export const stealAttempts = pgTable(
  "steal_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    originalTurnId: uuid("original_turn_id")
      .notNull()
      .references(() => turns.id, { onDelete: "cascade" }),
    volunteerPlayerId: uuid("volunteer_player_id").references(
      () => gamePlayers.id,
      { onDelete: "set null" },
    ),
    status: stealStatusEnum("status").notNull().default("window_open"),
    timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
    timerEndsAt: timestamp("timer_ends_at", { withTimezone: true }),
    result: stealResultEnum("result"),
    pointsAwarded: integer("points_awarded").notNull().default(0),
    drinkAssignedToPlayerId: uuid("drink_assigned_to_player_id").references(
      () => gamePlayers.id,
      { onDelete: "set null" },
    ),
    drinkAssignmentSkipped: boolean("drink_assignment_skipped")
      .notNull()
      .default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("steal_attempts_original_turn_unique").on(table.originalTurnId),
    index("steal_attempts_game_id_idx").on(table.gameId),
    index("steal_attempts_volunteer_idx").on(table.volunteerPlayerId),
  ],
);

export const scoreEvents = pgTable(
  "score_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    turnId: uuid("turn_id").references(() => turns.id, {
      onDelete: "set null",
    }),
    eventType: scoreEventTypeEnum("event_type").notNull(),
    points: integer("points").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("score_events_game_player_idx").on(table.gameId, table.playerId),
    index("score_events_turn_idx").on(table.turnId),
    index("score_events_created_at_idx").on(table.createdAt),
  ],
);

export const drinkEvents = pgTable(
  "drink_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => gamePlayers.id, { onDelete: "cascade" }),
    turnId: uuid("turn_id").references(() => turns.id, {
      onDelete: "set null",
    }),
    stealAttemptId: uuid("steal_attempt_id").references(
      () => stealAttempts.id,
      { onDelete: "set null" },
    ),
    eventType: drinkEventTypeEnum("event_type").notNull(),
    drinks: numeric("drinks", { precision: 6, scale: 1 }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("drink_events_game_player_idx").on(table.gameId, table.playerId),
    index("drink_events_turn_idx").on(table.turnId),
    index("drink_events_steal_idx").on(table.stealAttemptId),
    index("drink_events_created_at_idx").on(table.createdAt),
  ],
);

export const gameEvents = pgTable(
  "game_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    eventData: jsonb("event_data")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("game_events_game_created_idx").on(table.gameId, table.createdAt),
  ],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    pairingTokenHash: varchar("pairing_token_hash", { length: 128 }),
    sessionTokenHash: varchar("session_token_hash", { length: 128 }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("admin_sessions_pairing_hash_unique").on(
      table.pairingTokenHash,
    ),
    uniqueIndex("admin_sessions_session_hash_unique").on(
      table.sessionTokenHash,
    ),
    index("admin_sessions_game_id_idx").on(table.gameId),
  ],
);

export type GameStatus = (typeof gameStatusEnum.enumValues)[number];
export type GamePhase = (typeof gamePhaseEnum.enumValues)[number];
export type Difficulty = (typeof difficultyEnum.enumValues)[number];
export type GameWordStatus = (typeof gameWordStatusEnum.enumValues)[number];
export type TurnStatus = (typeof turnStatusEnum.enumValues)[number];
export type AnswerResult = (typeof answerResultEnum.enumValues)[number];
export type StealStatus = (typeof stealStatusEnum.enumValues)[number];
export type StealResult = (typeof stealResultEnum.enumValues)[number];
export type ScoreEventType = (typeof scoreEventTypeEnum.enumValues)[number];
export type DrinkEventType = (typeof drinkEventTypeEnum.enumValues)[number];

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;
export type Player = typeof players.$inferSelect;
export type NewPlayer = typeof players.$inferInsert;
export type GamePlayer = typeof gamePlayers.$inferSelect;
export type NewGamePlayer = typeof gamePlayers.$inferInsert;
export type WordPack = typeof wordPacks.$inferSelect;
export type NewWordPack = typeof wordPacks.$inferInsert;
export type Word = typeof words.$inferSelect;
export type NewWord = typeof words.$inferInsert;
export type GameWord = typeof gameWords.$inferSelect;
export type NewGameWord = typeof gameWords.$inferInsert;
export type Turn = typeof turns.$inferSelect;
export type NewTurn = typeof turns.$inferInsert;
export type StealAttempt = typeof stealAttempts.$inferSelect;
export type NewStealAttempt = typeof stealAttempts.$inferInsert;
export type ScoreEvent = typeof scoreEvents.$inferSelect;
export type NewScoreEvent = typeof scoreEvents.$inferInsert;
export type DrinkEvent = typeof drinkEvents.$inferSelect;
export type NewDrinkEvent = typeof drinkEvents.$inferInsert;
export type GameEvent = typeof gameEvents.$inferSelect;
export type NewGameEvent = typeof gameEvents.$inferInsert;
export type AdminSession = typeof adminSessions.$inferSelect;
export type NewAdminSession = typeof adminSessions.$inferInsert;
