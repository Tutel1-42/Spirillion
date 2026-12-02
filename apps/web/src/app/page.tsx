"use client";

import { useCallback, useEffect, useState } from "react";
import type { DailyPuzzleResponse } from "@spirillion/shared";
import { GameBoard } from "@/components/GameBoard";
import { fetchDailyPuzzle } from "@/lib/api-client";

export default function DailyChallengePage() {
  const [data, setData] = useState<DailyPuzzleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchDailyPuzzle();
      setData(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load today's Daily Spire Challenge.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDaily();
  }, [loadDaily]);

  if (loading) {
    return (
      <div className="spire-panel rounded-2xl p-8 text-center space-y-3">
        <div className="inline-block h-8 w-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin" />
        <p className="text-sm text-slate-300">
          Summoning today&apos;s Daily Spire Challenge...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="spire-panel rounded-2xl p-8 text-center space-y-4">
        <h1 className="font-display text-xl font-bold text-[#f3ede0]">
          The Spire Gate Is Sealed
        </h1>
        <p className="text-sm text-red-300">
          {error ?? "Could not fetch daily puzzle."}
        </p>
        <button
          type="button"
          onClick={() => void loadDaily()}
          className="rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] transition-colors cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <GameBoard
      mode="daily"
      initialPuzzle={data.puzzle}
      initialSession={data.existingSession}
    />
  );
}
