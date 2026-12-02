"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArrowRight, CheckCircle2, Sparkles, Trophy } from "lucide-react";
import type { ArchivePuzzleItem } from "@spirillion/shared";
import { CATEGORY_META } from "@/components/rarity-ui";
import { fetchArchivePuzzles } from "@/lib/api-client";

export default function ArchivePage() {
  const [puzzles, setPuzzles] = useState<ArchivePuzzleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchArchivePuzzles();
      setPuzzles(response.puzzles);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Spire archive packs.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  return (
    <div className="space-y-6">
      <section className="spire-panel rounded-2xl p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-1 text-xs font-semibold text-[#d4af37] mb-3">
          <Archive className="w-3.5 h-3.5" />
          <span>Practice &amp; Archive Vault</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f3ede0]">
          Spire Practice Packs
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-2xl">
          Sharpen your Slay the Spire 2 Beta v0.114.0 recall across curated
          7-round themed runs and past dailies. Practice runs are unlimited and
          ranked on the live percentile ladder.
        </p>
      </section>

      {loading ? (
        <div className="spire-panel rounded-2xl p-8 text-center space-y-3">
          <div className="inline-block h-8 w-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin" />
          <p className="text-sm text-slate-300">Loading archive packs...</p>
        </div>
      ) : error ? (
        <div className="spire-panel rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadArchive()}
            className="rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {puzzles.map((item) => {
            const { puzzle, bestScore, completedCount } = item;
            const uniqueCategories = Array.from(
              new Set(puzzle.prompts.map((p) => p.categoryHint)),
            );

            return (
              <Link
                key={puzzle.id}
                href={`/play/${encodeURIComponent(puzzle.slug)}`}
                data-testid={`archive-pack-${puzzle.slug}`}
                className="spire-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[#d4af37]/60 transition-all group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/35 bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200">
                      <Sparkles className="w-3 h-3" />
                      <span>Beta {puzzle.patchVersion}</span>
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-400">
                      {puzzle.scheduledDate ?? "Practice Pack"}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#f3ede0] group-hover:text-[#d4af37] transition-colors">
                      {puzzle.title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-300 line-clamp-2">
                      {puzzle.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {uniqueCategories.map((cat) => (
                      <span
                        key={cat}
                        className="rounded-md border border-slate-700/80 bg-[#0b1019] px-2 py-0.5 text-[11px] font-medium text-slate-300"
                      >
                        {CATEGORY_META[cat].label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5 text-xs">
                  <div className="flex items-center gap-3 text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span className="font-mono-tabular">
                        {bestScore !== null
                          ? `Best ${bestScore.toLocaleString()}`
                          : "Unplayed"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular">
                        {completedCount} {completedCount === 1 ? "run" : "runs"}
                      </span>
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 font-semibold text-[#d4af37] group-hover:translate-x-0.5 transition-transform">
                    <span>Play</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
