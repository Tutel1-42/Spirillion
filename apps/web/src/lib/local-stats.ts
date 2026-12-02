"use client";

import { useCallback, useEffect, useState } from "react";
import type { GameMode } from "@spirillion/shared";

const STORAGE_KEY = "spirillion.local_stats.v1";
const STATS_UPDATED_EVENT = "spirillion:stats-updated";

export interface RecentRunSummary {
  sessionId: string;
  puzzleSlug: string;
  puzzleTitle: string;
  mode: GameMode;
  totalScore: number;
  completedAt: string;
  scheduledDate: string | null;
}

export interface LocalStats {
  dailyStreak: number;
  maxStreak: number;
  gamesPlayed: number;
  bestScore: number;
  lastCompletedDailyDate: string | null;
  recentRuns: RecentRunSummary[];
  completedSessionIds: string[];
}

const DEFAULT_STATS: LocalStats = {
  dailyStreak: 0,
  maxStreak: 0,
  gamesPlayed: 0,
  bestScore: 0,
  lastCompletedDailyDate: null,
  recentRuns: [],
  completedSessionIds: [],
};

function isConsecutiveUtcDay(previousDate: string, currentDate: string): boolean {
  const prevMs = Date.parse(`${previousDate}T00:00:00Z`);
  const currMs = Date.parse(`${currentDate}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(currMs)) {
    return false;
  }
  return Math.round((currMs - prevMs) / 86_400_000) === 1;
}

export function readLocalStats(): LocalStats {
  if (typeof window === "undefined") {
    return DEFAULT_STATS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STATS;
    }
    const parsed = JSON.parse(raw) as Partial<LocalStats>;
    return {
      dailyStreak: typeof parsed.dailyStreak === "number" ? parsed.dailyStreak : 0,
      maxStreak: typeof parsed.maxStreak === "number" ? parsed.maxStreak : 0,
      gamesPlayed: typeof parsed.gamesPlayed === "number" ? parsed.gamesPlayed : 0,
      bestScore: typeof parsed.bestScore === "number" ? parsed.bestScore : 0,
      lastCompletedDailyDate:
        typeof parsed.lastCompletedDailyDate === "string"
          ? parsed.lastCompletedDailyDate
          : null,
      recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns : [],
      completedSessionIds: Array.isArray(parsed.completedSessionIds)
        ? parsed.completedSessionIds
        : [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveCompletedRun(run: RecentRunSummary): LocalStats {
  if (typeof window === "undefined") {
    return DEFAULT_STATS;
  }

  const current = readLocalStats();
  if (current.completedSessionIds.includes(run.sessionId)) {
    return current;
  }

  let nextStreak = current.dailyStreak;
  let nextMaxStreak = current.maxStreak;
  let nextLastDailyDate = current.lastCompletedDailyDate;

  if (run.mode === "daily" && run.scheduledDate) {
    if (current.lastCompletedDailyDate === run.scheduledDate) {
      nextStreak = Math.max(1, current.dailyStreak);
    } else if (
      current.lastCompletedDailyDate &&
      isConsecutiveUtcDay(current.lastCompletedDailyDate, run.scheduledDate)
    ) {
      nextStreak = current.dailyStreak + 1;
    } else {
      nextStreak = 1;
    }
    nextMaxStreak = Math.max(current.maxStreak, nextStreak);
    nextLastDailyDate = run.scheduledDate;
  }

  const updated: LocalStats = {
    dailyStreak: nextStreak,
    maxStreak: nextMaxStreak,
    gamesPlayed: current.gamesPlayed + 1,
    bestScore: Math.max(current.bestScore, run.totalScore),
    lastCompletedDailyDate: nextLastDailyDate,
    recentRuns: [run, ...current.recentRuns].slice(0, 20),
    completedSessionIds: [run.sessionId, ...current.completedSessionIds].slice(0, 100),
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(STATS_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }

  return updated;
}

export function useLocalStats() {
  const [stats, setStats] = useState<LocalStats>(DEFAULT_STATS);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(() => {
    setStats(readLocalStats());
  }, []);

  useEffect(() => {
    refresh();
    setHydrated(true);

    const handleUpdate = () => refresh();
    window.addEventListener(STATS_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(STATS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [refresh]);

  const recordCompletedRun = useCallback((run: RecentRunSummary) => {
    const updated = saveCompletedRun(run);
    setStats(updated);
    return updated;
  }, []);

  return {
    stats,
    hydrated,
    recordCompletedRun,
  };
}
