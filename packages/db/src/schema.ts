import { sql } from "drizzle-orm";
import {
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  CatalogBranch,
  FeedbackStatus,
  GameMode,
  GuessOutcome,
  LockedRoundResult,
  RarityTier,
  RoundStatus,
  SessionStatus,
} from "@spirillion/shared";

export const catalogSnapshots = pgTable("catalog_snapshots", {
  version: text("version").primaryKey(),
  branch: text("branch").$type<CatalogBranch>().notNull(),
  patchVersion: text("patch_version").notNull(),
  payloadHash: text("payload_hash").notNull(),
  payloadJson: jsonb("payload_json").$type<unknown>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const puzzles = pgTable("puzzles", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  mode: text("mode").$type<GameMode>().notNull(),
  scheduledDate: text("scheduled_date"),
  branch: text("branch").$type<CatalogBranch>().notNull(),
  patchVersion: text("patch_version").notNull(),
  catalogVersion: text("catalog_version").notNull(),
  roundsJson: jsonb("rounds_json").$type<unknown>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const gameSessions = pgTable(
  "game_sessions",
  {
    id: text("id").primaryKey(),
    playerTokenHash: text("player_token_hash").notNull(),
    puzzleId: text("puzzle_id")
      .notNull()
      .references(() => puzzles.id),
    mode: text("mode").$type<GameMode>().notNull(),
    status: text("status").$type<SessionStatus>().notNull(),
    currentRoundIndex: integer("current_round_index").notNull(),
    currentRoundStatus: text("current_round_status").$type<RoundStatus>().notNull(),
    currentRoundStartedAt: timestamp("current_round_started_at", {
      withTimezone: true,
    }).notNull(),
    currentRoundExpiresAt: timestamp("current_round_expires_at", {
      withTimezone: true,
    }).notNull(),
    totalScore: integer("total_score").notNull().default(0),
    roundsStateJson: jsonb("rounds_state_json")
      .$type<LockedRoundResult[]>()
      .notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("daily_player_puzzle_unique")
      .on(table.playerTokenHash, table.puzzleId)
      .where(sql`mode = 'daily'`),
  ],
);

export const guessEvents = pgTable("guess_events", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => gameSessions.id),
  roundIndex: integer("round_index").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  rawInput: text("raw_input").notNull(),
  matchedEntityId: text("matched_entity_id"),
  outcome: text("outcome").$type<GuessOutcome>().notNull(),
  pointsAwarded: integer("points_awarded").notNull().default(0),
  effectiveRate: doublePrecision("effective_rate"),
  rarityTier: text("rarity_tier").$type<RarityTier>(),
  responseJson: jsonb("response_json").$type<unknown>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const puzzleEntityStats = pgTable(
  "puzzle_entity_stats",
  {
    puzzleId: text("puzzle_id").notNull(),
    roundIndex: integer("round_index").notNull(),
    entityId: text("entity_id").notNull(),
    guessCount: integer("guess_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.puzzleId, table.roundIndex, table.entityId],
    }),
  ],
);

export const puzzlePlayerCounts = pgTable(
  "puzzle_player_counts",
  {
    puzzleId: text("puzzle_id").notNull(),
    roundIndex: integer("round_index").notNull(),
    totalPlayers: integer("total_players").notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.puzzleId, table.roundIndex],
    }),
  ],
);

export const runFeedback = pgTable("run_feedback", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .unique()
    .references(() => gameSessions.id),
  puzzleId: text("puzzle_id")
    .notNull()
    .references(() => puzzles.id),
  playerTokenHash: text("player_token_hash").notNull(),
  rating: integer("rating"),
  suggestionText: text("suggestion_text"),
  status: text("status").$type<FeedbackStatus>().notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
