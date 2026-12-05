"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Hourglass } from "lucide-react";
import { ROUND_DURATION_MS } from "@spirillion/shared";

interface CountdownTimerProps {
  expiresAt: string;
  serverNow: string;
  isActive: boolean;
  roundKey: string;
  onExpire: () => void;
  headerLeft?: ReactNode;
  className?: string;
}

export function CountdownTimer({
  expiresAt,
  serverNow,
  isActive,
  roundKey,
  onExpire,
  headerLeft,
  className = "",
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

  const badgeClass = isCritical
    ? "border-red-500/80 bg-[#230c10] text-[#ff6b5e] animate-sts-ember-pulse"
    : isWarning
      ? "border-amber-400/70 bg-[#1f160b] text-amber-300 shadow-[0_0_0_1.5px_#05070a,0_0_12px_rgba(245,158,11,0.28)]"
      : "border-[#c89b3c]/55 bg-[#0c1117] text-[#f2e7cf] shadow-[0_0_0_1.5px_#05070a,inset_0_1px_0_rgba(56,189,248,0.2)]";

  const iconColor = isCritical
    ? "text-[#ff5a4d]"
    : isWarning
      ? "text-amber-400"
      : "text-[#ecc463]";

  const barBackground = isCritical
    ? "linear-gradient(90deg, #7f1d1d 0%, #dc2626 68%, #ff6b4a 100%)"
    : isWarning
      ? "linear-gradient(90deg, #92400e 0%, #f59e0b 75%, #fde047 100%)"
      : "linear-gradient(90deg, #8b651f 0%, #d4a644 76%, #38bdf8 100%)";

  const barShadow = isCritical
    ? "0 0 12px rgba(239, 68, 68, 0.75)"
    : isWarning
      ? "0 0 10px rgba(245, 158, 11, 0.55)"
      : "0 0 10px rgba(200, 155, 60, 0.45)";

  return (
    <div className={`w-full space-y-2.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">{headerLeft}</div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition-colors ${badgeClass}`}
        >
          <Hourglass className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
          <span
            data-testid="countdown-timer"
            className="font-mono-tabular text-sm sm:text-base font-extrabold tracking-tight"
          >
            {seconds.toFixed(1)}s
          </span>
        </div>
      </div>

      <div className="h-2.5 w-full rounded-[3px] border border-[#05070a] bg-[#06080c] shadow-[inset_0_2px_5px_rgba(0,0,0,0.92)] overflow-hidden p-[1px]">
        <div
          className="h-full rounded-[2px] transition-[width] duration-75 ease-linear"
          style={{
            width: `${pct}%`,
            background: barBackground,
            boxShadow: barShadow,
          }}
        />
      </div>
    </div>
  );
}
