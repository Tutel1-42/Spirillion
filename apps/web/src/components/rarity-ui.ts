import {
  Bug,
  FlaskConical,
  Gem,
  ShieldAlert,
  Skull,
  Sparkles,
  Sword,
  type LucideIcon,
} from "lucide-react";
import { RARITY_META, type EntityCategory, type RarityTier } from "@spirillion/shared";

export interface RarityStyle {
  label: string;
  emoji: string;
  description: string;
  badgeClass: string;
  nodeClass: string;
  textClass: string;
  borderClass: string;
}

export const RARITY_STYLES: Record<RarityTier, RarityStyle> = {
  ancient: {
    ...RARITY_META.ancient,
    badgeClass:
      "bg-purple-500/15 text-purple-300 border-purple-400/50 shadow-[0_0_14px_rgba(168,85,247,0.22)]",
    nodeClass:
      "bg-purple-500/25 border-purple-400 text-purple-200 shadow-[0_0_12px_rgba(168,85,247,0.38)]",
    textClass: "text-purple-300",
    borderClass: "border-purple-500/40",
  },
  rare: {
    ...RARITY_META.rare,
    badgeClass:
      "bg-yellow-500/15 text-yellow-300 border-yellow-400/50 shadow-[0_0_14px_rgba(234,179,8,0.2)]",
    nodeClass:
      "bg-yellow-500/25 border-yellow-400 text-yellow-200 shadow-[0_0_12px_rgba(234,179,8,0.35)]",
    textClass: "text-yellow-300",
    borderClass: "border-yellow-500/40",
  },
  uncommon: {
    ...RARITY_META.uncommon,
    badgeClass:
      "bg-blue-500/15 text-blue-300 border-blue-400/50 shadow-[0_0_12px_rgba(59,130,246,0.18)]",
    nodeClass:
      "bg-blue-500/25 border-blue-400 text-blue-200 shadow-[0_0_10px_rgba(59,130,246,0.3)]",
    textClass: "text-blue-300",
    borderClass: "border-blue-500/40",
  },
  common: {
    ...RARITY_META.common,
    badgeClass: "bg-slate-400/15 text-slate-200 border-slate-400/40",
    nodeClass: "bg-slate-500/25 border-slate-400 text-slate-200",
    textClass: "text-slate-300",
    borderClass: "border-slate-500/35",
  },
  missed: {
    ...RARITY_META.missed,
    badgeClass: "bg-red-500/15 text-red-300 border-red-500/45",
    nodeClass: "bg-red-500/20 border-red-500/70 text-red-300",
    textClass: "text-red-400",
    borderClass: "border-red-500/40",
  },
};

export const CATEGORY_META: Record<
  EntityCategory | "mixed",
  { label: string; Icon: LucideIcon }
> = {
  card: { label: "Card", Icon: Sword },
  relic: { label: "Relic", Icon: Gem },
  potion: { label: "Potion", Icon: FlaskConical },
  enemy: { label: "Enemy", Icon: Bug },
  elite: { label: "Elite", Icon: ShieldAlert },
  boss: { label: "Boss", Icon: Skull },
  event: { label: "Event", Icon: Sparkles },
  mixed: { label: "Encounter", Icon: Sparkles },
};
