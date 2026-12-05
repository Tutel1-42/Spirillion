"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { PuzzleSummary } from "@spirillion/shared";
import { GameBoard } from "@/components/GameBoard";
import { StsPanelCorners } from "@/components/StsFrameDecor";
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
      <div className="spire-panel rounded-lg p-8 text-center space-y-3">
        <StsPanelCorners />
        <div className="inline-block h-8 w-8 rounded-full border-2 border-[#ecc463] border-t-transparent animate-spin" />
        <p className="text-sm text-[#c7bca6]">Loading Spire pack...</p>
      </div>
    );
  }

  if (error || !puzzle) {
    return (
      <div className="spire-panel rounded-lg p-8 text-center space-y-4">
        <StsPanelCorners accent="crimson" />
        <h1 className="font-display sts-text-emboss text-xl font-bold text-[#f2e7cf]">
          Pack Not Found
        </h1>
        <p className="text-sm text-[#c7bca6]">
          {error ?? "This practice pack could not be located."}
        </p>
        <Link
          href="/archive"
          className="sts-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold"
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
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#96a3a8] hover:text-[#ecc463] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Archive</span>
        </Link>
      </div>
      <GameBoard mode="archive" initialPuzzle={puzzle} initialSession={null} />
    </div>
  );
}
