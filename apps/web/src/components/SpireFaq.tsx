"use client";

import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { CATALOG_PATCH_VERSION } from "@spirillion/shared";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "rarity",
    question: "How is rarity determined?",
    answer:
      "Every valid answer is ranked by its Bayesian-smoothed pick rate across all players—blending live player submissions with a baseline prior so early runs stay fair. Picks chosen by under 5% of players earn Ancient (purple, up to 1,500 pts), 5%–15% earn Rare (gold), 15%–35% earn Uncommon (blue), and 35%+ earn Common (slate, down to 100 pts).",
  },
  {
    id: "curation",
    question: "How are answer sets curated?",
    answer: `Answer banks are compiled from our structured Slay the Spire 2 Beta ${CATALOG_PATCH_VERSION} catalog covering cards, relics, potions, enemies, elites, bosses, and events. Each prompt filters entities by attributes and mechanics (character, act, rarity, cost, and tags), paired with verified aliases and legacy/removed Beta entries like Doormaker.`,
  },
  {
    id: "matching",
    question: "How do typos, aliases, and duplicate answers work?",
    answer:
      "Matching is case-insensitive and punctuation-tolerant. Close typos trigger a non-penalizing \"Did you mean...?\" suggestion you can apply with Enter before locking. Wrong or ambiguous guesses never cost points or time, and each answer can only be used once per 7-round run.",
  },
  {
    id: "modes",
    question: "How do Daily runs and Archive packs differ?",
    answer:
      "Everyone faces the same 7 hidden rounds on the Daily Challenge once per day, building your daily streak. Archive packs let you play past dailies and practice runs as many times as you like on the live percentile ladder.",
  },
] as const;

export function SpireFaq() {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      data-testid="home-faq"
      className="spire-panel-subtle rounded-lg p-5 sm:p-6 space-y-3.5"
    >
      <div className="flex items-center gap-2">
        <HelpCircle className="w-4 h-4 text-[#ecc463] shrink-0" />
        <h2 className="font-display sts-text-emboss text-sm font-bold uppercase tracking-widest text-[#ecc463]">
          Spire FAQ
        </h2>
      </div>

      <div className="space-y-2">
        {FAQ_ITEMS.map((item) => {
          const isOpen = Boolean(openIds[item.id]);
          return (
            <div
              key={item.id}
              className="rounded-md border border-[#2a363e] bg-gradient-to-b from-[#151e25] to-[#0c1015] shadow-[0_0_0_1.5px_#05070a] overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleItem(item.id)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[#f2e7cf] hover:text-[#ecc463] transition-colors cursor-pointer"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#c89b3c] shrink-0 transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="border-t border-[#1e2a31] bg-[#090d12]/80 px-4 py-3 text-xs sm:text-sm leading-relaxed text-[#c7bca6]">
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
