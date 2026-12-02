"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { PuzzleSummary } from "@spirillion/shared";
import { GameBoard } from "@/components/GameBoard";
import { fetchArchivePuzzles } from "@/lib/api-client";

export default function PlayArchivePackPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === "string" ? decodeURIComponent(params.slug) : "";

  const [puzzle, setPuzzle] = useState<PuzzleSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPack = useCallback(async () => {
    if (!slug) {
      setLoading(false);
      setError("Missing puzzle pack slug.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetchArchivePuzzles();
      const matched = response.puzzles.find((item) => item.puzzle.slug === slug);
      if (!matched) {
        setPuzzle(null);
        setError(`No Spire pack found for "${slug}".`);
      } else {
        setPuzzle(matched.puzzle);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Spire pack.",
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadPack();
  }, [loadPack]);

  if (loading) {
    return (
      <div className="spire-panel rounded-2xl p-8 text-center space-y-3">
        <div className="inline-block h-8 w-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin" />
        <p className="text-sm text-slate-300">Loading Spire pack...</p>
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="spire-panel rounded-2xl p-8 text-center space-y-4">
        <h1 className="font-display text-xl font-bold text-[#f3ede0]">
          Pack Not Found
        </h1>
        <p className="text-sm text-slate-300">
          {error ?? "This practice pack could not be located."}
        </p>
        <Link
          href="/archive"
          className="inline-flex items-center gap-2 rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Archive</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <Link
          href="/archive"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#d4af37] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Archive</span>
        </Link>
      </div>
      <GameBoard mode="archive" initialPuzzle={puzzle} initialSession={null} />
    </div>
  );
}
