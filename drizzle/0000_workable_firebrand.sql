CREATE TYPE "public"."answer_result" AS ENUM('correct', 'incorrect', 'timeout', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."difficulty" AS ENUM('easy', 'medium', 'hard');--> statement-breakpoint
CREATE TYPE "public"."game_phase" AS ENUM('lobby', 'player_announcement', 'turn_ready', 'turn_active', 'turn_judged', 'steal_window', 'steal_active', 'steal_judged', 'word_revealed', 'round_results', 'tie_breaker', 'final_results');--> statement-breakpoint
CREATE TYPE "public"."game_status" AS ENUM('lobby', 'active', 'paused', 'completed', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."game_word_status" AS ENUM('available', 'used', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."score_event_type" AS ENUM('turn_correct', 'steal_correct', 'manual_adjustment', 'undo_reversal');--> statement-breakpoint
CREATE TYPE "public"."steal_result" AS ENUM('correct', 'incorrect', 'timeout');--> statement-breakpoint
CREATE TYPE "public"."steal_status" AS ENUM('window_open', 'active', 'completed', 'no_volunteer');--> statement-breakpoint
CREATE TYPE "public"."turn_status" AS ENUM('pending', 'active', 'completed', 'skipped');--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"pairing_token_hash" varchar(128),
	"session_token_hash" varchar(128),
	"claimed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "game_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"event_type" varchar(64) NOT NULL,
	"event_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"player_id" uuid,
	"display_name_snapshot" varchar(80) NOT NULL,
	"playing_order" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"total_score" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"original_word_id" uuid,
	"spelling" varchar(120) NOT NULL,
	"difficulty" "difficulty" NOT NULL,
	"hint_one" text NOT NULL,
	"hint_two" text NOT NULL,
	"definition" text NOT NULL,
	"example_sentence" text,
	"pronunciation_text" text,
	"category" varchar(80),
	"status" "game_word_status" DEFAULT 'available' NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_code" varchar(16) NOT NULL,
	"status" "game_status" DEFAULT 'lobby' NOT NULL,
	"phase" "game_phase" DEFAULT 'lobby' NOT NULL,
	"state_version" integer DEFAULT 1 NOT NULL,
	"current_round" integer DEFAULT 0 NOT NULL,
	"current_player_id" uuid,
	"current_turn_id" uuid,
	"timer_started_at" timestamp with time zone,
	"timer_ends_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"remaining_time_seconds" integer,
	"settings" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "score_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"turn_id" uuid,
	"event_type" "score_event_type" NOT NULL,
	"points" integer NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "steal_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"original_turn_id" uuid NOT NULL,
	"volunteer_player_id" uuid,
	"status" "steal_status" DEFAULT 'window_open' NOT NULL,
	"timer_started_at" timestamp with time zone,
	"timer_ends_at" timestamp with time zone,
	"result" "steal_result",
	"points_awarded" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"game_word_id" uuid NOT NULL,
	"round_number" integer NOT NULL,
	"turn_status" "turn_status" DEFAULT 'pending' NOT NULL,
	"is_word_revealed" boolean DEFAULT false NOT NULL,
	"pronunciation_count" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"answer_result" "answer_result",
	"hints_used" integer DEFAULT 0 NOT NULL,
	"points_awarded" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "word_packs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"word_pack_id" uuid NOT NULL,
	"spelling" varchar(120) NOT NULL,
	"difficulty" "difficulty" NOT NULL,
	"hint_one" text NOT NULL,
	"hint_two" text NOT NULL,
	"definition" text NOT NULL,
	"example_sentence" text,
	"pronunciation_text" text,
	"category" varchar(80),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_events" ADD CONSTRAINT "game_events_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_words" ADD CONSTRAINT "game_words_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_current_player_id_game_players_id_fk" FOREIGN KEY ("current_player_id") REFERENCES "public"."game_players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_current_turn_id_turns_id_fk" FOREIGN KEY ("current_turn_id") REFERENCES "public"."turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_player_id_game_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."game_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_turn_id_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD CONSTRAINT "steal_attempts_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD CONSTRAINT "steal_attempts_original_turn_id_turns_id_fk" FOREIGN KEY ("original_turn_id") REFERENCES "public"."turns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD CONSTRAINT "steal_attempts_volunteer_player_id_game_players_id_fk" FOREIGN KEY ("volunteer_player_id") REFERENCES "public"."game_players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_player_id_game_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."game_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_game_word_id_game_words_id_fk" FOREIGN KEY ("game_word_id") REFERENCES "public"."game_words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "words" ADD CONSTRAINT "words_word_pack_id_word_packs_id_fk" FOREIGN KEY ("word_pack_id") REFERENCES "public"."word_packs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_sessions_pairing_hash_unique" ON "admin_sessions" USING btree ("pairing_token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_sessions_session_hash_unique" ON "admin_sessions" USING btree ("session_token_hash");--> statement-breakpoint
CREATE INDEX "admin_sessions_game_id_idx" ON "admin_sessions" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "game_events_game_created_idx" ON "game_events" USING btree ("game_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "game_players_game_order_unique" ON "game_players" USING btree ("game_id","playing_order");--> statement-breakpoint
CREATE INDEX "game_players_game_id_idx" ON "game_players" USING btree ("game_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_words_game_spelling_unique" ON "game_words" USING btree ("game_id","spelling");--> statement-breakpoint
CREATE INDEX "game_words_game_status_diff_idx" ON "game_words" USING btree ("game_id","status","difficulty");--> statement-breakpoint
CREATE UNIQUE INDEX "games_room_code_unique" ON "games" USING btree ("room_code");--> statement-breakpoint
CREATE INDEX "games_status_idx" ON "games" USING btree ("status");--> statement-breakpoint
CREATE INDEX "games_created_at_idx" ON "games" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "score_events_game_player_idx" ON "score_events" USING btree ("game_id","player_id");--> statement-breakpoint
CREATE INDEX "score_events_turn_idx" ON "score_events" USING btree ("turn_id");--> statement-breakpoint
CREATE INDEX "score_events_created_at_idx" ON "score_events" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "steal_attempts_original_turn_unique" ON "steal_attempts" USING btree ("original_turn_id");--> statement-breakpoint
CREATE INDEX "steal_attempts_game_id_idx" ON "steal_attempts" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "steal_attempts_volunteer_idx" ON "steal_attempts" USING btree ("volunteer_player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "turns_game_word_unique" ON "turns" USING btree ("game_id","game_word_id");--> statement-breakpoint
CREATE INDEX "turns_game_round_idx" ON "turns" USING btree ("game_id","round_number");--> statement-breakpoint
CREATE INDEX "turns_game_player_idx" ON "turns" USING btree ("game_id","player_id");--> statement-breakpoint
CREATE INDEX "word_packs_name_idx" ON "word_packs" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "words_pack_spelling_unique" ON "words" USING btree ("word_pack_id","spelling");--> statement-breakpoint
CREATE INDEX "words_pack_difficulty_idx" ON "words" USING btree ("word_pack_id","difficulty");