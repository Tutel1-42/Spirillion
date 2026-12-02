"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { ROUND_DURATION_MS } from "@spirillion/shared";

interface CountdownTimerProps {
  expiresAt: string;
  serverNow: string;
  isActive: boolean;
  roundKey: string;
  onExpire: () => void;
}

export function CountdownTimer({
  expiresAt,
  serverNow,
  isActive,
  roundKey,
  onExpire,
}: CountdownTimerProps) {
  const clockOffsetMs = useMemo(() => {
    const serverMs = Date.parse(serverNow);
    if (Number.isNaN(serverMs)) {
      return 0;
    }
    return serverMs - Date.now();
  }, [serverNow]);

  const expiresAtMs = useMemo(() => {
    const parsed = Date.parse(expiresAt);
    return Number.isNaN(parsed) ? Date.now() + ROUND_DURATION_MS : parsed;
  }, [expiresAt]);

  const initialRemaining = Math.max(0, expiresAtMs - (Date.now() + clockOffsetMs));
  const [remainingMs, setRemainingMs] = useState<number>(initialRemaining);
  const firedRoundKeyRef = useRef<string | null>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    setRemainingMs(Math.max(0, expiresAtMs - (Date.now() + clockOffsetMs)));
  }, [expiresAtMs, clockOffsetMs, roundKey]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const tick = () => {
      const next = Math.max(0, expiresAtMs - (Date.now() + clockOffsetMs));
      setRemainingMs(next);
      if (next <= 0 && firedRoundKeyRef.current !== roundKey) {
        firedRoundKeyRef.current = roundKey;
        onExpireRef.current();
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 50);
    return () => window.clearInterval(intervalId);
  }, [isActive, expiresAtMs, clockOffsetMs, roundKey]);

  const seconds = remainingMs / 1000;
  const pct = Math.min(100, Math.max(0, (remainingMs / ROUND_DURATION_MS) * 100));

  const isCritical = seconds <= 5;
  const isWarning = seconds <= 10 && seconds > 5;

  const textColor = isCritical
    ? "text-red-400 animate-pulse"
    : isWarning
      ? "text-amber-400"
      : "text-[#f3ede0]";

  const barColor = isCritical
    ? "bg-red-500"
    : isWarning
      ? "bg-amber-400"
      : "bg-[#d4af37]";

  return (
    <div className="flex flex-col gap-1.5 min-w-[116px]">
      <div className="flex items-center justify-end gap-1.5">
        <Clock
          className={`w-4 h-4 ${
            isCritical
              ? "text-red-400"
              : isWarning
                ? "text-amber-400"
                : "text-[#d4af37]"
          }`}
        />
        <span
          data-testid="countdown-timer"
          className={`font-mono-tabular text-lg font-bold tracking-tight ${textColor}`}
        >
          {seconds.toFixed(1)}s
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-75 ease-linear ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
