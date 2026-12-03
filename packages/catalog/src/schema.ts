import { z } from "zod";
import {
  CatalogBranchSchema,
  CharacterSchema,
  EntityCategorySchema,
  GameModeSchema,
} from "@spirillion/shared";

export const ActSchema = z.enum([
  "act1_overgrowth",
  "act1_underdocks",
  "act2_hive",
  "act3_glory",
  "any",
]);
export type ActId = z.infer<typeof ActSchema>;

export const CardCostSchema = z.union([
  z.number().int().min(0),
  z.literal("X"),
  z.literal("unplayable"),
]);
export type CardCost = z.infer<typeof CardCostSchema>;

export const PromptBucketSchema = z.enum([
  "class_card",
  "card_mechanic",
  "card_rarity_cost",
  "relic",
  "potion",
  "encounter",
  "wordplay",
]);
export type PromptBucket = z.infer<typeof PromptBucketSchema>;

export const CatalogEntitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: EntityCategorySchema,
  character: CharacterSchema,
  rarity: z.string().optional(),
  cost: CardCostSchema.optional(),
  act: ActSchema.optional(),
  tags: z.array(z.string()),
  aliases: z.array(z.string()),
  prior: z.number().min(0.005).max(0.95),
  branch: CatalogBranchSchema.default("beta"),
  addedInPatch: z.string().optional(),
  legacy: z.boolean().optional(),
  removedInPatch: z.string().optional(),
});
export type CatalogEntity = z.infer<typeof CatalogEntitySchema>;

export const PromptFilterSchema = z.object({
  categories: z.array(EntityCategorySchema).optional(),
  characters: z.array(CharacterSchema).optional(),
  tagsAny: z.array(z.string()).optional(),
  tagsAll: z.array(z.string()).optional(),
  excludeTags: z.array(z.string()).optional(),
  acts: z.array(ActSchema).optional(),
  rarities: z.array(z.string()).optional(),
  costs: z.array(CardCostSchema).optional(),
  minCost: z.number().int().min(0).optional(),
  nameStartsWith: z.array(z.string().length(1)).optional(),
  wordCountMin: z.number().int().min(1).optional(),
  wordCountMax: z.number().int().min(1).optional(),
  hasPunctuation: z.boolean().optional(),
  includeIds: z.array(z.string()).optional(),
  excludeIds: z.array(z.string()).optional(),
});
export type PromptFilter = z.infer<typeof PromptFilterSchema>;

export const CatalogPromptDefinitionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  categoryHint: EntityCategorySchema.or(z.literal("mixed")),
  bucket: PromptBucketSchema.optional(),
  filter: PromptFilterSchema,
});
export type CatalogPromptDefinition = z.infer<typeof CatalogPromptDefinitionSchema>;

export const PuzzlePackDefinitionSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  mode: GameModeSchema,
  branch: CatalogBranchSchema,
  patchVersion: z.string().min(1),
  roundPromptIds: z.array(z.string().min(1)).length(7),
});
export type PuzzlePackDefinition = z.infer<typeof PuzzlePackDefinitionSchema>;

export const CatalogSnapshotSchema = z.object({
  version: z.string().min(1),
  branch: CatalogBranchSchema,
  patchVersion: z.string().min(1),
  entities: z.array(CatalogEntitySchema),
  prompts: z.array(CatalogPromptDefinitionSchema),
  puzzles: z.array(PuzzlePackDefinitionSchema),
});
export type CatalogSnapshot = z.infer<typeof CatalogSnapshotSchema>;
