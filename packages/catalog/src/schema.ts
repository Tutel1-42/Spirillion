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

export const CatalogEntitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: EntityCategorySchema,
  character: CharacterSchema,
  rarity: z.string().optional(),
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
  acts: z.array(ActSchema).optional(),
  rarities: z.array(z.string()).optional(),
  includeIds: z.array(z.string()).optional(),
  excludeIds: z.array(z.string()).optional(),
});
export type PromptFilter = z.infer<typeof PromptFilterSchema>;

export const CatalogPromptDefinitionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  categoryHint: EntityCategorySchema.or(z.literal("mixed")),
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
