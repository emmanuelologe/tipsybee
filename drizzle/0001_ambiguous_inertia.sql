CREATE TYPE "public"."drink_event_type" AS ENUM('turn_miss', 'steal_failed', 'steal_assigned', 'undo_reversal');--> statement-breakpoint
CREATE TABLE "drink_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"turn_id" uuid,
	"steal_attempt_id" uuid,
	"event_type" "drink_event_type" NOT NULL,
	"drinks" numeric(6, 1) NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_players" ADD COLUMN "drinks_assigned" numeric(6, 1) DEFAULT '0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD COLUMN "drink_assigned_to_player_id" uuid;--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD COLUMN "drink_assignment_skipped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "drink_events" ADD CONSTRAINT "drink_events_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drink_events" ADD CONSTRAINT "drink_events_player_id_game_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."game_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drink_events" ADD CONSTRAINT "drink_events_turn_id_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drink_events" ADD CONSTRAINT "drink_events_steal_attempt_id_steal_attempts_id_fk" FOREIGN KEY ("steal_attempt_id") REFERENCES "public"."steal_attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "drink_events_game_player_idx" ON "drink_events" USING btree ("game_id","player_id");--> statement-breakpoint
CREATE INDEX "drink_events_turn_idx" ON "drink_events" USING btree ("turn_id");--> statement-breakpoint
CREATE INDEX "drink_events_steal_idx" ON "drink_events" USING btree ("steal_attempt_id");--> statement-breakpoint
CREATE INDEX "drink_events_created_at_idx" ON "drink_events" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "steal_attempts" ADD CONSTRAINT "steal_attempts_drink_assigned_to_player_id_game_players_id_fk" FOREIGN KEY ("drink_assigned_to_player_id") REFERENCES "public"."game_players"("id") ON DELETE set null ON UPDATE no action;