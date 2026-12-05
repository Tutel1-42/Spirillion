"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArrowRight, CheckCircle2, Sparkles, Trophy } from "lucide-react";
import type { ArchivePuzzleItem } from "@spirillion/shared";
import { StsPanelCorners } from "@/components/StsFrameDecor";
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
      <section className="spire-panel rounded-lg p-6 sm:p-8">
        <StsPanelCorners />
        <div className="relative z-20">
          <div className="sts-badge inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs font-semibold text-[#ecc463] mb-3">
            <Archive className="w-3.5 h-3.5" />
            <span>Practice &amp; Archive Vault</span>
          </div>
          <h1 className="font-display sts-text-emboss text-2xl sm:text-3xl font-bold text-[#f2e7cf]">
            Spire Practice Packs
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#c7bca6] max-w-2xl">
            Sharpen your Slay the Spire 2 Beta v0.114.0 recall across curated
            7-round themed runs and past dailies. Practice runs are unlimited and
            ranked on the live percentile ladder.
          </p>
        </div>
      </section>

      {loading ? (
        <div className="spire-panel rounded-lg p-8 text-center space-y-3">
          <div className="inline-block h-8 w-8 rounded-full border-2 border-[#ecc463] border-t-transparent animate-spin" />
          <p className="text-sm text-[#c7bca6]">Loading archive packs...</p>
        </div>
      ) : error ? (
        <div className="spire-panel rounded-lg p-8 text-center space-y-4">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadArchive()}
            className="sts-btn-primary rounded-md px-5 py-2.5 text-sm font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {puzzles.map((item, index) => {
            const { puzzle, bestScore, completedCount } = item;

            return (
              <Link
                key={puzzle.id}
                href={`/play/${encodeURIComponent(puzzle.slug)}`}
                data-testid={`archive-pack-${puzzle.slug}`}
                className="spire-panel rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-[#ecc463]/75 transition-all group"
              >
                <StsPanelCorners />
                <div className="relative z-20 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-purple-400/45 bg-[#1b1228]/90 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200 shadow-[0_0_0_1px_#05070a]">
                      <Sparkles className="w-3 h-3" />
                      <span>Beta {puzzle.patchVersion}</span>
                    </span>
                    {puzzle.scheduledDate && (
                      <span className="text-xs font-mono-tabular text-[#96a3a8]">
                        {puzzle.scheduledDate}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display sts-text-emboss text-2xl sm:text-3xl font-bold text-[#f2e7cf] group-hover:text-[#ecc463] transition-colors">
                    #{index + 1}
                  </h2>
                </div>

                <div className="relative z-20 flex items-center justify-between gap-3 border-t border-[#1e2a31] pt-3.5 text-xs">
                  <div className="flex items-center gap-3 text-[#c7bca6]">
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-[#ecc463]" />
                      <span className="font-mono-tabular">
                        {bestScore !== null
                          ? `Best ${bestScore.toLocaleString()}`
                          : "Unplayed"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#96a3a8]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span className="font-mono-tabular">
                        {completedCount} {completedCount === 1 ? "run" : "runs"}
                      </span>
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 font-bold text-[#ecc463] group-hover:translate-x-0.5 transition-transform">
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
