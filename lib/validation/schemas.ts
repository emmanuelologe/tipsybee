import { z } from "zod";

export const difficultySchema = z.enum(["easy", "medium", "hard"]);
export const difficultyModeSchema = z.enum(["easy", "medium", "hard", "mixed"]);

const optionalTrimmedString = z
  .string()
  .trim()
  .transform((val) => (val.length > 0 ? val : null))
  .nullable()
  .optional()
  .default(null);

export const wordInputSchema = z.object({
  spelling: z.string().trim().min(1, "Spelling is required").max(120),
  difficulty: difficultySchema,
  hintOne: z.string().trim().min(1, "Hint 1 is required").max(500),
  hintTwo: z.string().trim().min(1, "Hint 2 is required").max(500),
  definition: z.string().trim().min(1, "Definition is required").max(1000),
  exampleSentence: optionalTrimmedString,
  pronunciationText: optionalTrimmedString,
  category: z
    .string()
    .trim()
    .max(80)
    .transform((val) => (val.length > 0 ? val : null))
    .nullable()
    .optional()
    .default(null),
});

export const updateWordSchema = wordInputSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided",
);

export const createWordPackSchema = z.object({
  name: z.string().trim().min(1, "Pack name is required").max(120),
  description: z.string().trim().max(1000).optional().default(""),
  words: z.array(wordInputSchema).optional().default([]),
});

export const scoringConfigSchema = z.object({
  easy: z.number().int().min(1).max(1000).default(10),
  medium: z.number().int().min(1).max(1000).default(20),
  hard: z.number().int().min(1).max(1000).default(30),
});

export const halfUnitDrinkSchema = z
  .number()
  .min(0, "Drink amount cannot be negative")
  .max(10, "Maximum 10 drinks per penalty")
  .refine(
    (v) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-6,
    "Drink penalties must be in 0.5 increments",
  );

export const tipsyModeConfigSchema = z.object({
  mode: z.enum(["shots", "sips", "off"]).default("shots"),
  easyMiss: halfUnitDrinkSchema.default(2),
  mediumMiss: halfUnitDrinkSchema.default(1),
  hardMiss: halfUnitDrinkSchema.default(0.5),
  failedSteal: halfUnitDrinkSchema.default(1),
  successfulStealAssign: halfUnitDrinkSchema.default(1),
});

export const MIN_GAME_ROUNDS = 5;
export const MAX_GAME_ROUNDS = 30;

export const gameSettingsInputSchema = z.object({
  rounds: z
    .number()
    .int()
    .min(MIN_GAME_ROUNDS, "Minimum 5 rounds required")
    .max(MAX_GAME_ROUNDS)
    .default(10),
  turn_timer: z.number().int().min(5).max(180).default(45),
  steal_window: z.number().int().min(0).max(60).optional(),
  steal_timer: z.number().int().min(5).max(120).default(20),
  difficulty_mode: difficultyModeSchema.default("mixed"),
  scoring_config: scoringConfigSchema.default({ easy: 10, medium: 20, hard: 30 }),
  tipsy_mode: tipsyModeConfigSchema.default({
    mode: "shots",
    easyMiss: 2,
    mediumMiss: 1,
    hardMiss: 0.5,
    failedSteal: 1,
    successfulStealAssign: 1,
  }),
  speech_rate: z.number().min(0.5).max(2.0).optional().default(0.9),
  voice_uri: z.string().trim().max(255).nullable().optional().default(null),
});

export const updateRoundsSchema = z.object({
  rounds: z
    .number()
    .int()
    .min(MIN_GAME_ROUNDS, "Minimum 5 rounds required")
    .max(MAX_GAME_ROUNDS, "Maximum 30 rounds allowed"),
});

export const createGameSchema = z.object({
  wordPackId: z.string().uuid("Valid word pack ID is required"),
  playerNames: z
    .array(z.string().trim().min(1, "Player name cannot be empty").max(80))
    .min(2, "At least 2 players are required")
    .max(20, "Maximum 20 players allowed"),
  settings: gameSettingsInputSchema.partial().optional(),
});

export const expectedStateVersionSchema = z.number().int().positive();

export const revealHintSchema = z.object({
  hintNumber: z.union([z.literal(1), z.literal(2)]),
});

export const judgeTurnSchema = z.object({
  result: z.enum(["correct", "incorrect", "timeout"]),
});

export const selectStealVolunteerSchema = z.object({
  volunteerPlayerId: z.string().uuid(),
});

export const judgeStealSchema = z.object({
  result: z.enum(["correct", "incorrect", "timeout"]),
});

export const assignStealDrinkSchema = z.object({
  targetPlayerId: z.string().uuid().nullable(),
});

export const manualScoreAdjustmentSchema = z.object({
  gamePlayerId: z.string().uuid(),
  pointsDelta: z.number().int().min(-1000).max(1000).refine((v) => v !== 0, {
    message: "Points delta must be non-zero",
  }),
  reason: z.string().trim().min(1, "Reason is required for audit trail").max(300),
});

export const togglePlayerActiveSchema = z.object({
  gamePlayerId: z.string().uuid(),
  isActive: z.boolean(),
});

export const renamePlayerSchema = z.object({
  gamePlayerId: z.string().uuid(),
  displayName: z.string().trim().min(1, "Display name is required").max(80),
});

export const tieBreakerDecisionSchema = z.object({
  decision: z.enum(["shared_winner", "sudden_death"]),
});

export const updateLiveSettingsSchema = z
  .object({
    turn_timer: z.number().int().min(5).max(180).optional(),
    steal_window: z.number().int().min(0).max(60).optional(),
    steal_timer: z.number().int().min(5).max(120).optional(),
    tipsy_mode: tipsyModeConfigSchema.optional(),
    speech_rate: z.number().min(0.5).max(2.0).optional(),
    voice_uri: z.string().trim().max(255).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one setting must be provided",
  });

export type WordInput = z.infer<typeof wordInputSchema>;
export type UpdateWordInput = z.infer<typeof updateWordSchema>;
export type CreateWordPackInput = z.infer<typeof createWordPackSchema>;
export type CreateGameInput = z.infer<typeof createGameSchema>;
export type UpdateLiveSettingsInput = z.infer<typeof updateLiveSettingsSchema>;
