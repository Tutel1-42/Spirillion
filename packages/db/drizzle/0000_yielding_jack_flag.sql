CREATE TABLE "catalog_snapshots" (
	"version" text PRIMARY KEY NOT NULL,
	"branch" text NOT NULL,
	"patch_version" text NOT NULL,
	"payload_hash" text NOT NULL,
	"payload_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"player_token_hash" text NOT NULL,
	"puzzle_id" text NOT NULL,
	"mode" text NOT NULL,
	"status" text NOT NULL,
	"current_round_index" integer NOT NULL,
	"current_round_status" text NOT NULL,
	"current_round_started_at" timestamp with time zone NOT NULL,
	"current_round_expires_at" timestamp with time zone NOT NULL,
	"total_score" integer DEFAULT 0 NOT NULL,
	"rounds_state_json" jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "guess_events" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"round_index" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"raw_input" text NOT NULL,
	"matched_entity_id" text,
	"outcome" text NOT NULL,
	"points_awarded" integer DEFAULT 0 NOT NULL,
	"effective_rate" double precision,
	"rarity_tier" text,
	"response_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guess_events_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "puzzle_entity_stats" (
	"puzzle_id" text NOT NULL,
	"round_index" integer NOT NULL,
	"entity_id" text NOT NULL,
	"guess_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "puzzle_entity_stats_puzzle_id_round_index_entity_id_pk" PRIMARY KEY("puzzle_id","round_index","entity_id")
);
--> statement-breakpoint
CREATE TABLE "puzzle_player_counts" (
	"puzzle_id" text NOT NULL,
	"round_index" integer NOT NULL,
	"total_players" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "puzzle_player_counts_puzzle_id_round_index_pk" PRIMARY KEY("puzzle_id","round_index")
);
--> statement-breakpoint
CREATE TABLE "puzzles" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"mode" text NOT NULL,
	"scheduled_date" text,
	"branch" text NOT NULL,
	"patch_version" text NOT NULL,
	"catalog_version" text NOT NULL,
	"rounds_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "puzzles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_puzzle_id_puzzles_id_fk" FOREIGN KEY ("puzzle_id") REFERENCES "public"."puzzles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guess_events" ADD CONSTRAINT "guess_events_session_id_game_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_player_puzzle_unique" ON "game_sessions" USING btree ("player_token_hash","puzzle_id") WHERE mode = 'daily';