"use client";

import { useCallback, useEffect, useState } from "react";
import type { DailyPuzzleResponse } from "@spirillion/shared";
import { GameBoard } from "@/components/GameBoard";
import { StsPanelCorners } from "@/components/StsFrameDecor";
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
      <div className="spire-panel rounded-lg p-8 text-center space-y-3">
        <StsPanelCorners />
        <div className="inline-block h-8 w-8 rounded-full border-2 border-[#ecc463] border-t-transparent animate-spin" />
        <p className="text-sm text-[#c7bca6]">
          Summoning today&apos;s Daily Spire Challenge...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="spire-panel rounded-lg p-8 text-center space-y-4">
        <StsPanelCorners accent="crimson" />
        <h1 className="font-display sts-text-emboss text-xl font-bold text-[#f2e7cf]">
          The Spire Gate Is Sealed
        </h1>
        <p className="text-sm text-red-300">
          {error ?? "Could not fetch daily puzzle."}
        </p>
        <button
          type="button"
          onClick={() => void loadDaily()}
          className="sts-btn-primary rounded-md px-5 py-2.5 text-sm font-bold cursor-pointer"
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
