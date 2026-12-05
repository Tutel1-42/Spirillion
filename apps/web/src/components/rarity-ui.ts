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
      "bg-[#1d112b]/95 text-purple-200 border-purple-400/65 shadow-[0_0_0_1.5px_#05070a,0_0_14px_rgba(168,85,247,0.3)]",
    nodeClass:
      "bg-gradient-to-b from-[#3b1c5e] to-[#210f36] border-purple-400 text-purple-100 shadow-[0_0_0_1.5px_#05070a,0_0_12px_rgba(168,85,247,0.45)]",
    textClass: "text-purple-300",
    borderClass: "border-purple-400/55",
  },
  rare: {
    ...RARITY_META.rare,
    badgeClass:
      "bg-[#251b09]/95 text-[#f6d97e] border-[#ecc463]/70 shadow-[0_0_0_1.5px_#05070a,0_0_14px_rgba(234,179,8,0.28)]",
    nodeClass:
      "bg-gradient-to-b from-[#5e4414] to-[#322209] border-[#ecc463] text-[#fde9a6] shadow-[0_0_0_1.5px_#05070a,0_0_12px_rgba(234,179,8,0.42)]",
    textClass: "text-[#f6d97e]",
    borderClass: "border-[#ecc463]/60",
  },
  uncommon: {
    ...RARITY_META.uncommon,
    badgeClass:
      "bg-[#0d1f2d]/95 text-sky-200 border-sky-400/65 shadow-[0_0_0_1.5px_#05070a,0_0_12px_rgba(56,189,248,0.25)]",
    nodeClass:
      "bg-gradient-to-b from-[#133a52] to-[#0b2130] border-sky-400 text-sky-100 shadow-[0_0_0_1.5px_#05070a,0_0_10px_rgba(56,189,248,0.38)]",
    textClass: "text-sky-300",
    borderClass: "border-sky-400/55",
  },
  common: {
    ...RARITY_META.common,
    badgeClass:
      "bg-[#172027]/95 text-[#d4dce0] border-[#647782]/60 shadow-[0_0_0_1.5px_#05070a]",
    nodeClass:
      "bg-gradient-to-b from-[#283640] to-[#161f26] border-[#788c98] text-[#e6edf0] shadow-[0_0_0_1.5px_#05070a]",
    textClass: "text-[#c3d0d6]",
    borderClass: "border-[#647782]/50",
  },
  missed: {
    ...RARITY_META.missed,
    badgeClass:
      "bg-[#260e12]/95 text-red-200 border-red-500/70 shadow-[0_0_0_1.5px_#05070a,0_0_12px_rgba(220,38,38,0.28)]",
    nodeClass:
      "bg-gradient-to-b from-[#4a141b] to-[#260b0f] border-red-500/80 text-red-200 shadow-[0_0_0_1.5px_#05070a]",
    textClass: "text-red-400",
    borderClass: "border-red-500/55",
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
